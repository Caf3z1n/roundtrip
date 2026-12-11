import { discover, validMint } from "@/lib/server";
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim();
  if (q && validMint(q)) return Response.json({ mint: q });
  if (q && !/^[\p{L}\p{N}$ ._-]{1,40}$/u.test(q))
    return Response.json(
      { message: "Enter a ticker or a valid Solana mint." },
      { status: 400 },
    );
  const r = await discover(q);
  return r.value
    ? Response.json({ tokens: r.value.slice(0, 10), source: r.source })
    : Response.json(
        { message: "CoinGecko search is unavailable. Try a mint address." },
        { status: 503 },
      );
}
