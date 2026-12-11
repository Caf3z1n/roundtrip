import { createActionHeaders } from "@solana/actions";
import type {
  ActionGetResponse,
  ActionPostResponse,
  ActionsJson,
} from "@solana/actions";
import {
  compare,
  validKey,
  validMint,
  unsignedSwap,
  type Comparison,
} from "./server";
import { PRESETS, dollars, parseAmount, pct, shortMint } from "./shared";
export const headers = {
  ...createActionHeaders({ chainId: "mainnet", actionVersion: "2.4" }),
  "Cache-Control": "no-store",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
export const rules: ActionsJson = {
  rules: [
    { pathPattern: "/t/*", apiPath: "/api/actions/roundtrip/*" },
    { pathPattern: "/api/actions/**", apiPath: "/api/actions/**" },
  ],
};
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers });
export const options = () => new Response(null, { status: 204, headers });
function answer(r: Comparison) {
  if (r.back === null) return dollars(r.amount, false) + " → unavailable";
  return (
    dollars(r.amount, false) +
    " → about " +
    dollars(r.back) +
    " back (" +
    r.method +
    (r.jup.noRoute ? ", no Jupiter route" : "") +
    ")"
  );
}
export async function getAction(req: Request, mint: string) {
  if (!validMint(mint))
    return json({ message: "Enter a Solana token mint other than USDC." }, 400);
  const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
  const url = "/api/actions/roundtrip/" + mint;
  const results = await Promise.all(PRESETS.map((a) => compare(mint, a)));
  const symbol = results[0].token.value?.symbol ?? shortMint(mint);
  const response: ActionGetResponse = {
    type: "action",
    icon: new URL("/t/" + mint + "/opengraph-image?amount=200", origin).href,
    title: "Round Trip · " + symbol,
    label: "Buy with USDC",
    description:
      "Buy " +
      symbol +
      " with USDC and preview an immediate sale. " +
      results.map(answer).join(". ") +
      ". Only the purchase is prepared. Powered by CoinGecko API (https://www.coingecko.com/en/api/). On-chain data provided by GeckoTerminal (https://www.geckoterminal.com).",
    links: {
      actions: [
        ...PRESETS.map((amount) => ({
          type: "transaction" as const,
          label: "Buy " + dollars(amount, false),
          href: url + "?amount=" + amount,
        })),
        {
          type: "transaction",
          label: "Buy with USDC",
          href: url + "?amount={amount}",
          parameters: [
            {
              name: "amount",
              type: "number",
              label: "USDC amount",
              required: true,
              min: 1,
              max: 10000,
            },
          ],
        },
      ],
    },
  };
  return json(response);
}
export async function postAction(req: Request, mint: string) {
  if (!validMint(mint))
    return json({ message: "Enter a Solana token mint other than USDC." }, 400);
  const amount = parseAmount(new URL(req.url).searchParams.get("amount"));
  if (amount === null)
    return json(
      { message: "Enter $1–$10,000, with at most two decimal places." },
      400,
    );
  const body = await req.json().catch(() => null);
  if (!validKey(body?.account))
    return json({ message: "A valid Solana account is required." }, 400);
  const r = await compare(mint, amount);
  if (r.jup.noRoute)
    return json(
      { message: "Jupiter found no round-trip route for this amount." },
      422,
    );
  if (!r.jup.buy.value || r.jup.back === null || r.jup.cost === null)
    return json(
      { message: "Jupiter could not quote both legs. Please try again." },
      503,
    );
  const transaction = await unsignedSwap(body.account, r.jup.buy.value);
  if (!transaction)
    return json(
      {
        message:
          "Jupiter could not prepare an unsigned purchase. Refresh and try again.",
      },
      503,
    );
  const response: ActionPostResponse = {
    type: "transaction",
    transaction,
    message:
      "Buy for " +
      dollars(amount) +
      ". An immediate sale is quoted at " +
      dollars(r.jup.back) +
      ". Expected round-trip cost " +
      pct(r.jup.cost) +
      ", before network fees. This transaction buys only.",
  };
  return json(response);
}
