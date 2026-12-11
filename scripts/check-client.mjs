import fs from "node:fs/promises";
import path from "node:path";
export async function checkClient(dir, key) {
  let files = 0;
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      files += await checkClient(p, key);
      continue;
    }
    const b = await fs.readFile(p);
    if (
      (key && b.includes(Buffer.from(key))) ||
      b.includes("x-cg-pro-api-key") ||
      b.includes("x-cg-demo-api-key")
    )
      throw Error("Server credential material found in static assets");
    files++;
  }
  return files;
}
if (process.argv[1]?.endsWith("check-client.mjs")) {
  const key = process.env.COINGECKO_API_KEY;
  const count = await checkClient(".next/static", key);
  if (!count) throw Error("No static assets found");
  console.log(
    "Client check passed across " +
      count +
      " files (" +
      (key
        ? "configured key and header names"
        : "header names only, no key configured") +
      ").",
  );
}
