import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Screen } from "@/components/Screen";
import { validMint } from "@/lib/server";
import { parseAmount, shortMint } from "@/lib/shared";
type Props = {
  params: Promise<{ mint: string }>;
  searchParams: Promise<{ amount?: string | string[] }>;
};
export const dynamic = "force-dynamic";
async function input(p: Props) {
  const { mint } = await p.params,
    amount = parseAmount((await p.searchParams).amount ?? "200");
  if (!validMint(mint) || amount === null) notFound();
  return { mint, amount };
}
export async function generateMetadata(p: Props): Promise<Metadata> {
  const { mint, amount } = await input(p),
    url = "/t/" + mint;
  const title = "Round Trip · $" + amount + " on " + shortMint(mint);
  const images = [
    {
      url: url + "/opengraph-image?amount=" + amount,
      width: 1200,
      height: 630,
      alt: "Immediate resale preview for a $" + amount + " purchase",
    },
  ];
  return {
    title,
    openGraph: { title, url: url + "?amount=" + amount, images },
    twitter: { card: "summary_large_image", title, images },
  };
}
export default async function TokenPage(p: Props) {
  return <Screen {...await input(p)} />;
}
