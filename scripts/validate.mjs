import fs from "node:fs/promises";
const { discover, compare } = await import("../lib/api.ts");
const { PRESETS } = await import("../lib/shared.ts");
const startedAt = new Date().toISOString();
const sample = new Map();
function add(token, group) {
  if (token && !sample.has(token.mint) && sample.size < 25)
    sample.set(token.mint, { ...token, group });
}
const clean = (s) => s.replace(/^\$/, "").toUpperCase();
for (const [symbol, mint] of Object.entries({
  JUP: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  BONK: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  WIF: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
})) {
  const search = await discover(symbol);
  add(
    search.value?.find(
      (t) => t.mint === mint && clean(t.symbol) === symbol,
    ) ?? { mint, symbol, marketCap: null },
    "major",
  );
}
const trending = [];
for (let page = 1; page <= 3; page++)
  trending.push(...((await discover(undefined, page)).value ?? []));
for (const t of trending
  .filter((t) => t.marketCap > 0 && t.marketCap < 5e6)
  .slice(0, 6))
  add(t, "trending, market cap under $5M");
for (const t of trending) add(t, "trending");
if (sample.size < 22)
  throw Error("Insufficient trending coverage. Existing validation retained.");
const rows = [];
for (const t of sample.values()) {
  for (const amount of PRESETS) {
    const r = await compare(t.mint, amount);
    rows.push({
      mint: t.mint,
      symbol: t.symbol,
      group: t.group,
      marketCap: t.marketCap,
      amount,
      modelBack: r.model?.back ?? null,
      modelCost: r.model?.cost ?? null,
      jupiterBack: r.jup.back,
      jupiterCost: r.jup.cost,
      gapPp: r.gap,
      verdict: r.verdict,
      buyRaw: r.jup.buy.value?.outAmount ?? null,
      sellInputRaw: r.jup.sell?.value?.inAmount ?? null,
      sources: {
        pools: r.pools.source,
        market: r.token.source,
        buy: r.jup.buy.source,
        sell: r.jup.sell?.source ?? null,
      },
    });
  }
  console.log(t.symbol, rows.length, "pairs");
}
function median(v) {
  v.sort((a, b) => a - b);
  return v.length
    ? (v[Math.floor((v.length - 1) / 2)] + v[Math.floor(v.length / 2)]) / 2
    : null;
}
const paired = rows.filter((r) => r.gapPp !== null);
const errors = paired.map((r) => Math.abs(r.gapPp));
const tokenMedians = [...sample.keys()]
  .map((m) =>
    median(paired.filter((r) => r.mint === m).map((r) => Math.abs(r.gapPp))),
  )
  .filter((v) => v !== null);
const summary = {
  tokens: sample.size,
  attempted: rows.length,
  paired: paired.length,
  coverage: paired.length / rows.length,
  medianAbsPp: median(errors),
  within2: errors.length
    ? errors.filter((e) => e <= 2).length / errors.length
    : null,
  medianTokenPp: median(tokenMedians),
  pairedTokens: tokenMedians.length,
};
const data = { startedAt, finishedAt: new Date().toISOString(), summary, rows };
await fs.mkdir("data", { recursive: true });
await fs.writeFile("data/validation.tmp", JSON.stringify(data, null, 2) + "\n");
await fs.rename("data/validation.tmp", "data/validation.json");
console.log(summary);
