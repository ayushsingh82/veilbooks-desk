# Veilbooks Desk

> Invoices and payroll where only the right person sees the amount.

Veilbooks Desk is a web app for sending invoices and running payroll with every amount sealed to the recipient's post-quantum encryption key (ML-KEM-1024 with X25519). Employees see their own pay and suppliers see their own invoices. An auditor can be given either the run total or every line.

## Features

- **Single invoices** sealed to the payee, the payer and optionally an auditor. Anyone else, including someone who copies the envelope, cannot open it.
- **Payroll runs from CSV**: one sealed envelope per person and one commitment for the whole run.
- **Two audit modes**: total-only (the auditor sees the run total and count) or full (the auditor can re-add every line and verify the total and commitment).
- **Checks tab**: runs attacks and controls live in the browser, with fresh keys and nothing mocked.
- **Client-side cryptography**: keys are created in the browser and never leave it.

## Quick start

Requires Node.js 20 or newer.

```sh
npm install
npm run dev     # local app
npm test        # sealing, payroll, audit and check tests
npm run build   # production build
```

## How it works

- An invoice is canonicalised, hashed (SHA-256) into a public **commitment**, and sealed with QoreSeal to each allowed recipient. The invoice id is bound as authenticated data, so an envelope cannot be replayed under another id.
- Opening an envelope verifies the commitment, so a tampered or swapped envelope is refused.
- A payroll run commits to the sorted list of line commitments. A separate summary (total, count, run commitment) is sealed to the auditor only.

## Repository layout

| Path | Contents |
| --- | --- |
| `src/lib/invoice.ts` | Sealing, opening, commitments |
| `src/lib/payroll.ts` | CSV parsing, runs, auditor summary and full audit |
| `src/lib/checks.ts` | Attack and control checks used by the Checks tab |
| `src/Payroll.tsx`, `src/Checks.tsx`, `src/App.tsx` | User interface |

## Status and limits

- The sealing, payroll and audit logic is built and tested. Settling payments on-chain is not yet connected. A payroll run can be downloaded as a Rail manifest.
- Encryption key registration has run on the testnet: `scripts/register-kem.ts` registered an ML-KEM-1024 key (tx `F4E2E9574C10DD6CE3D32F71DD25D8C780A945DABACA92996B17450D3663931F`) and read it back with Desk's own lookup code.
- The demo uses guest keys generated in the browser. Production use needs keys registered on chain.
- In total-only mode the auditor must trust the operator's total; use full mode to verify it.
- The envelope size and recipient metadata are visible to observers.

## The Veilbooks suite

| Repository | Role |
| --- | --- |
| [veilbooks-rail](https://github.com/ayushsingh82/veilbooks-rail) | Settlement rollup for private business payments |
| [veilbooks-desk](https://github.com/ayushsingh82/veilbooks-desk) | Sealed invoices and payroll for people and auditors |
| [veilbooks-steward](https://github.com/ayushsingh82/veilbooks-steward) | Agent that pays invoices within limits the owner signed |
| [veilbooks-core](https://github.com/ayushsingh82/veilbooks-core) | Shared library: sealing, commitments, key registration |
| `THREAT_MODEL.md` | Attackers, what stops them, and what is not covered |

Veilbooks keeps business payment amounts private, with signatures and encryption designed to remain secure against quantum attacks. It runs on the QoreChain testnet (`qorechain-diana`).

## Licence and AI use

Apache-2.0. See [AI_USAGE.md](AI_USAGE.md) for how AI tools were used.
