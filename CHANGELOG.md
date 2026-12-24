# Changelog

## v0.6.0

Adds `--csv` and `toCsv`. A memo cannot run a formula in a spreadsheet. Updates whispay-nocturne to v0.6.0.

## v0.5.0

Adds `--offline` and `checkSignature`. They check the signature with no network and say that the chain was not checked.

## v0.4.0

Checks many files in one command and shows the total for each asset. Two proofs of one payment count one time. The JSON output is now one object with `valid`, `repeated`, `failed` and `totals`.

## v0.3.0

Shows the block, its time and the number of confirmations. Adds `--min-confirmations`.

## v0.2.0

Adds `--reader`. The check fails when the proof is for a different reader. `checkProof` now takes an options object as its second value.

## v0.1.0

First release. Library and command that check a payment proof against the chain.
