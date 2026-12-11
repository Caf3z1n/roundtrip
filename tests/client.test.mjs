import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { expect, it } from "vitest";
import { checkClient } from "../scripts/check-client.mjs";
it("detects the exact configured credential even without its environment variable name", async () => {
  await mkdir(".cache", { recursive: true });
  const dir = await mkdtemp(join(".cache", "round-trip-"));
  try {
    await writeFile(join(dir, "chunk.js"), "public content");
    expect(await checkClient(dir, "canary-test-value")).toBe(1);
    await writeFile(join(dir, "chunk.js"), 'const k="canary-test-value"');
    await expect(checkClient(dir, "canary-test-value")).rejects.toThrow();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
