#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { checkAll, checkSignature, RPC, toCsv, type Result } from "./index.ts";

const HELP = `Check Whispay payment proofs against Robinhood Chain.

  whispay-canon <proof.json>...   read each proof from a file
  whispay-canon - < proof.json    read one proof from standard input

  --rpc <url>              use your own node (default: ${RPC})
  --reader <name>          fail when a proof is for a different reader
  --min-confirmations <n>  fail when fewer blocks include or follow the payment
  --offline                check the signature only, with no network
  --csv                    print the valid payments as CSV
  --json                   print JSON

Exit code: 0 = all proofs are valid, 1 = a proof is not valid or the check failed.`;
// JSON.stringify keeps control characters of a hostile memo out of the terminal.
const show = (r: Result) => `Valid. The chain shows this payment.

Amount     ${r.amount} ${r.asset}
Memo       ${JSON.stringify(r.memo)}
Made for   ${JSON.stringify(r.reader)}
Paid to    ${r.paidTo}
Tx         ${r.tx}
Paid at    ${r.paidAt} (block ${r.block}, ${r.confirmations} confirmations)
Signed at  ${r.signedAt} (the signer wrote this time)
Receiver   ${r.receiver.slice(0, 24)}…
`;
try {
  const { values: o, positionals: files } = parseArgs({ allowPositionals: true, options: { rpc: { type: "string" }, reader: { type: "string" }, "min-confirmations": { type: "string" }, offline: { type: "boolean" }, csv: { type: "boolean" }, json: { type: "boolean" }, help: { type: "boolean", short: "h" } } });
  if (o.help || !files.length) { console.log(HELP); process.exit(o.help ? 0 : 1); }
  const min = o["min-confirmations"];
  if (min !== undefined && !/^[1-9]\d{0,8}$/.test(min)) throw new Error("--min-confirmations must be a whole number above zero.");
  if (o.csv && (o.json || o.offline)) throw new Error("Use --csv with no --json and no --offline.");
  if (o.offline) {
    if (min || o.rpc) throw new Error("--offline does not use a node. Remove --rpc and --min-confirmations.");
    const list = files.map((file) => { const p = checkSignature(readFileSync(file === "-" ? 0 : file, "utf8"), o.reader); return { file, claimed: `${p.note.amount} ${p.note.asset}`, memo: p.note.memo, reader: p.reader, tx: p.tx }; });
    console.log(o.json ? JSON.stringify({ chainChecked: false, signatures: list }, null, 2) : `${list.map((x) => `${x.file}: the signature is valid. It claims ${x.claimed} in ${x.tx}.`).join("\n")}\nThe tool did not check the chain. A signature alone does not show a payment.`);
    process.exit(0);
  }
  const r = await checkAll(files.map((f) => readFileSync(f === "-" ? 0 : f, "utf8")), { rpc: o.rpc, reader: o.reader, minConfirmations: min ? Number(min) : undefined });
  const failed = r.failed.map((f) => ({ file: files[f.index], error: f.error })), repeated = r.repeated.map((i) => files[i]);
  if (o.json) console.log(JSON.stringify({ ...r, failed, repeated }, null, 2));
  else if (o.csv) { process.stdout.write(toCsv(r.valid)); for (const f of failed) console.error(`${f.file}: not valid or not checked. ${f.error}`); }
  else {
    for (const x of r.valid) console.log(show(x));
    for (const f of repeated) console.log(`${f}: this payment is already in the list. The total counts it one time.\n`);
    if (files.length > 1) console.log(`Total      ${Object.entries(r.totals).map(([a, n]) => `${n} ${a}`).join(", ") || "0"} in ${r.valid.length} payment${r.valid.length === 1 ? "" : "s"}`);
    for (const f of failed) console.error(`${f.file}: not valid or not checked. ${f.error}`);
  }
  if (failed.length) process.exitCode = 1;
} catch (e) { console.error((e as Error).message); process.exitCode = 1; }
