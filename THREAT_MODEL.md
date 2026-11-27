# Threat model: Veilbooks Desk

Desk seals invoices and payroll runs so that only the people meant to read an amount can read it. Each claim is marked **tested** (a test in this repo covers it), **by design** (follows from the library, not separately tested) or **planned**.

## What it protects
1. The amount, payee and memo of each invoice from anyone who is not the payee, the payer or the named auditor.
2. The integrity of what each person opens: it is the invoice that was sealed, for that id.
3. The auditor's total: in full mode the auditor can check it against every line.

## Attackers and what stops them

| Attacker | Attempt | Result | Status |
|---|---|---|---|
| Observer of the chain or network | Read an amount from the posted data | Only a commitment and an opaque ML-KEM + X25519 envelope are visible; the amount does not appear in the envelope bytes | **tested** |
| Stranger | Open a sealed invoice with their own keys | Refused | **tested** |
| Colleague on the same payroll run | Open another person's line | Refused; each person sees only their own line | **tested** |
| Anyone | Open an envelope under a different invoice id | Refused | **tested** |
| Anyone | Flip bytes in an envelope | Refused | **tested** |
| Anyone | Swap in a different commitment | Refused | **tested** |
| Dishonest operator | Tell the auditor a wrong total in total-only mode | Not caught in that mode; use full mode, where the auditor re-adds every line and the lie is caught | full mode **tested**; the total-only limit is stated |
| Dishonest operator | Reorder lines to change the run commitment | The run commitment ignores order, so reordering changes nothing | **tested** |
| Careless operator | Bad CSV (negative amount, bad address, empty file) | Refused with the line number | **tested** |
| Leak through the Rail export | Names in the manifest handed to Rail | The export carries invoice id, payee and amount only | **tested** |
| Quantum-capable attacker (later) | Harvest envelopes now, break them later | ML-KEM-1024 is designed to resist this | Relies on the library, not tested here |

The "Checks" tab in the app runs these attack and control checks live in the browser.

## Not protected / known limits
- **Guest keys:** the demo creates keys in the browser tab. Close the tab and they are gone. Real use needs keys registered on chain.
- **Total-only mode:** the auditor must trust the operator's total.
- **Metadata:** envelope size and who the recipients are are visible to observers.
- **Nothing is sent to a server:** sealing happens in the browser. A malicious copy of the site could still steal keys, so use a build you trust.
- **Settlement:** Desk does not move money. It exports a manifest that Veilbooks Rail can seal and settle.
- **Testnet:** all keys and funds are test-only.

## How to check
`npm install && npm test`
