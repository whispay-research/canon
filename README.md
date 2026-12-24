# canon

Check a Whispay payment proof against Robinhood Chain (id 4663). You need no account and no Whispay server.

The receiver of a private payment can make a proof for one reader. This tool checks two things:

1. The ML-DSA-65 signature agrees with the address, the note and the reader in the proof.
2. The chain contains the payment, and the payment moved the full amount.

> No external team has audited this code.

## Command

```sh
npx -y https://github.com/whispay-research/canon/releases/download/v0.6.0/whispay-canon-0.6.0.tgz proof.json
```

```
Valid. The chain shows this payment.

Amount     0.01 ETH
Memo       "Lunch"
Made for   "Auditor"
```

- Add more files to check many proofs. The total counts each payment one time.
- `-` reads the proof from standard input.
- `--rpc <url>` uses your own node. The default is a public node.
- `--reader <name>` fails when the proof is for a different reader. Use your own name, so that a person cannot give you a proof that was made for another reader.
- `--min-confirmations <n>` fails when fewer blocks include or follow the payment.
- `--offline` checks the signature only. It does not show that the payment is on the chain.
- `--csv` prints the valid payments as CSV for a spreadsheet.
- `--json` prints JSON.
- The exit code is 0 when all proofs are valid. It is 1 for all other results.

## Library

```sh
npm install https://github.com/whispay-research/canon/releases/download/v0.6.0/whispay-canon-0.6.0.tgz
```

```ts
import { checkAll, checkProof } from "whispay-canon";

const payment = await checkProof(proofText, { reader: "Auditor" }); // throws when the proof is not valid
payment.amount; // the amount on the chain

await checkAll([a, b]); // { valid, repeated, failed, totals }
```

## Limits

- The proof shows that the receiver got the payment. It does not show who the sender is.
- "Made for" is the name that the receiver wrote. The tool does not know who gave you the file.
- The receiver writes the time of the signature. The chain does not confirm it. "Paid at" is the time of the block.
- The node that you use can see which transaction you check.

## Test

```sh
pnpm install
pnpm check && pnpm test
```

The tests use a small local node with fixed answers. They need no network.

Apache-2.0
