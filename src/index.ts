import { createPublicClient, formatUnits, http, parseUnits, type Hex, type PublicClient } from "viem";
import { CHAIN_ID, DECIMALS, matchProof, paidAmount, verify, type Asset } from "whispay-nocturne";

/** A public archive node. A pruned node does not have old transactions. */
export const RPC = "https://robinhood.drpc.org";
export type Result = { commitment: string; asset: Asset; amount: string; memo: string; reader: string; receiver: string; paidTo: Hex; tx: Hex; signedAt: string; block: number; paidAt: string; confirmations: number };

const time = (seconds: number) => new Date(seconds * 1000).toISOString();

export async function connect(url = RPC): Promise<PublicClient> {
  const client = createPublicClient({ transport: http(url) });
  const id = await client.getChainId();
  if (id !== CHAIN_ID) throw new Error(`This node is on chain ${id}. Use a node of Robinhood Chain (${CHAIN_ID}).`);
  return client;
}

export type Options = { rpc?: string; /** The name that the proof must have. */ reader?: string; /** Blocks that must include or follow the payment. */ minConfirmations?: number };

/** Checks the signature and the reader with no network. It does not show that the payment is on the chain. `verify` gives the parts. */
export function checkSignature(text: string, reader?: string) {
  const proof = verify(text);
  if (reader !== undefined && proof.reader !== reader) throw new Error(`This proof is for ${JSON.stringify(proof.reader)}, not for ${JSON.stringify(reader)}.`);
  return proof;
}
/** Checks the signature first, then the payment on the chain. Throws when one of them is wrong. */
export async function checkProof(text: string, o: Options = {}): Promise<Result> {
  const proof = checkSignature(text, o.reader), client = await connect(o.rpc);
  const [tx, receipt] = await Promise.all([client.getTransaction({ hash: proof.tx }), client.getTransactionReceipt({ hash: proof.tx })]);
  const paid = matchProof(proof, tx, receipt), [block, head] = await Promise.all([client.getBlock({ blockNumber: receipt.blockNumber }), client.getBlockNumber({ cacheTime: 0 })]);
  const confirmations = Number(head - receipt.blockNumber) + 1;
  if (confirmations < (o.minConfirmations ?? 1)) throw new Error(`The payment has ${confirmations} confirmations. The check needs ${o.minConfirmations}.`);
  // The amount comes from the chain. The note holds only what the sender wrote.
  return { commitment: proof.commitment, asset: proof.note.asset, amount: paidAmount(paid, proof.note.asset), memo: proof.note.memo, reader: proof.reader, receiver: proof.address, paidTo: paid.stealth, tx: proof.tx, signedAt: time(proof.at), block: Number(receipt.blockNumber), paidAt: time(Number(block.timestamp)), confirmations };
}

export type Checked = { valid: Result[]; repeated: number[]; failed: { index: number; error: string }[]; totals: Partial<Record<Asset, string>> };
/** Checks many proofs. Two proofs of one payment count one time in the totals. */
export async function checkAll(texts: string[], o: Options = {}): Promise<Checked> {
  const out: Checked = { valid: [], repeated: [], failed: [], totals: {} }, seen = new Set<string>(), sum = new Map<Asset, bigint>();
  // One at a time, because a public node limits the number of requests.
  for (const [index, text] of texts.entries()) try {
    const r = await checkProof(text, o);
    if (seen.has(r.commitment)) { out.repeated.push(index); continue; }
    seen.add(r.commitment); out.valid.push(r); sum.set(r.asset, (sum.get(r.asset) ?? 0n) + parseUnits(r.amount, DECIMALS[r.asset]));
  } catch (e) { out.failed.push({ index, error: (e as Error).message }); }
  for (const [asset, n] of sum) out.totals[asset] = formatUnits(n, DECIMALS[asset]);
  return out;
}

// A spreadsheet runs a cell that starts with one of these characters. The memo comes from another person.
const cell = (x: string | number) => { const s = String(x), safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
/** One row for each payment, for a spreadsheet or an accounting tool. */
export const toCsv = (list: Result[]) => [["paid_at", "amount", "asset", "memo", "paid_to", "tx", "reader"], ...list.map((r) => [r.paidAt, r.amount, r.asset, r.memo, r.paidTo, r.tx, r.reader])].map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
