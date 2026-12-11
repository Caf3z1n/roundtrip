import fs from "node:fs/promises";
const mint = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const usdc = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const root = "/networks/solana";
const token = root + "/tokens/" + mint;
const endpoints = {
  market: token + "?include=top_pools",
  pools:
    token +
    "/pools?include=base_token,quote_token,dex&include_volume_breakdown=true",
  info: token + "/info",
  holders: token + "/top_holders",
  candles:
    token +
    "/ohlcv/day?aggregate=1&limit=31&currency=usd&include_empty_intervals=true",
  trending: root + "/trending_pools?include=base_token,quote_token",
  ...Object.fromEntries(
    ["BONK", "JUP", "WIF"].map((q) => [
      "search-" + q,
      "/search/pools?network=solana&query=" +
        q +
        "&include=base_token,quote_token",
    ]),
  ),
};
const demo = process.env.COINGECKO_PLAN === "demo";
const host = demo ? "api.coingecko.com" : "pro-api.coingecko.com";
await fs.mkdir("tests/fixtures", { recursive: true });
async function capture(name, url, init, trim) {
  const res = await fetch(url, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  console.log(name, res.status);
  if (!res.ok) return;
  const body = await res.json();
  if (body.error) {
    console.log(name, "provider error", body.error.code);
    return;
  }
  trim?.(body);
  await fs.writeFile(
    "tests/fixtures/" + name + ".json",
    JSON.stringify(
      {
        endpoint: name === "rpc" ? "getAccountInfo (jsonParsed)" : url,
        fetchedAt: new Date().toISOString(),
        body,
      },
      null,
      2,
    ) + "\n",
  );
  return body;
}
for (const [name, path] of Object.entries(endpoints)) {
  await capture(
    name,
    "https://" + host + "/api/v3/onchain" + path,
    {
      headers: {
        [demo ? "x-cg-demo-api-key" : "x-cg-pro-api-key"]:
          process.env.COINGECKO_API_KEY,
      },
    },
    (b) => {
      if (Array.isArray(b.data)) b.data = b.data.slice(0, 3);
      if (Array.isArray(b.included)) {
        const ids = new Set(
          (Array.isArray(b.data) ? b.data : [b.data]).flatMap((r) =>
            Object.values(r.relationships ?? {}).flatMap((x) =>
              Array.isArray(x.data) ? x.data.map((i) => i.id) : [x.data?.id],
            ),
          ),
        );
        b.included = b.included.filter((i) => ids.has(i.id)).slice(0, 7);
      }
      if (name === "holders" && b.data?.attributes?.holders)
        b.data.attributes.holders = b.data.attributes.holders.slice(0, 10);
    },
  );
  await new Promise((r) => setTimeout(r, demo ? 2200 : 620));
}
await capture(
  "rpc",
  process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com",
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
);
const quote =
  "https://lite-api.jup.ag/swap/v1/quote?swapMode=ExactIn&slippageBps=50";
const buy = await capture(
  "buy",
  quote + "&inputMint=" + usdc + "&outputMint=" + mint + "&amount=200000000",
);
if (buy) {
  await new Promise((r) => setTimeout(r, 1100));
  await capture(
    "sell",
    quote +
      "&inputMint=" +
      mint +
      "&outputMint=" +
      usdc +
      "&amount=" +
      buy.outAmount,
  );
  await new Promise((r) => setTimeout(r, 1100));
  await capture(
    "swap",
    "https://lite-api.jup.ag/swap/v1/swap",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        quoteResponse: buy,
        userPublicKey: "53unSgGWqEWANcPYRF35B2Bgf8BkszUtcccKiXwGGLyr",
        dynamicComputeUnitLimit: true,
        wrapAndUnwrapSol: true,
      }),
    },
    (body) => {
      for (const field of Object.keys(body))
        if (
          ![
            "swapTransaction",
            "lastValidBlockHeight",
            "prioritizationFeeLamports",
            "computeUnitLimit",
            "simulationError",
          ].includes(field)
        )
          delete body[field];
    },
  );
}
