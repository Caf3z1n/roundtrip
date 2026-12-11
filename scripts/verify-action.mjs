import fs from "node:fs/promises";
import assert from "node:assert/strict";
import { VersionedTransaction } from "@solana/web3.js";
const origin = "http://127.0.0.1:3130";
const mint = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const account = "53unSgGWqEWANcPYRF35B2Bgf8BkszUtcccKiXwGGLyr"; // Binance.US public wallet, Solscan label
const usdc = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const url = origin + "/api/actions/roundtrip/" + mint;
async function rpc(method, params) {
  const r = await fetch(
    process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com",
    {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    },
  );
  const b = await r.json();
  if (!r.ok || b.error)
    throw Error(method + " failed (" + (b.error?.code ?? r.status) + ")");
  return b.result;
}
const proof = { at: new Date().toISOString(), mint, account };
try {
  const accounts = await rpc("getTokenAccountsByOwner", [
    account,
    { mint: usdc },
    { encoding: "jsonParsed" },
  ]);
  const balance = accounts.value.reduce(
    (n, i) => n + BigInt(i.account.data.parsed.info.tokenAmount.amount),
    0n,
  );
  proof.usdcBalance = Number(balance) / 1e6;
  proof.balanceSlot = accounts.context.slot;
  assert(balance >= 50000000n, "Insufficient USDC for simulation");
  const get = await fetch(url);
  proof.get = {
    status: get.status,
    headers: Object.fromEntries(
      [...get.headers].filter(
        ([k]) =>
          k.startsWith("x-action") ||
          k.startsWith("x-blockchain") ||
          k.startsWith("access-control"),
      ),
    ),
    body: await get.json(),
  };
  assert.equal(get.status, 200);
  const post = await fetch(url + "?amount=50", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ account }),
  });
  const body = await post.json();
  proof.post = {
    status: post.status,
    type: body.type,
    message: body.message,
    transaction: body.transaction?.slice(0, 24) + "…",
  };
  assert.equal(post.status, 200, body.message);
  const bytes = Buffer.from(body.transaction, "base64");
  const tx = VersionedTransaction.deserialize(bytes);
  assert.equal(tx.version, 0);
  assert.equal(tx.message.staticAccountKeys[0].toBase58(), account);
  assert(tx.signatures.every((s) => s.every((b) => b === 0)));
  proof.transaction = {
    bytes: bytes.length,
    version: tx.version,
    requiredSignatures: tx.message.header.numRequiredSignatures,
    instructions: tx.message.compiledInstructions.length,
  };
  const sim = await rpc("simulateTransaction", [
    body.transaction,
    {
      encoding: "base64",
      sigVerify: false,
      replaceRecentBlockhash: true,
      commitment: "processed",
    },
  ]);
  proof.simulation = {
    slot: sim.context.slot,
    err: sim.value.err,
    units: sim.value.unitsConsumed,
    logCount: sim.value.logs?.length,
    tail: sim.value.logs?.slice(-6),
  };
  if (sim.value.err) process.exitCode = 1;
} catch (e) {
  proof.failure = e.message;
  process.exitCode = 1;
}
await fs.mkdir(".agentes", { recursive: true });
await fs.writeFile(
  ".agentes/action-verification.json",
  JSON.stringify(proof, null, 2) + "\n",
);
console.log(
  JSON.stringify(
    {
      status: proof.post?.status,
      transaction: proof.transaction,
      simulation: proof.simulation,
      failure: proof.failure,
    },
    null,
    2,
  ),
);
