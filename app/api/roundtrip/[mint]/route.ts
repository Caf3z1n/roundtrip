import { report, validMint } from "@/lib/server";
import { parseAmount } from "@/lib/shared";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ mint: string }> },
) {
  const { mint } = await params;
  const amount = parseAmount(
    new URL(req.url).searchParams.get("amount") ?? "200",
  );
  if (!validMint(mint) || amount === null)
    return Response.json(
      { message: "Choose a valid token and an amount from $1 to $10,000." },
      { status: 400 },
    );
  return Response.json(await report(mint, amount), {
    headers: { "Cache-Control": "no-store" },
  });
}
