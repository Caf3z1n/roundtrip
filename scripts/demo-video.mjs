// Records the demo video: the live app in a phone frame (left) with English captions and evidence panels (right), 1920x1080.
// Usage (app running on BASE): node scripts/demo-video.mjs [baseUrl] [outDir]
//   ffmpeg -i <outDir>/raw.webm -c:v libx264 -crf 23 -pix_fmt yuv420p -movflags +faststart docs/demo.mp4
// Needs playwright-core and Chromium (PLAYWRIGHT_CHROMIUM or the default ms-playwright path on Windows).
// Every number on screen comes from the running app, its Action endpoint, data/validation.json, or a live RPC simulation.
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const base = process.argv[2] ?? "http://localhost:3000";
const root = process.env.ROUNDTRIP_ROOT ?? path.resolve(import.meta.dirname, "..");
const outDir = process.argv[3] ?? path.join(root, "docs/demo");
const exe = process.env.PLAYWRIGHT_CHROMIUM ?? path.join(os.homedir(), "AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe");
fs.mkdirSync(outDir, { recursive: true });

const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const actionsJson = await (await fetch(`${base}/actions.json`)).json();
const getRes = await fetch(`${base}/api/actions/roundtrip/${JUP}`);
const getJson = await getRes.json();
const getHeaders = { "x-action-version": getRes.headers.get("x-action-version"), "x-blockchain-ids": getRes.headers.get("x-blockchain-ids"), "access-control-allow-origin": getRes.headers.get("access-control-allow-origin") };
let verify = null;
try {
  const out = execFileSync(process.execPath, [path.join(root, "scripts/verify-action.mjs")], { cwd: root, env: { ...process.env, ROUNDTRIP_BASE_URL: base }, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 180000 });
  verify = JSON.parse(out.slice(out.indexOf("{")));
} catch { verify = null; }
const validation = JSON.parse(fs.readFileSync(path.join(root, "data/validation.json"), "utf8"));

const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const host = `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box} body{margin:0;width:1920px;height:1080px;background:#eef1f8;font-family:Inter,system-ui,sans-serif;color:#141a2e;overflow:hidden}
  .phone{position:absolute;left:170px;top:40px;width:477px;height:999px;border-radius:56px;background:#141a2e;padding:14px;box-shadow:0 30px 80px rgba(20,26,46,.25)}
  .phone iframe{width:390px;height:844px;border:0;border-radius:42px;background:#fff;transform:scale(1.15);transform-origin:0 0}
  .side{position:absolute;left:720px;top:90px;width:1080px}
  .brand{font-weight:700;font-size:22px;letter-spacing:-.01em;color:#2f54eb;margin-bottom:26px}
  #cap{font-size:44px;line-height:1.22;font-weight:650;letter-spacing:-.02em;min-height:170px}
  #cap b{color:#2f54eb}
  #panel{margin-top:30px;background:#fff;border:1px solid #d9deea;border-radius:22px;padding:26px 30px;font:19px/1.45 ui-monospace,Consolas,monospace;white-space:pre-wrap;max-height:640px;overflow:hidden;display:none}
  #panel.on{display:block} #panel h4{font:600 15px Inter,system-ui;margin:0 0 12px;color:#5b6380;text-transform:uppercase;letter-spacing:.08em}
  #panel img{width:100%;border-radius:12px;border:1px solid #d9deea}
  .foot{position:absolute;left:720px;bottom:46px;font-size:18px;color:#5b6380}
</style></head><body>
<div class="phone"><iframe id="app" src="${base}/"></iframe></div>
<div class="side"><div class="brand">Round Trip · Long Tail hackathon demo</div><div id="cap"></div><div id="panel"></div></div>
<div class="foot">Powered by CoinGecko API · On-chain data provided by GeckoTerminal · Read-only: nothing is signed or sent</div>
</body></html>`;
const hostFile = path.join(outDir, "host.html");
fs.writeFileSync(hostFile, host);

const browser = await chromium.launch({ executablePath: exe });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir: outDir, size: { width: 1920, height: 1080 } } });
await ctx.addInitScript(() => {
  if (window.top === window) return;
  window.addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style");
    st.textContent = `#demo-cursor{position:fixed;z-index:2147483647;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(47,84,235,.25);border:2px solid #2f54eb;pointer-events:none;transition:transform .12s}#demo-cursor.down{transform:scale(.7)} nextjs-portal{display:none!important}`;
    document.head.appendChild(st);
    const c = document.createElement("div"); c.id = "demo-cursor"; c.style.left = "-40px"; document.body.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; }, true);
    addEventListener("mousedown", () => c.classList.add("down"), true);
    addEventListener("mouseup", () => c.classList.remove("down"), true);
  });
});
const page = await ctx.newPage();
// Serve the host page from the app's own origin so the iframe is same-origin.
await page.route(`${base}/__demo-host`, (r) => r.fulfill({ body: host, contentType: "text/html" }));
await page.goto(`${base}/__demo-host`);
await page.waitForTimeout(2500);
const app = page.frameLocator("#app");
const wait = (ms) => page.waitForTimeout(ms);
const caption = (html) => page.evaluate((h) => { document.getElementById("cap").innerHTML = h; }, html);
const panel = (html) => page.evaluate((h) => { const p = document.getElementById("panel"); p.innerHTML = h; p.classList.toggle("on", !!h); }, html);
async function click(loc) {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  if (b) await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 20 });
  await wait(250);
  await loc.click();
}
const result = app.getByRole("region", { name: "Round trip result" });
const settle = async () => { await wait(800); await result.getByText("You get back about").first().waitFor({ timeout: 60000 }).catch(() => {}); await wait(700); };

// 1. The question
await caption("Before you buy a Solana token, one question matters: <b>what would you get back if you sold it right away?</b>");
await wait(6000);
await caption("Round Trip answers in one plain number, from real quotes, with no jargon.");
await wait(4500);

// 2. A well-known token
await click(app.getByPlaceholder("Token name, ticker or mint"));
await app.getByPlaceholder("Token name, ticker or mint").pressSequentially("WIF", { delay: 140 });
await app.getByPlaceholder("Token name, ticker or mint").press("Enter");
await caption("Type a name, ticker or mint address.");
await app.getByText("dogwifhat").first().waitFor({ timeout: 60000 });
await wait(1500);
await click(app.getByRole("button", { name: /dogwifhat/ }).first());
await settle();
await caption("Buy $200 of WIF, sell it straight back: the answer is the dollar amount you'd get back, and a simple verdict.");
await wait(7000);
await click(app.getByRole("button", { name: "$1,000" }));
await settle();
await caption("Change the amount and the answer updates. The bar shows what you keep and what the round trip costs.");
await wait(6500);

// 3. A trending small token
const chip = app.locator(".trending button").first();
await chip.waitFor({ timeout: 20000 }).catch(() => {});
if (await chip.count()) { await click(chip); await settle(); }
await caption("Trending tokens are one tap away. Smaller pools cost more to get out of, and the verdict says so in plain words.");
await wait(7000);
await caption("Up to three warnings, only when the data shows them: one pool holding all the liquidity, a creator who can still mint or freeze, volume drying up, a few wallets holding most of the supply.");
await wait(8000);

// 4. Show the numbers
await click(app.getByRole("button", { name: /Show the numbers/ }).first());
await wait(1200);
await caption("“Show the numbers” opens everything behind the answer: the Jupiter buy and sell quotes, and our own estimate from CoinGecko on-chain pool data.");
await wait(7000);
const drawer = app.locator("dialog[open]").first();
for (let i = 0; i < 6; i++) { await drawer.evaluate((d) => { const s = [d, ...d.querySelectorAll("*")].find((el) => el.scrollHeight > el.clientHeight + 20 && getComputedStyle(el).overflowY !== "visible") || d; s.scrollBy({ top: 260, behavior: "smooth" }); }).catch(() => {}); await wait(900); }
await caption("Each figure lists its pools, fees, formula, CoinGecko endpoint and fetch time.");
await wait(5000);
await page.keyboard.press("Escape").catch(() => {});
await app.locator("body").press("Escape").catch(() => {});
await wait(800);

// 5. Validation
const v = validation.summary ?? validation;
const pct = (x) => (x * 100).toFixed(0) + "%";
const vLines = [
  `Measured ${validation.startedAt} → ${validation.finishedAt}`,
  `Tokens: ${v.tokens} · amounts: $50, $200, $1,000`,
  `Pairs with both answers: ${v.paired} of ${v.attempted} (${pct(v.coverage)})`,
  `Median gap, estimate vs Jupiter: ${v.medianAbsPp.toFixed(2)} pp`,
  `Within ±2 pp: ${pct(v.within2)} of pairs`,
].join("\n");
await caption("How far to trust the estimate? We compared it with live Jupiter round trips for 25 tokens at three amounts.");
await panel(`<h4>data/validation.json · summary</h4>${esc(vLines)}`);
await wait(9000);

// 6. Share link and card
await panel(`<h4>Share card · /t/{mint}/opengraph-image</h4><img src="${base}/t/${JUP}/opengraph-image?amount=200">`);
await caption("Every answer has a shareable link with its own card.");
await wait(6000);

// 7. Blink
await caption("The same check works as a <b>Solana Action / Blink</b>: paste the link in a Blink-aware wallet or on X and it unfurls with the answer.");
await panel(`<h4>GET /api/actions/roundtrip/{JUP}</h4>${esc(JSON.stringify({ headers: getHeaders, title: getJson.title, description: getJson.description, label: getJson.label, buttons: (getJson.links?.actions ?? []).map((a) => a.label) }, null, 2))}`);
await wait(10000);
if (verify) {
  await caption("Pressing a button returns an <b>unsigned</b> Jupiter transaction for the user's own wallet. We never sign or send. We only simulate it over RPC.");
  await panel(`<h4>POST + simulateTransaction (sigVerify: false)</h4>${esc(JSON.stringify({ status: verify.status, transaction: verify.transaction, simulation: { slot: verify.simulation?.slot, err: verify.simulation?.err, units: verify.simulation?.units } }, null, 2))}`);
  await wait(9000);
}
await panel(`<h4>/actions.json</h4>${esc(JSON.stringify(actionsJson, null, 2))}`);
await caption("actions.json maps every shareable page to its Action, checked with the official Blinks inspector code run locally.");
await wait(6500);

// 8. Outro
await panel("");
await click(app.getByRole("button", { name: "$200" }));
await settle();
await caption("Round Trip: before you buy, see what you'd get back.<br><span style='font-size:28px;font-weight:500;color:#5b6380'>Powered by CoinGecko API · On-chain data provided by GeckoTerminal</span>");
await wait(6000);

const video = page.video();
await ctx.close();
await browser.close();
const raw = path.join(outDir, "raw.webm");
fs.renameSync(await video.path(), raw);
console.log("video:", raw);
