import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
export type Stats = {
  tokens: number;
  attempted: number;
  paired: number;
  coverage: number;
  medianAbsPp: number | null;
  within2: number | null;
  medianTokenPp: number | null;
  pairedTokens: number;
};
export async function validation(): Promise<{
  date: string;
  summary: Stats;
} | null> {
  try {
    const data = JSON.parse(
      await readFile(
        path.join(process.cwd(), "data", "validation.json"),
        "utf8",
      ),
    );
    return { date: data.finishedAt, summary: data.summary };
  } catch {
    return null;
  }
}
