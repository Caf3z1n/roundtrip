import { readFileSync } from "node:fs";
import { expect, it, vi, beforeEach } from "vitest";
import { compare } from "../lib/api";
import { GET, POST, OPTIONS } from "../app/api/actions/roundtrip/[mint]/route";
import { GET as manifest } from "../app/actions.json/route";
import { JUP, USDC } from "../lib/shared";
import { observe } from "../lib/http";
vi.mock("server-only", () => ({}));
vi.mock("../lib/http", () => ({ observe: vi.fn() }));
const fn = vi.mocked(observe);
const account = "53unSgGWqEWANcPYRF35B2Bgf8BkszUtcccKiXwGGLyr";
const root = "http://127.0.0.1:3130/api/actions/roundtrip/" + JUP;
const ctx = (mint = JUP) => ({ params: Promise.resolve({ mint }) });
const req = (amount: string, body: unknown = { account }) =>
  new Request(root + "?amount=" + amount, {
    method: "POST",
    body: JSON.stringify(body),
  });
const fixture = (n: string) =>
  JSON.parse(readFileSync("tests/fixtures/" + n + ".json", "utf8")).body;
const encoded = fixture("swap").swapTransaction as string;
let mode = "ok";
beforeEach(() => {
  mode = "ok";
  fn.mockReset();
  fn.mockImplementation(async (lane, url, endpoint, init) => {
    const u = new URL(url),
      sp = u.searchParams;
    let value = null,
      status = "ok";
    if (lane === "cg")
      value = fixture(u.pathname.endsWith("pools") ? "pools" : "market");
    else if (u.pathname.endsWith("/quote")) {
      const buy = sp.get("inputMint") === USDC;
      value = { ...fixture(buy ? "buy" : "sell"), inAmount: sp.get("amount") };
      if (buy) value.outAmount = (BigInt(sp.get("amount")!) * 5n).toString();
      else
        value.outAmount = ((BigInt(sp.get("amount")!) * 99n) / 500n).toString();
      if (!buy && mode !== "ok") {
        value = null;
        status = mode;
      }
    } else {
      expect(JSON.parse(String(init?.body))).toMatchObject({
        userPublicKey: account,
        quoteResponse: { inputMint: USDC, outputMint: JUP },
      });
      value = { swapTransaction: encoded };
    }
    return {
      value,
      source: { endpoint, fetchedAt: new Date().toISOString(), status },
    };
  });
});
it("maps share pages and Action endpoints, with CORS", () => {
  expect(manifest().headers.get("access-control-allow-origin")).toBe("*");
  return expect(manifest().json()).resolves.toEqual({
    rules: [
      { pathPattern: "/t/*", apiPath: "/api/actions/roundtrip/*" },
      { pathPattern: "/api/actions/**", apiPath: "/api/actions/**" },
    ],
  });
});
it("implements preflight and metadata including four transaction actions", async () => {
  expect(OPTIONS().status).toBe(204);
  const resp = await GET(new Request(root), ctx());
  expect(resp.headers.get("x-action-version")).toBe("2.4");
  expect(resp.headers.get("x-blockchain-ids")).toBe(
    "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
  );
  expect(resp.headers.get("access-control-expose-headers")).toContain(
    "X-Action-Version",
  );
  const b = await resp.json();
  expect(b.links.actions).toHaveLength(4);
  expect(b).toMatchObject({ type: "action", label: "Buy with USDC" });
  expect(b.icon).toContain("opengraph-image");
  expect(b.description).toMatch(/49.50.*198.00.*990.00/);
  expect(b.links.actions[3]).toMatchObject({
    type: "transaction",
    parameters: [{ name: "amount", required: true, min: 1, max: 10000 }],
  });
});
it("builds only the unsigned buy after selling exactly its raw output in the second quote", async () => {
  const b = await (await POST(req("200"), ctx())).json();
  expect(b).toMatchObject({ type: "transaction", transaction: encoded });
  const q = fn.mock.calls
    .filter((x) => x[0] === "jup")
    .map((x) => new URL(x[1]));
  expect(q[0].searchParams.get("amount")).toBe("200000000");
  expect(q[1].searchParams.get("amount")).toBe("1000000000");
  expect(b.message).toContain("1%");
  expect(q[2].pathname).toBe("/swap/v1/swap");
});
it.each([
  ["no route", 422],
  ["HTTP 429", 503],
] as const)("blocks an unquoted exit (%s)", async (reason, code) => {
  mode = reason;
  const res = await POST(req("200"), ctx());
  expect(res.status).toBe(code);
  expect(await res.json()).toHaveProperty("message");
  expect(fn.mock.calls.some((x) => x[1].endsWith("/swap"))).toBe(false);
});
it("rejects malformed inputs before calling providers", async () => {
  for (const [r, c] of [
    [req("-1"), ctx()],
    [req("200", { account: "abc" }), ctx()],
    [req("10"), ctx(USDC)],
    [req("1"), ctx("abcd")],
  ] as const) {
    const res = await POST(r, c);
    expect(res.status).toBe(400);
    expect(Object.keys(await res.json())).toEqual(["message"]);
  }
  expect(fn).not.toHaveBeenCalled();
});

it("uses the model when Jupiter finds no sale and distinguishes an outage", async () => {
  mode = "no route";
  const missing = await compare(JUP, 200);
  expect(missing.method).toBe("CoinGecko estimate");
  expect(missing.back).toBe(missing.model?.back);
  expect(missing.verdict).toBe("Hard to exit");
  expect(missing.jup.buy.value).not.toBeNull();
  mode = "HTTP 503";
  const outage = await compare(JUP, 200);
  expect(outage.jup.noRoute).toBe(false);
  expect(outage.verdict).toBe("Easy to exit");
});
