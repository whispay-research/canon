#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { checkProof, RPC } from "./index.ts";

const HELP = `Check a Whispay payment proof against Robinhood Chain.

  whispay-canon <proof.json>     read the proof from a file
  whispay-canon - < proof.json   read the proof from standard input

  --rpc <url>              use your own node (default: ${RPC})
  --reader <name>          fail when the proof is for a different reader
  --min-confirmations <n>  fail when fewer blocks include or follow the payment
  --json                   print JSON

Exit code: 0 = the proof is valid, 1 = the proof is not valid or the check failed.`;
try {
  const { values: o, positionals: [file] } = parseArgs({ allowPositionals: true, options: { rpc: { type: "string" }, reader: { type: "string" }, "min-confirmations": { type: "string" }, json: { type: "boolean" }, help: { type: "boolean", short: "h" } } });
  if (o.help || !file) { console.log(HELP); process.exit(o.help ? 0 : 1); }
  const min = o["min-confirmations"];
  if (min !== undefined && !/^[1-9]\d{0,8}$/.test(min)) throw new Error("--min-confirmations must be a whole number above zero.");
  const r = await checkProof(readFileSync(file === "-" ? 0 : file, "utf8"), { rpc: o.rpc, reader: o.reader, minConfirmations: min ? Number(min) : undefined });
  if (o.json) console.log(JSON.stringify(r, null, 2));
  // JSON.stringify keeps control characters of a hostile memo out of the terminal.
  else console.log(`Valid. The chain shows this payment.\n\nAmount     ${r.amount} ${r.asset}\nMemo       ${JSON.stringify(r.memo)}\nMade for   ${JSON.stringify(r.reader)}\nPaid to    ${r.paidTo}\nTx         ${r.tx}\nPaid at    ${r.paidAt} (block ${r.block}, ${r.confirmations} confirmations)\nSigned at  ${r.signedAt} (the signer wrote this time)\nReceiver   ${r.receiver.slice(0, 24)}…`);
} catch (e) { console.error(`Not valid or not checked. ${(e as Error).message}`); process.exitCode = 1; }
