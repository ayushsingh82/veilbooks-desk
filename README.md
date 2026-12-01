<h1 align="center">Veilbooks Desk</h1>

<p align="center">
  <b>Invoices and payroll where only the right person sees the amount.</b><br>
  Every amount is sealed to the recipient's post-quantum encryption key, in the browser.
</p>

<p align="center">
  <img alt="Tests" src="https://img.shields.io/badge/tests-33%20passing-3fb950?labelColor=161b22">
  <img alt="Network" src="https://img.shields.io/badge/QoreChain-testnet%20(qorechain--diana)-58a6ff?labelColor=161b22">
  <img alt="Encryption" src="https://img.shields.io/badge/ML--KEM--1024%20%2B%20X25519-58a6ff?labelColor=161b22">
  <img alt="Stack" src="https://img.shields.io/badge/Vite%20%2B%20React%20%2B%20TypeScript-58a6ff?labelColor=161b22">
  <img alt="Licence" src="https://img.shields.io/badge/licence-Apache--2.0-8b949e?labelColor=161b22">
</p>

<p align="center">
  <b>Live app:</b> <a href="https://veilbooks-desk.vercel.app">veilbooks-desk.vercel.app</a> &nbsp;·&nbsp; <a href="https://veilbooks-desk.vercel.app/app">dashboard</a>
</p>


<p align="center">
  <a href="THREAT_MODEL.md">Threat model</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#the-checks-tab">Checks tab</a> ·
  <a href="AI_USAGE.md">AI use</a>
</p>

<p align="center">
  <img src="docs/landing.png" alt="Veilbooks Desk landing page: encrypted invoices and payroll" width="880">
</p>

<p align="center">
  <img src="docs/app.png" alt="Veilbooks Desk dashboard: payroll overview, sealed envelopes and who can read what" width="880">
</p>

---

## Contents

- [Overview](#overview)
- [The problem](#the-problem)
- [How it works](#how-it-works)
- [Architecture](#architecture)
- [Features](#features)
- [Quick start](#quick-start)
- [The Checks tab](#the-checks-tab)
- [Using it with the chain](#using-it-with-the-chain)
- [Security](#security)
- [Project structure](#project-structure)
- [Limitations](#limitations)
- [Testnet transactions](#testnet-transactions)
- [How the Veilbooks projects connect](#how-the-veilbooks-projects-connect)

## Overview

Veilbooks Desk is a web app for sending invoices and running payroll where every amount is sealed to the recipient's post-quantum encryption key (**ML-KEM-1024 with X25519**). Employees see their own pay and suppliers see their own invoices. An auditor can be given either the run total or every line.

It is built for the QoreChain "Build Before Q-Day" developer fest, in the **Encrypted Apps** track.

## The problem

Payroll and supplier invoices are sensitive, but the tools that handle them either keep everything in one company database or put amounts on a public ledger. Encrypted records posted today can also be stored and decrypted later by a quantum computer.

Desk makes the amount readable only by the people it concerns, using encryption designed to hold up against quantum attacks, and lets an auditor verify the total without seeing more than they are meant to.

## How it works

```mermaid
flowchart LR
    A["Invoice<br/>id, payer, payee,<br/>amount, memo"] --> B["Commit<br/>SHA-256 of the<br/>canonical invoice"]
    A --> C["Seal<br/>ML-KEM-1024 + X25519<br/>to each recipient"]
    B --> D["Public<br/>commitment only"]
    C --> E["Envelope<br/>opaque bytes"]
    E --> F["Open<br/>recipient decrypts<br/>and the commitment is checked"]
```

- An invoice is canonicalised, hashed into a public **commitment**, and sealed with QoreSeal to each allowed recipient. The invoice id is bound as authenticated data, so an envelope cannot be replayed under another id.
- Opening an envelope re-checks the commitment, so a tampered or swapped envelope is refused.
- A payroll run commits to the sorted list of line commitments, so the order of lines does not matter. A separate summary (total, count, run commitment) is sealed to the auditor only.

## Architecture

```mermaid
flowchart TB
    subgraph Browser["Your browser (nothing is sent to a server)"]
        UI["React app<br/>Payroll, Single invoice, Checks"]
        LIB["Sealing library<br/>invoice, payroll, checks"]
        KEYS["Encryption keys<br/>created and kept in the tab"]
        UI --> LIB --> KEYS
    end
    subgraph Chain["QoreChain testnet (read through /chain)"]
        REG["KEM key registry<br/>who can receive sealed data"]
        BAL["Balances"]
    end
    WALLET["QoreX wallet<br/>signs key registration"] --> REG
    UI -->|"look up recipient key"| REG
    UI -->|"balance"| BAL
    UI -->|"download"| RAIL["Rail manifest JSON<br/>settle on Veilbooks Rail"]
```

## Features

- **Single invoices** sealed to the payee, the payer and optionally an auditor. Anyone else, including someone who copies the envelope, cannot open it.
- **Payroll runs from CSV**: one sealed envelope per person and one commitment for the whole run.
- **Two audit modes**: total-only (the auditor sees the run total and count) or full (the auditor can re-add every line and verify the total and commitment).
- **Checks tab**: runs attacks and controls live in the browser, with fresh keys and nothing mocked.
- **QoreX wallet connect**: shows the balance, registers the account's encryption key on chain, and looks up recipients' keys.
- **Rail manifest export**: downloads a payroll run as a manifest with invoice id, payee and amount only (no names), ready for Veilbooks Rail to seal and settle.
- **Client-side cryptography**: keys are created in the browser and never leave it.

## Quick start

Requires Node.js 20 or newer.

```sh
npm install
npm run dev     # local app
npm test        # sealing, payroll, audit, check and wallet tests
npm run build   # production build
```

The testnet sends no CORS headers, so the app reads the chain through `/chain/*` on its own origin: a proxy in `vite.config.ts` in development and a rewrite in `vercel.json` in production.

## The Checks tab

Open the **Checks** tab to see the attacks run live, with fresh keys each time.

| Group | Check | Expected |
| --- | --- | --- |
| Attack | A stranger opens a sealed invoice | Refused |
| Attack | A recipient opens it under another invoice id | Refused |
| Attack | One flipped bit in the envelope | Refused |
| Attack | A swapped commitment | Refused |
| Attack | Envelope with the first bytes cut off | Refused |
| Attack | A colleague opens someone else's pay line | Refused |
| Attack | The auditor, in total-only mode, opens a pay line | Refused |
| Attack | A CSV line with a negative amount, or a bad address | Refused |
| Attack | A summary that does not match the run commitment | Refused |
| Control | The payee and the auditor open the same invoice | Works |
| Control | Each person opens their own pay line | Works |
| Control | The auditor reads the run total | Works |
| Control | A full audit of an honest run finds no issues | Works |

## Using it with the chain

| Task | How |
| --- | --- |
| Register an encryption key | Connect the QoreX wallet in the app, or run `npx tsx scripts/register-kem.ts` with a testnet operator env file |
| Look up a recipient | The app reads the key an address has registered |
| Settle a payroll run | Download the Rail manifest and run `npm run seal-manifest -- run.json` in [veilbooks-rail](https://github.com/ayushsingh82/veilbooks-rail) |

The key registration script has run on the testnet: it registered an ML-KEM-1024 key (tx `F4E2E9574C10DD6CE3D32F71DD25D8C780A945DABACA92996B17450D3663931F`) and read it back with the app's own lookup code. Its seed is kept in `.kem.json`, which is git-ignored.

## Security

[THREAT_MODEL.md](THREAT_MODEL.md) lists each attacker, what stops them, and whether the claim is covered by a test.

| Attack | Result |
| --- | --- |
| Observer reads an amount from posted data | Only a commitment and an opaque envelope are visible |
| Stranger or colleague opens an envelope | Refused |
| Tampered envelope, swapped commitment, wrong id | Refused |
| Operator lies about the total in total-only mode | Not caught in that mode; full mode catches it |
| Names leak into the Rail export | No: the export carries id, payee and amount only |

## Project structure

```
veilbooks-desk/
├── src/
│   ├── App.tsx, Payroll.tsx, Checks.tsx, WalletBar.tsx     user interface
│   ├── lib/
│   │   ├── invoice.ts       sealing, opening, commitments
│   │   ├── payroll.ts       CSV parsing, runs, auditor summary, full audit, Rail manifest
│   │   ├── checks.ts        attack and control checks
│   │   └── chain.ts         read-only chain lookups
│   └── wallet/qorex.ts      QoreX wallet connect and key registration
├── scripts/register-kem.ts  testnet key registration
├── THREAT_MODEL.md
└── AI_USAGE.md
```

## Limitations

- **Guest keys:** the demo creates keys in the browser tab. Closing the tab loses them. Real use needs keys registered on chain.
- **Total-only mode:** the auditor must trust the operator's total. Use full mode to verify it.
- **Metadata:** envelope size and recipient lists are visible to observers.
- **No money moves in Desk.** It exports a manifest for Veilbooks Rail. Settling on chain is not yet connected inside the app.
- **Browser trust:** a malicious copy of the site could steal keys, so use a build you trust.
- All keys and funds are for the testnet.

## Testnet transactions

Everything below ran on the QoreChain testnet (`qorechain-diana`) from one account, `qor1wzazq8gtxnuhq9mj5x6h5phenvvmxe8c0jwdyc`, which all three Veilbooks projects share. Each hash opens the transaction on the testnet node:

| Step | Result | Transaction |
| --- | --- | --- |
| Register the account's ML-DSA-87 key with proof of possession | done, shared by all three projects | [`C42A7D47B91D1B9EB58809A4B7358C29E5F43EA20FE56E630F46496BBD31C49A`](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/C42A7D47B91D1B9EB58809A4B7358C29E5F43EA20FE56E630F46496BBD31C49A) |
| Register the ML-KEM-1024 encryption key | done, read back by the app | [`F4E2E9574C10DD6CE3D32F71DD25D8C780A945DABACA92996B17450D3663931F`](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/F4E2E9574C10DD6CE3D32F71DD25D8C780A945DABACA92996B17450D3663931F) |

To list every transaction of the account, run `curl "https://api-testnet.qore.host/cosmos/tx/v1beta1/txs?query=message.sender%3D%27qor1wzazq8gtxnuhq9mj5x6h5phenvvmxe8c0jwdyc%27"`. The node reports 21. A payment the chain refuses still lands as a successful transaction. The refusal is an `abstractaccount_execution_failed` event on it.

## How the Veilbooks projects connect

Veilbooks is four repositories that share one chain, one set of keys and one manifest format.

```mermaid
flowchart LR
    subgraph Apps
      DESK["<b>Desk</b><br/>sealed invoices, payroll<br/>Encrypted Apps"]
      STEW["<b>Steward</b><br/>payment agent with signed limits<br/>PQ AI Agents"]
      RAIL["<b>Rail</b><br/>private settlement rollup<br/>Protocol Builders"]
    end
    CORE["<b>Core</b><br/>sealing, commitments,<br/>manifest format, key registration"]
    CHAIN[("QoreChain testnet<br/>qorechain-diana")]

    DESK -- "payroll manifest (JSON file)" --> RAIL
    CORE -. "reference for the shared formats" .-> DESK
    CORE -. "reference for the shared formats" .-> RAIL
    DESK -- "registers ML-KEM key" --> CHAIN
    STEW -- "pays within a spending rule" --> CHAIN
    RAIL -- "batches, withdrawals" --> CHAIN
```

| From | To | What passes between them |
| --- | --- | --- |
| Desk | Rail | A payroll **manifest**: run id plus one line per payment (invoice id, payee, amount in uqor). Desk's `toRailManifest` writes it, Rail's `parseManifest` reads it, and names and memos never leave Desk. |
| Core | Desk, Rail | The reference for the invoice, commitment and manifest formats. A test in Core parses the exact file Desk exports, and Rail's parser accepts the same file. |
| Desk | Chain | An ML-KEM-1024 encryption key registered for the account, so others can seal invoices to it. |
| Steward | Chain | Payments from a linked agent key, limited by a spending rule the owner set on the chain. |
| Rail | Chain | A rollup with a bonded submitter, batches with a challenge window, and withdrawals by Merkle proof. |

**What is shared and what is not.** Desk and Rail each carry their own copy of the manifest and sealing code, so each builds and deploys on its own. Core is the reference those copies are checked against, and it is not yet an installed dependency of any of them. Steward does not read Desk or Rail files. It meets them on the chain, and shares their design and key scheme.

More detail: [ARCHITECTURE.md in veilbooks-core](https://github.com/ayushsingh82/veilbooks-core/blob/main/ARCHITECTURE.md).

| Repository | Role |
| --- | --- |
| [veilbooks-rail](https://github.com/ayushsingh82/veilbooks-rail) | Settlement rollup for private business payments |
| [veilbooks-desk](https://github.com/ayushsingh82/veilbooks-desk) | Sealed invoices and payroll for people and auditors |
| [veilbooks-steward](https://github.com/ayushsingh82/veilbooks-steward) | Agent that pays invoices within limits the owner signed |
| [veilbooks-core](https://github.com/ayushsingh82/veilbooks-core) | Shared library: sealing, commitments, manifest, key registration |

## Licence and AI use

Apache-2.0. See [AI_USAGE.md](AI_USAGE.md) for how AI tools were used.
