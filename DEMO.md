# Demo run-sheet: Veilbooks Desk (about 3 minutes)

Live app: https://veilbooks-desk.vercel.app (dashboard at https://veilbooks-desk.vercel.app/app). Use it for the recording if you prefer the deployed build to a local one.

Have ready: `npm run dev` running, the QoreX wallet if you want to show key registration, and the README tx hash for the key registration.

| Time | Show | Say |
| --- | --- | --- |
| 0:00 | README title and problem | "Payroll and supplier invoices are sensitive. Desk makes each amount readable only by the people it concerns." |
| 0:20 | Payroll run tab, **Seal payroll run** | "Each person gets their own envelope, sealed with ML-KEM-1024 and X25519. The chain would see only a commitment." |
| 0:50 | Section 3, open as **Self**, then **Colleague** | "Ann opens her own line. A colleague tries to open it and is refused." |
| 1:15 | Open as **Auditor** in total-only mode | "In total-only mode the auditor sees the run total, not the lines." |
| 1:35 | Switch to full mode, **Re-add every line and check** | "In full mode the auditor re-adds every line and checks the total and commitment match." |
| 2:00 | Checks tab | "These attacks run live with fresh keys, nothing mocked: a stranger, a wrong id, a flipped bit, a swapped commitment. All refused. The controls all work." |
| 2:30 | Download Rail manifest, then README chain section | "The run exports as a manifest with ids, payees and amounts, no names, ready for Rail. The encryption key registration ran on the testnet and the app reads it back." |

Before recording: `npm test` and `npm run build` should both pass.
