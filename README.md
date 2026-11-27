# Veilbooks Desk

> Invoices and payroll where only the right person sees the amount.

Part of Veilbooks: business payments with the amounts veiled, safe from quantum attacks.

Sealed invoices and payroll, encrypted to each recipient's post-quantum key.

Entry in the QoreChain "Build Before Q-Day" developer fest, category: Encrypted Apps. Apache-2.0.

_Work in progress._

## Status
Work in progress for the QoreChain "Build Before Q-Day" developer fest (deadline 2 December 2026). Network: QoreChain testnet `qorechain-diana`.

## The Veilbooks suite
| Repo | Role | Category |
|---|---|---|
| [veilbooks-rail](https://github.com/ayushsingh82/veilbooks-rail) | Settlement rollup | Protocol Builders |
| [veilbooks-desk](https://github.com/ayushsingh82/veilbooks-desk) | Sealed invoices and payroll app | Encrypted Apps |
| [veilbooks-steward](https://github.com/ayushsingh82/veilbooks-steward) | Agent that pays within signed limits | Post-Quantum AI Agents |
| [veilbooks-core](https://github.com/ayushsingh82/veilbooks-core) | Shared library | not entered |

## How it works
Invoices and payroll runs are sealed with ML-KEM-1024 + X25519 (QoreSeal) to each recipient and, optionally, an auditor. Sealing logic lives in veilbooks-core.

## Licence
Apache-2.0. AI use is documented in [AI_USAGE.md](AI_USAGE.md).
