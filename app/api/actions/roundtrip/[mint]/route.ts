import { getAction, postAction, options } from "@/lib/action";
type Context = { params: Promise<{ mint: string }> };
export const OPTIONS = options;
export async function GET(req: Request, c: Context) {
  return getAction(req, (await c.params).mint);
}
export async function POST(req: Request, c: Context) {
  return postAction(req, (await c.params).mint);
}
