export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
export const PRESETS = [50, 200, 1000] as const;
export function parseAmount(value: unknown) {
  if (typeof value !== "string" || !/^\d{1,5}(?:\.\d{1,2})?$/.test(value))
    return null;
  const n = Number(value);
  return n >= 1 && n <= 10000 ? n : null;
}
export const dollars = (n: number, cents = true) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  }).format(n);
export const pct = (n: number) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n) + "%";
export const shortMint = (s: string) => s.slice(0, 4) + "…" + s.slice(-4);
export type TokenChoice = {
  mint: string;
  name: string;
  symbol: string;
  image: string | null;
  marketCap: number | null;
};
export type Pool = {
  address: string;
  name: string;
  dex: string;
  reserve: number | null;
  volume: number | null;
  fee: number;
  assumed: boolean;
  created: string | null;
};
export type Source = { endpoint: string; fetchedAt: string; status: string };
export type Quote = {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  otherAmountThreshold: string;
  priceImpactPct: string;
  contextSlot?: number;
  routePlan: {
    swapInfo: {
      label: string;
      feeAmount?: string;
      feeMint?: string;
      inputMint: string;
      outputMint: string;
    };
  }[];
};
