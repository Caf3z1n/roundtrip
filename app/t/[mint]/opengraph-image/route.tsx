import { ImageResponse } from "next/og";
import { compare, validMint } from "@/lib/server";
import { dollars, parseAmount, pct, shortMint } from "@/lib/shared";
export const dynamic = "force-dynamic";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ mint: string }> },
) {
  const { mint } = await params,
    amount = parseAmount(new URL(req.url).searchParams.get("amount") ?? "200");
  if (!validMint(mint) || amount === null)
    return new Response("Invalid token or amount", { status: 400 });
  const r = await compare(mint, amount);
  const blue = "#3156de",
    ink = "#172037";
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        padding: "46px 60px",
        backgroundColor: "#f7f9fd",
        color: ink,
        width: "100%",
        height: "100%",
        fontFamily: "sans-serif",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 16,
          fontSize: 38,
          fontWeight: 700,
        }}
      >
        <svg width="52" height="52" viewBox="0 0 52 52">
          <rect width="52" height="52" rx="15" fill={blue} />
          <path
            d="M10 25q0-12 13-12h12l-5-4m6 4-5 6M42 27q0 12-13 12H17l5 4m-6-4 5-6"
            stroke="white"
            strokeWidth="3"
            fill="none"
          />
        </svg>
        Round Trip
      </div>
      <div
        style={{ display: "flex", fontSize: 30, color: blue, marginTop: 38 }}
      >
        {r.token.value?.symbol ?? shortMint(mint)} · {r.method}
      </div>
      <div style={{ display: "flex", fontSize: 34, marginTop: 20 }}>
        Buy {dollars(amount, amount % 1 !== 0)} and sell right away. You get
        back about
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 108,
          fontWeight: 700,
          letterSpacing: -5,
        }}
      >
        {r.back === null ? "Unavailable" : dollars(r.back)}
      </div>
      <div style={{ display: "flex", fontSize: 32, color: blue }}>
        {r.verdict}
        {r.cost !== null ? "  ·  " + pct(r.cost) + " round-trip cost" : ""}
        {r.jup.noRoute ? "  ·  No Jupiter route" : ""}
      </div>
      <div
        style={{
          display: "flex",
          marginTop: "auto",
          fontSize: 24,
          color: "#525f76",
        }}
      >
        Powered by CoinGecko API · On-chain data provided by GeckoTerminal
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      headers: { "Cache-Control": "public, max-age=30" },
    },
  );
}
