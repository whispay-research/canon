import { createPublicClient, http, type Hex, type PublicClient } from "viem";
import { CHAIN_ID, matchProof, paidAmount, verify, type Asset } from "whispay-nocturne";

/** A public archive node. A pruned node does not have old transactions. */
export const RPC = "https://robinhood.drpc.org";
export type Result = { asset: Asset; amount: string; memo: string; reader: string; receiver: string; paidTo: Hex; tx: Hex; signedAt: string; block: number; paidAt: string; confirmations: number };

const time = (seconds: number) => new Date(seconds * 1000).toISOString();

export async function connect(url = RPC): Promise<PublicClient> {
  const client = createPublicClient({ transport: http(url) });
  const id = await client.getChainId();
  if (id !== CHAIN_ID) throw new Error(`This node is on chain ${id}. Use a node of Robinhood Chain (${CHAIN_ID}).`);
  return client;
}

export type Options = { rpc?: string; /** The name that the proof must have. */ reader?: string; /** Blocks that must include or follow the payment. */ minConfirmations?: number };

/** Checks the signature first, then the payment on the chain. Throws when one of them is wrong. */
export async function checkProof(text: string, o: Options = {}): Promise<Result> {
  const proof = verify(text);
  if (o.reader !== undefined && proof.reader !== o.reader) throw new Error(`This proof is for ${JSON.stringify(proof.reader)}, not for ${JSON.stringify(o.reader)}.`);
  const client = await connect(o.rpc);
  const [tx, receipt] = await Promise.all([client.getTransaction({ hash: proof.tx }), client.getTransactionReceipt({ hash: proof.tx })]);
  const paid = matchProof(proof, tx, receipt), [block, head] = await Promise.all([client.getBlock({ blockNumber: receipt.blockNumber }), client.getBlockNumber({ cacheTime: 0 })]);
  const confirmations = Number(head - receipt.blockNumber) + 1;
  if (confirmations < (o.minConfirmations ?? 1)) throw new Error(`The payment has ${confirmations} confirmations. The check needs ${o.minConfirmations}.`);
  // The amount comes from the chain. The note holds only what the sender wrote.
  return { asset: proof.note.asset, amount: paidAmount(paid, proof.note.asset), memo: proof.note.memo, reader: proof.reader, receiver: proof.address, paidTo: paid.stealth, tx: proof.tx, signedAt: time(proof.at), block: Number(receipt.blockNumber), paidAt: time(Number(block.timestamp)), confirmations };
}
