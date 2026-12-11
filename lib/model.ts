import type { Pool } from "./shared.ts";

// Both quotes inspect the same reserve snapshot. A dollar of token is marked at spot.
export function modelLeg(input: number, pools: Pool[]) {
  const live = pools.filter(
    (p) => p.reserve !== null && p.reserve > 0 && p.fee >= 0 && p.fee < 1,
  );
  if (!live.length || !(input > 0)) return null;
  const depth = live.map((p) => p.reserve! / 2);
  const keep = live.map((p) => 1 - p.fee);
  // Invert the derivative of R*x*g/(R+x*g) at a common marginal return.
  const allocation = (level: number, i: number) =>
    Math.max(0, (depth[i] * (Math.sqrt(keep[i] / level) - 1)) / keep[i]);
  let lo = 0,
    hi = Math.max(...keep);
  for (let k = 0; k < 96; k++) {
    const mid = (hi + lo) / 2;
    const total = live.reduce((sum, _, i) => sum + allocation(mid, i), 0);
    if (total > input) lo = mid;
    else hi = mid;
  }
  const raw = live.map((_, i) => allocation(lo || hi, i));
  const sum = raw.reduce((a, b) => a + b, 0);
  if (!sum || !Number.isFinite(sum)) return null;
  let fees = 0,
    output = 0;
  const allocations = live
    .map((p, i) => {
      const allocated = (input * raw[i]) / sum;
      fees += allocated * p.fee;
      const net = allocated * keep[i];
      const received = net / (1 + net / depth[i]);
      output += received;
      return { address: p.address, input: allocated, output: received };
    })
    .filter((p) => p.input > 0);
  return {
    input,
    output,
    fees,
    impact: Math.max(0, input - fees - output),
    allocations,
  };
}
export function estimate(amount: number, pools: Pool[], price: number | null) {
  const buy = modelLeg(amount, pools);
  const sell = buy && modelLeg(buy.output, pools);
  if (!buy || !sell) return null;
  return {
    buy,
    sell,
    tokens: price && price > 0 ? buy.output / price : null,
    back: sell.output,
    cost: (100 * (amount - sell.output)) / amount,
  };
}
export function verdict(cost: number | null, noRoute: boolean) {
  if (noRoute) return "Hard to exit";
  if (cost === null) return "Unavailable";
  return cost <= 3
    ? "Easy to exit"
    : cost <= 15
      ? "Costly to exit"
      : "Hard to exit";
}
export function warnings(
  pools: Pool[],
  authority: {
    mintAuthority: string | null;
    freezeAuthority: string | null;
  } | null,
  top: number | null,
  trend: { week: number; month: number } | null,
  now: number,
) {
  const flags: string[] = [];
  if (authority?.freezeAuthority)
    flags.push("A token authority can still freeze your tokens.");
  if (authority?.mintAuthority)
    flags.push("A token authority can still create more tokens.");
  const live = pools
    .filter((p) => (p.reserve ?? 0) > 0)
    .sort((a, b) => b.reserve! - a.reserve!);
  if (live.length === 1)
    flags.push("Only one listed pool holds this token’s liquidity.");
  if (top !== null && top >= 50)
    flags.push(
      "The top 10 holders own " + Math.round(top) + "% of the supply.",
    );
  if (trend && trend.month > 0 && trend.week / trend.month < 0.3)
    flags.push("Average daily trading fell by over 70% this week.");
  const age = live[0]?.created
    ? (now - Date.parse(live[0].created)) / 86400000
    : Infinity;
  if (age >= 0 && age < 3)
    flags.push("The largest listed pool is less than three days old.");
  return flags.slice(0, 3);
}
