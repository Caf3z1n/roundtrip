import { afterEach, expect, it, vi } from "vitest";
import { observe } from "../lib/http";
import { discover } from "../lib/api";
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("coalesces identical requests and spaces simultaneous Jupiter quote and swap starts", async () => {
  vi.useFakeTimers();
  const starts: number[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      starts.push(Date.now());
      return Response.json({ ok: true });
    }),
  );
  const url = "https://lite-api.jup.ag/swap/v1/quote";
  const first = observe("jup", url, url),
    same = observe("jup", url, url);
  const swap = observe(
    "jup",
    url + "/swap",
    url + "/swap",
    { method: "POST" },
    "new swap",
    0,
  );
  await vi.runAllTimersAsync();
  const [a, b] = await Promise.all([first, same, swap]);
  expect(a).toEqual(b);
  expect(starts.length).toBe(2);
  expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(1050);
  expect((await observe("jup", url, url)).source.fetchedAt).toBe(
    a.source.fetchedAt,
  );
  expect(starts.length).toBe(2);
});
it.each([
  ["demo", "api.coingecko.com", "x-cg-demo-api-key"],
  ["pro", "pro-api.coingecko.com", "x-cg-pro-api-key"],
])(
  "selects the %s host and keeps the credential in its server header",
  async (plan, host, header) => {
    vi.useFakeTimers();
    vi.stubEnv("COINGECKO_PLAN", plan);
    vi.stubEnv("COINGECKO_API_KEY", "private-test-canary");
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({ data: [], included: [] }),
    );
    vi.stubGlobal("fetch", fetcher);
    const job = discover("TEST");
    await vi.runAllTimersAsync();
    const result = await job;
    const [url, init] = fetcher.mock.calls[0];
    expect(new URL(url).hostname).toBe(host);
    expect(new Headers(init.headers).get(header)).toBe("private-test-canary");
    expect(JSON.stringify(result)).not.toContain("private-test-canary");
  },
);
