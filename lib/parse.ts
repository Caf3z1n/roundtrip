import { USDC, type Pool, type TokenChoice } from "./shared.ts";
export function num(v: unknown) {
  if (
    (typeof v !== "number" && typeof v !== "string") ||
    String(v).trim() === ""
  )
    return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
// External JSON:API attributes differ by endpoint and plan. Normalize at the boundary.
type Item = {
  id: string;
  type: string;
  attributes: Record<string, any>;
  relationships?: Record<string, { data: { id: string } }>;
};
export type Document = { data: Item | Item[]; included?: Item[] };
export function attrs(d: Document) {
  return !Array.isArray(d.data) ? (d.data?.attributes ?? {}) : {};
}
const dexFees: Record<string, number> = {
  raydium: 0.0025,
  pumpswap: 0.0025,
  "raydium-clmm": 0.0025,
  "raydium-cp": 0.0025,
  orca: 0.003,
  meteora: 0.003,
};
export function parsePools(d: Document, mint: string): Pool[] {
  if (!Array.isArray(d.data)) throw Error("Invalid pools");
  return d.data
    .filter((p) =>
      ["base_token", "quote_token"].some(
        (k) => p.relationships?.[k]?.data.id === "solana_" + mint,
      ),
    )
    .map((p) => {
      const a = p.attributes,
        dex = p.relationships?.dex?.data.id ?? "unknown";
      const fee = num(a.pool_fee_percentage);
      const reported = fee !== null && fee >= 0 && fee < 100;
      return {
        address: a.address,
        name: a.name,
        dex,
        reserve: num(a.reserve_in_usd),
        volume: num(a.volume_usd?.h24),
        created: a.pool_created_at ?? null,
        fee: reported ? fee / 100 : (dexFees[dex] ?? 0.003),
        assumed: !reported,
      };
    });
}
export function activePools(pools: Pool[]) {
  const migrated = pools.some(
    (p) =>
      (p.reserve ?? 0) > 0 &&
      (p.dex === "pumpswap" || p.dex.startsWith("raydium")),
  );
  return migrated ? pools.filter((p) => p.dex !== "pump-fun") : pools;
}
export function choices(d: Document, query?: string): TokenChoice[] {
  if (!Array.isArray(d.data)) throw Error("Invalid pool list");
  const included = new Map(d.included?.map((i) => [i.id, i]));
  const found = new Map<string, TokenChoice>();
  const norm = (s: string) => s.toUpperCase().replace(/^\$/, "");
  for (const p of d.data)
    for (const side of query ? ["base_token", "quote_token"] : ["base_token"]) {
      const i = included.get(p.relationships?.[side]?.data.id ?? "");
      if (!i || i.type !== "token") continue;
      const a = i.attributes;
      if (!a.address || a.address === USDC || !a.symbol || found.has(a.address))
        continue;
      if (
        query &&
        ![a.symbol, a.name ?? ""].some((s) => norm(s).includes(norm(query)))
      )
        continue;
      found.set(a.address, {
        mint: a.address,
        name: a.name,
        symbol: a.symbol,
        image: a.image_url ?? null,
        marketCap:
          side === "base_token" ? num(p.attributes.market_cap_usd) : null,
      });
    }
  return [...found.values()].sort((a, b) =>
    query
      ? Number(norm(b.symbol) === norm(query)) -
        Number(norm(a.symbol) === norm(query))
      : 0,
  );
}
export function concentration(d: Document) {
  const list = attrs(d).holders;
  if (!Array.isArray(list)) return null;
  const ranks = list.filter((h) => Number(h.rank) >= 1 && Number(h.rank) <= 10);
  if (
    new Set(ranks.map((h) => Number(h.rank))).size !== 10 ||
    ranks.length !== 10 ||
    ranks.some((h) => num(h.percentage) === null)
  )
    return null;
  return ranks.reduce((s, h) => s + Number(h.percentage), 0);
}
export function volumes(d: Document, now: number) {
  const rows = attrs(d).ohlcv_list;
  if (!Array.isArray(rows)) return null;
  const day = Math.floor(now / 86400000) * 86400;
  const map = new Map(rows.map((r) => [r[0], num(r[5])]));
  const days = Array.from({ length: 30 }, (_, i) =>
    map.get(day - (i + 1) * 86400),
  );
  if (days.some((v) => v == null || v < 0)) return null;
  const avg = (n: number) =>
    days.slice(0, n).reduce<number>((s, v) => s + v!, 0) / n;
  return { week: avg(7), month: avg(30) };
}
export function parseMint(b: any) {
  const data = b?.result?.value?.data,
    info = data?.parsed?.info;
  if (
    !["spl-token", "spl-token-2022"].includes(data?.program) ||
    data?.parsed?.type !== "mint" ||
    !info ||
    typeof info.supply !== "string" ||
    !/^\d+$/.test(info.supply) ||
    !Number.isInteger(info.decimals) ||
    info.decimals < 0 ||
    info.decimals > 255 ||
    !("mintAuthority" in info) ||
    !("freezeAuthority" in info)
  )
    return null;
  return {
    mintAuthority: info.mintAuthority as string | null,
    freezeAuthority: info.freezeAuthority as string | null,
    supply: String(info.supply),
    decimals: Number(info.decimals),
  };
}
