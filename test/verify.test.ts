import assert from "node:assert/strict";
import { spawnSync, spawn } from "node:child_process";
import { test } from "node:test";
import { newSeed, keys, prove, unseal } from "whispay-nocturne";
import { checkAll, checkProof, checkSignature, toCsv, type Result } from "../src/index.ts";
import { node } from "./node.ts";
import { me, payment, TX } from "./payment.ts";

const proofOf = (p: ReturnType<typeof payment>["p"], k = me) => JSON.stringify(prove(k, unseal(k, p)!, TX, "Auditor", 1_790_000_000));

test("a real proof is valid and shows the amount from the chain", async () => {
  const x = payment(), n = await node(x.answers);
  try { const r = await checkProof(proofOf(x.p), { rpc: n.url }); assert.equal(r.amount, "0.01"); assert.equal(r.memo, "Lunch"); assert.equal(r.reader, "Auditor"); assert.equal(r.paidTo, x.p.stealth); } finally { n.close(); }
});
test("a changed proof fails before the node gets a request", async () => {
  const x = payment(), n = await node(x.answers), good = JSON.parse(proofOf(x.p));
  try {
    for (const bad of [{ ...good, reader: "Eve" }, { ...good, note: { ...good.note, amount: "9" } }, { ...good, at: 1 }, { ...good, tx: `0x${"cd".repeat(32)}` }]) await assert.rejects(checkProof(JSON.stringify(bad), { rpc: n.url }), /signature/);
    await assert.rejects(checkProof("{}", { rpc: n.url }), /not a Whispay payment proof/);
    assert.deepEqual(n.calls, []);
  } finally { n.close(); }
});
test("a signed proof fails when the chain does not agree", async () => {
  const other = keys(newSeed()), mine = payment(), low = payment(me.address, "0.01", "0.001"), theirs = payment(other.address);
  const run = async (answers: Record<string, unknown>, proof: string, why: RegExp) => { const n = await node(answers); try { await assert.rejects(checkProof(proof, { rpc: n.url }), why); } finally { n.close(); } };
  await run(theirs.answers, proofOf(mine.p), /does not contain the payment/);
  await run(low.answers, proofOf(low.p), /less than the amount/);
  await run({ ...mine.answers, eth_chainId: "0x1" }, proofOf(mine.p), /chain 1/);
  await run({ ...mine.answers, eth_getTransactionReceipt: { ...mine.answers.eth_getTransactionReceipt, status: "0x0" } }, proofOf(mine.p), /does not contain the payment/);
});
test("the command returns 0 only for a valid proof", async () => {
  const x = payment(), n = await node(x.answers), cli = ["src/cli.ts", "-", "--json", "--rpc", n.url];
  const run = (input: string) => new Promise<[number | null, string]>((f) => { const c = spawn(process.execPath, cli); let o = ""; c.stdout.on("data", (d) => (o += d)); c.on("close", (code) => f([code, o])); c.stdin.end(input); });
  try { const [code, out] = await run(proofOf(x.p)); assert.equal(code, 0); assert.equal(JSON.parse(out).valid[0].amount, "0.01"); assert.equal((await run("{}"))[0], 1); } finally { n.close(); }
  assert.equal(spawnSync(process.execPath, ["src/cli.ts"]).status, 1);
});
test("a proof for a different reader fails", async () => {
  const x = payment(), n = await node(x.answers);
  try { assert.equal((await checkProof(proofOf(x.p), { rpc: n.url, reader: "Auditor" })).reader, "Auditor"); await assert.rejects(checkProof(proofOf(x.p), { rpc: n.url, reader: "Bank" }), /for "Auditor", not for "Bank"/); } finally { n.close(); }
});
test("the time and the confirmations come from the chain", async () => {
  const x = payment(), n = await node(x.answers);
  try {
    const r = await checkProof(proofOf(x.p), { rpc: n.url, minConfirmations: 5 });
    assert.equal(r.confirmations, 5); assert.equal(r.block, 1); assert.equal(r.paidAt, new Date(1_790_000_000_000).toISOString());
    await assert.rejects(checkProof(proofOf(x.p), { rpc: n.url, minConfirmations: 6 }), /has 5 confirmations/);
  } finally { n.close(); }
});
test("two proofs of one payment count one time, and one bad proof does not hide the others", async () => {
  const x = payment(), n = await node(x.answers), again = JSON.stringify(prove(me, unseal(me, x.p)!, TX, "Bank"));
  try {
    const r = await checkAll([proofOf(x.p), again, "{}"], { rpc: n.url });
    assert.equal(r.valid.length, 1); assert.deepEqual(r.repeated, [1]); assert.deepEqual(r.totals, { ETH: "0.01" }); assert.equal(r.failed[0].index, 2);
  } finally { n.close(); }
});
test("the offline check needs no node and does not claim a payment", () => {
  const x = payment(), good = proofOf(x.p), run = (input: string, ...more: string[]) => spawnSync(process.execPath, ["src/cli.ts", "-", "--offline", ...more], { input, encoding: "utf8" });
  assert.equal(checkSignature(good, "Auditor").note.amount, "0.01"); assert.throws(() => checkSignature(good, "Bank"));
  const r = run(good); assert.equal(r.status, 0); assert.match(r.stdout, /did not check the chain/);
  assert.equal(run(good.replace("Lunch", "Bribe")).status, 1); assert.equal(run(good, "--rpc", "http://127.0.0.1:1").status, 1);
});
test("a memo cannot run a formula or break a row in the CSV", () => {
  const r = { paidAt: "2026-09-21T14:13:20.000Z", amount: "0.01", asset: "ETH", paidTo: "0x1", tx: "0x2", reader: "A" } as unknown as Result;
  const row = (memo: string) => toCsv([{ ...r, memo }]).split("\r\n")[1];
  assert.ok(row('=HYPERLINK("x")').includes(`"'=HYPERLINK(""x"")"`)); assert.ok(row('a,"b"').includes('"a,""b"""')); assert.ok(row("Lunch").includes(",Lunch,"));
});
