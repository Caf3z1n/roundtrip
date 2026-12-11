import { PublicKey, VersionedTransaction } from "@solana/web3.js";
import { observe, type Observation } from "./http.ts";
import {
  attrs,
  activePools,
  choices,
  concentration,
  num,
  parseMint,
  parsePools,
  volumes,
  type Document,
} from "./parse.ts";
import { estimate, verdict, warnings } from "./model.ts";
import { USDC, shortMint, type Quote, type Source } from "./shared.ts";

const network = "/networks/solana";
const jupiter = "https://lite-api.jup.ag/swap/v1";
export function validKey(key: unknown): key is string {
  if (typeof key !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(key))
    return false;
  try {
    return new PublicKey(key).toBase58() === key;
  } catch {
    return false;
  }
}
export const validMint = (key: unknown): key is string =>
  validKey(key) && key !== USDC;
function cg(path: string) {
  const demo = process.env.COINGECKO_PLAN === "demo";
  const host = demo
    ? "https://api.coingecko.com"
    : "https://pro-api.coingecko.com";
  const url = host + "/api/v3/onchain" + path;
  const key = process.env.COINGECKO_API_KEY;
  return observe<Document>("cg", url, url, {
    headers: key
      ? { [demo ? "x-cg-demo-api-key" : "x-cg-pro-api-key"]: key }
      : {},
  });
}
function parsed<A, B>(raw: Observation<A>, fn: (b: A) => B): Observation<B> {
  if (raw.value === null) return { value: null, source: raw.source };
  try {
    const value = fn(raw.value);
    return {
      value,
      source:
        value === null
          ? { ...raw.source, status: "data unavailable" }
          : raw.source,
    };
  } catch {
    return {
      value: null,
      source: { ...raw.source, status: "invalid provider response" },
    };
  }
}
export async function discover(query?: string, page = 1) {
  const qs = new URLSearchParams({
    include: "base_token,quote_token",
    page: String(page),
  });
  if (query) {
    qs.set("network", "solana");
    qs.set("query", query);
  }
  const r = await cg(
    (query ? "/search/pools" : network + "/trending_pools") + "?" + qs,
  );
  return parsed(r, (d) => choices(d, query));
}
export async function poolData(mint: string) {
  const root = network + "/tokens/" + mint;
  const [market, listed] = await Promise.all([
    cg(root + "?include=top_pools"),
    cg(
      root +
        "/pools?include=base_token,quote_token,dex&include_volume_breakdown=true",
    ),
  ]);
  const pools = parsed(listed, (d) => activePools(parsePools(d, mint)));
  const token = parsed(market, (d) => {
    const a = attrs(d);
    if (a.address !== mint) throw Error("Unexpected token");
    return {
      symbol: String(a.symbol),
      name: String(a.name),
      price: num(a.price_usd),
      decimals: num(a.decimals),
      volume: num(a.volume_usd?.h24),
      image: (a.image_url ?? null) as string | null,
    };
  });
  return { token, pools };
}
async function quote(input: string, output: string, amount: string) {
  const qs = new URLSearchParams({
    inputMint: input,
    outputMint: output,
    amount,
    slippageBps: "50",
    swapMode: "ExactIn",
  });
  const url = jupiter + "/quote?" + qs;
  const r = await observe<Quote>("jup", url, url);
  return parsed(r, (q) => {
    if (
      q.inputMint !== input ||
      q.outputMint !== output ||
      q.inAmount !== amount ||
      !/^\d+$/.test(q.outAmount) ||
      BigInt(q.outAmount) <= 0n ||
      !q.routePlan?.length
    )
      throw Error("Invalid quote");
    return q;
  });
}
export async function quotes(mint: string, amount: number) {
  const buy = await quote(USDC, mint, String(Math.round(amount * 1e6)));
  const sell = buy.value ? await quote(mint, USDC, buy.value.outAmount) : null;
  const back = sell?.value ? Number(sell.value.outAmount) / 1e6 : null;
  const noRoute = [buy, sell].some((r) => r?.source.status === "no route");
  return {
    buy,
    sell,
    back,
    cost: back === null ? null : ((amount - back) * 100) / amount,
    noRoute,
  };
}
export async function compare(mint: string, amount: number) {
  const [market, jup] = await Promise.all([
    poolData(mint),
    quotes(mint, amount),
  ]);
  const model = estimate(
    amount,
    market.pools.value ?? [],
    market.token.value?.price ?? null,
  );
  const back = jup.back ?? model?.back ?? null;
  const cost = jup.cost ?? model?.cost ?? null;
  return {
    mint,
    amount,
    ...market,
    jup,
    model,
    back,
    cost,
    method:
      jup.back !== null
        ? "Jupiter quote"
        : model
          ? "CoinGecko estimate"
          : "Unavailable",
    verdict: verdict(cost, jup.noRoute),
    gap: jup.cost !== null && model ? model.cost - jup.cost : null,
  };
}
async function riskData(mint: string) {
  const root = network + "/tokens/" + mint;
  const [info, holders, candles, rpc] = await Promise.all([
    cg(root + "/info"),
    cg(root + "/top_holders"),
    cg(
      root +
        "/ohlcv/day?aggregate=1&limit=31&currency=usd&include_empty_intervals=true",
    ),
    observe(
      "rpc",
      process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com",
      "Solana RPC · getAccountInfo (jsonParsed)",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "getAccountInfo",
          params: [mint, { encoding: "jsonParsed" }],
        }),
      },
      "mint:" + mint,
    ),
  ]);
  return {
    info: parsed(info, (d) => {
      const a = attrs(d);
      return {
        name: a.name as string,
        symbol: a.symbol as string,
        image: a.image_url as string | null,
        holders: num(a.holders?.count),
        score: num(a.gt_score),
      };
    }),
    holders: parsed(holders, concentration),
    candles: parsed(candles, (d) => volumes(d, Date.now())),
    rpc: parsed(rpc, parseMint),
  };
}
export async function report(mint: string, amount: number) {
  const [result, risk] = await Promise.all([
    compare(mint, amount),
    riskData(mint),
  ]);
  return {
    ...result,
    risk,
    symbol:
      result.token.value?.symbol ?? risk.info.value?.symbol ?? shortMint(mint),
    warnings: warnings(
      result.pools.value ?? [],
      risk.rpc.value,
      risk.holders.value,
      risk.candles.value,
      Date.now(),
    ),
  };
}
export type Report = Awaited<ReturnType<typeof report>>;
export type Comparison = Awaited<ReturnType<typeof compare>>;
export async function unsignedSwap(account: string, buy: Quote) {
  const url = jupiter + "/swap";
  const r = await observe<{ swapTransaction: string }>(
    "jup",
    url,
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        quoteResponse: buy,
        userPublicKey: account,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
      }),
    },
    url,
    0,
  );
  if (!r.value?.swapTransaction) return null;
  try {
    const tx = VersionedTransaction.deserialize(
      Buffer.from(r.value.swapTransaction, "base64"),
    );
    if (
      tx.version !== 0 ||
      tx.message.header.numRequiredSignatures !== 1 ||
      tx.message.staticAccountKeys[0].toBase58() !== account ||
      tx.signatures.some((s) => s.some(Boolean))
    )
      return null;
    return r.value.swapTransaction;
  } catch {
    return null;
  }
}
export function sources(r: Report): [string, Source][] {
  return [
    ["Price, decimals & daily volume", r.token.source],
    ["Reserves, fees & pool ages", r.pools.source],
    ["Token profile & holder count", r.risk.info.source],
    ["Top 10 holders", r.risk.holders.source],
    ["Daily trading averages", r.risk.candles.source],
    ["Authorities & supply", r.risk.rpc.source],
    ["Jupiter buy", r.jup.buy.source],
    ...(r.jup.sell
      ? [["Jupiter sell", r.jup.sell.source] as [string, Source]]
      : []),
  ];
}
