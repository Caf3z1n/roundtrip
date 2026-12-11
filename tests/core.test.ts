import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { modelLeg, estimate, verdict, warnings } from "../lib/model";
import {
  activePools,
  attrs,
  choices,
  concentration,
  num,
  parseMint,
  parsePools,
  volumes,
} from "../lib/parse";
import { JUP, parseAmount, type Pool } from "../lib/shared";
const fixture = (n: string) =>
  JSON.parse(readFileSync("tests/fixtures/" + n + ".json", "utf8"));
const pool = (reserve: number, fee = 0): Pool => ({
  address: "test",
  name: "test",
  dex: "test",
  reserve,
  fee,
  assumed: false,
  created: null,
  volume: null,
});
describe("Constant-product round trip", () => {
  it("prices both legs against an unchanged quote snapshot and reconciles costs", () => {
    const m = estimate(100, [pool(2000, 0.01)], 2)!;
    const buy = (1000 * 99) / (1000 + 99),
      sell = (1000 * buy * 0.99) / (1000 + buy * 0.99);
    expect(m.buy.output).toBeCloseTo(buy, 10);
    expect(m.sell.input).toBe(buy);
    expect(m.tokens).toBeCloseTo(buy / 2);
    expect(m.back).toBeCloseTo(sell, 10);
    expect(m.buy.fees).toBeCloseTo(1);
    expect(m.buy.fees + m.buy.impact + m.sell.fees + m.sell.impact).toBeCloseTo(
      100 - m.back,
      10,
    );
  });
  it("splits proportionally at equal fees and skips expensive pools below their marginal rate", () => {
    const leg = modelLeg(200, [pool(2000), pool(4000)])!;
    expect(leg.allocations[1].input).toBeCloseTo(leg.allocations[0].input * 2);
    expect(leg.output).toBeCloseTo(modelLeg(200, [pool(6000)])!.output);
    expect(
      modelLeg(1, [pool(10000), pool(2000, 0.1)])!.allocations,
    ).toHaveLength(1);
  });
  it("treats zero liquidity or invalid input as unavailable", () => {
    expect(estimate(50, [pool(0)], null)).toBeNull();
    expect(modelLeg(0, [pool(10)])).toBeNull();
    expect(estimate(50, [pool(800)], null)?.tokens).toBeNull();
  });
});
describe("Verdict, warnings and inputs", () => {
  it.each([
    [3, "Easy to exit"],
    [3.001, "Costly to exit"],
    [15, "Costly to exit"],
    [15.001, "Hard to exit"],
    [null, "Unavailable"],
  ] as const)("cost %s", (cost, expected) =>
    expect(verdict(cost, false)).toBe(expected),
  );
  it("prioritizes actual no-route and limits warnings to three", () => {
    expect(verdict(1, true)).toBe("Hard to exit");
    expect(verdict(null, true)).toBe("Hard to exit");
    const w = warnings(
      [pool(10)],
      { freezeAuthority: "abc", mintAuthority: "xyz" },
      75,
      { week: 2, month: 100 },
      Date.now(),
    );
    expect(w).toHaveLength(3);
    expect(w[0]).toContain("freeze");
    expect(w[1]).toContain("create");
    expect(w[2]).toContain("one listed pool");
    expect(warnings([], null, null, null, Date.now())).toEqual([]);
  });
  it("checks daily volume and pool age at their boundaries", () => {
    const now = Date.now();
    const p = {
      ...pool(12),
      created: new Date(now - 2 * 86400000).toISOString(),
    };
    const w = warnings([p, p], null, 65, { week: 29, month: 100 }, now);
    expect(w.join(" ")).toMatch(/65%.*70%.*three days/);
  });
  it.each(["0", "10001", "1.001", "1e2", "Infinity", "", "-1"])(
    "rejects %s",
    (s) => expect(parseAmount(s)).toBeNull(),
  );
  it.each(["1", "1.05", "10000", "200"])("accepts %s", (s) =>
    expect(parseAmount(s)).toBe(Number(s)),
  );
});
describe("Provider payloads captured on mainnet", () => {
  it("parses prices, profile, reserves, DEX ids, timestamps and absent fees", () => {
    const d = fixture("pools").body,
      p = parsePools(d, JUP);
    expect(p).toHaveLength(3);
    expect(p[0].reserve).toBe(Number(d.data[0].attributes.reserve_in_usd));
    expect(p[0].assumed).toBe(true);
    expect(p[0].dex).toBe(d.data[0].relationships.dex.data.id);
    expect(attrs(fixture("market").body).decimals).toBe(6);
    expect(attrs(fixture("info").body).symbol).toBe("JUP");
    d.data[0].attributes.pool_fee_percentage = "0.1";
    expect(parsePools(d, JUP)[0]).toMatchObject({ assumed: false, fee: 0.001 });
    expect(
      activePools([
        { ...p[0], dex: "pump-fun" },
        { ...p[1], dex: "pumpswap" },
      ]),
    ).toHaveLength(1);
    expect(num(null)).toBeNull();
  });
  it("requires 10 ranks and complete calendar windows", () => {
    const d = fixture("holders").body;
    expect(concentration(d)).toBeCloseTo(64.7052, 2);
    d.data.attributes.holders.pop();
    expect(concentration(d)).toBeNull();
    const c = fixture("candles");
    const now = Date.parse(c.fetchedAt);
    expect(volumes(c.body, now)?.week).toBeGreaterThan(0);
    const current = c.body.data.attributes.ohlcv_list[0];
    current[5] = 1e20;
    expect(volumes(c.body, now)!.week).toBeLessThan(1e10);
    c.body.data.attributes.ohlcv_list.pop();
    expect(volumes(c.body, now)).toBeNull();
  });
  it("reads real Solana mint fields and Jupiter raw units without rounding", () => {
    expect(parseMint(fixture("rpc").body)).toMatchObject({
      mintAuthority: null,
      freezeAuthority: null,
      decimals: 6,
    });
    expect(parseMint({ result: { value: null } })).toBeNull();
    expect(fixture("buy").body.outAmount).toBe(fixture("sell").body.inAmount);
  });
  it.each(["JUP", "WIF", "BONK"])(
    "resolves %s with exact symbols first",
    (q) => {
      expect(
        choices(fixture("search-" + q).body, q)[0]
          .symbol.replace(/^\$/, "")
          .toUpperCase(),
      ).toBe(q);
      expect(choices(fixture("trending").body)[0].mint).toMatch(
        /^[A-Za-z0-9]+$/,
      );
    },
  );
});
