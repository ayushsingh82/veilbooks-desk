import { generateSealKeys, open, seal, recipientOf, type SealKeyPair, type SealRecipient } from "@qorechain/qoreseal";
import { commitInvoice, commitRun, sealInvoice, CHAIN_ID, type Invoice, type SealedInvoice } from "./invoice";

export interface PayLine {
  name: string;
  payee: string; // qor1...
  amountUqor: string;
}

/** Parse "name,qor1address,amount" lines. Throws with a line number on bad input. */
export function parseCsv(text: string): PayLine[] {
  const out: PayLine[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;
    const parts = line.split(",").map((s) => s.trim());
    if (parts.length !== 3) throw new Error(`line ${i + 1}: expected name,address,amount`);
    const [name, payee, amountUqor] = parts as [string, string, string];
    if (!/^qor1[0-9a-z]{20,}$/.test(payee)) throw new Error(`line ${i + 1}: bad address`);
    if (!/^[1-9]\d*$/.test(amountUqor)) throw new Error(`line ${i + 1}: amount must be a positive whole number of uqor`);
    out.push({ name, payee, amountUqor });
  });
  if (out.length === 0) throw new Error("no payment lines");
  return out;
}

export type AuditMode = "summary" | "full";

export interface PayrollRun {
  runId: string;
  /** One envelope per person, sealed to that person (and to the auditor in full mode). */
  lines: { line: PayLine; invoice: Invoice; sealed: SealedInvoice }[];
  runCommitment: string;
  /** Total and count, sealed to the auditor only. */
  summary: Uint8Array;
}

interface Summary {
  runId: string;
  count: number;
  totalUqor: string;
  runCommitment: string;
}

const summaryPurpose = "veilbooks-run-summary";

export function buildRun(
  runId: string,
  payer: string,
  lines: PayLine[],
  recipientKeyFor: (payee: string) => SealRecipient,
  auditor: SealRecipient,
  mode: AuditMode,
  dueUnix: number,
): PayrollRun {
  const built = lines.map((line, i) => {
    const invoice: Invoice = { id: `${runId}-${i + 1}`, payer, payee: line.payee, amountUqor: line.amountUqor, memo: line.name, dueUnix };
    const recipients = mode === "full" ? [recipientKeyFor(line.payee), auditor] : [recipientKeyFor(line.payee)];
    return { line, invoice, sealed: sealInvoice(invoice, recipients) };
  });
  const runCommitment = commitRun(built.map((b) => b.sealed.commitment));
  const total = lines.reduce((t, l) => t + BigInt(l.amountUqor), 0n);
  const s: Summary = { runId, count: lines.length, totalUqor: total.toString(), runCommitment };
  const summary = seal({ chainId: CHAIN_ID, purpose: summaryPurpose, recipients: [auditor], plaintext: new TextEncoder().encode(JSON.stringify(s)) });
  return { runId, lines: built, runCommitment, summary };
}

/** What the auditor learns from the summary alone. */
export function openSummary(run: PayrollRun, auditorKeys: SealKeyPair): Summary {
  const bytes = open({ chainId: CHAIN_ID, purpose: summaryPurpose, envelope: run.summary, keys: auditorKeys });
  const s = JSON.parse(new TextDecoder().decode(bytes)) as Summary;
  if (s.runCommitment !== run.runCommitment) throw new Error("summary does not match the run commitment");
  return s;
}

/**
 * Full audit: with line access the auditor recomputes the total and the run commitment.
 * Returns the mismatches (empty when the summary is honest).
 */
export function auditFull(run: PayrollRun, auditorKeys: SealKeyPair, openLine: (s: SealedInvoice, k: SealKeyPair, id: string) => Invoice): string[] {
  const issues: string[] = [];
  const sum = openSummary(run, auditorKeys);
  let total = 0n;
  const commits: string[] = [];
  for (const l of run.lines) {
    const inv = openLine(l.sealed, auditorKeys, l.invoice.id);
    total += BigInt(inv.amountUqor);
    commits.push(commitInvoice(inv));
  }
  if (total.toString() !== sum.totalUqor) issues.push(`total mismatch: summary ${sum.totalUqor}, lines ${total}`);
  if (run.lines.length !== sum.count) issues.push("count mismatch");
  if (commitRun(commits) !== run.runCommitment) issues.push("run commitment mismatch");
  return issues;
}

export { generateSealKeys, recipientOf };

/** The payment run in the shape Veilbooks Rail seals and posts: id, payee and amount per line, nothing else. */
export function toRailManifest(run: PayrollRun): { runId: string; lines: { invoiceId: string; payee: string; amountUqor: string }[] } {
  return { runId: run.runId, lines: run.lines.map((l) => ({ invoiceId: l.invoice.id, payee: l.line.payee, amountUqor: l.line.amountUqor })) };
}
