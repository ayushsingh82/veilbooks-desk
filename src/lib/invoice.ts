import { sha256 } from "@noble/hashes/sha2.js";
import { open, seal, recipientOf, type SealKeyPair, type SealRecipient } from "@qorechain/qoreseal";

export const CHAIN_ID = "qorechain-diana";
const PURPOSE = "veilbooks-invoice";

/** One payment line. Amount is uqor, kept as a decimal string. */
export interface Invoice {
  id: string;
  payer: string;
  payee: string;
  amountUqor: string;
  memo?: string;
  dueUnix: number;
}

export interface SealedInvoice {
  envelope: Uint8Array;
  /** SHA-256 of the canonical invoice. Safe to publish: reveals nothing about the amount. */
  commitment: string;
}

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

function canonical(inv: Invoice): Uint8Array {
  return new TextEncoder().encode(
    JSON.stringify({ id: inv.id, payer: inv.payer, payee: inv.payee, amountUqor: inv.amountUqor, memo: inv.memo ?? "", dueUnix: inv.dueUnix }),
  );
}

export const commitInvoice = (inv: Invoice): string => hex(sha256(canonical(inv)));

/** Seal to the payee, the payer and optionally an auditor: every recipient can open it, nobody else. */
export function sealInvoice(inv: Invoice, recipients: SealRecipient[]): SealedInvoice {
  if (recipients.length === 0) throw new Error("sealInvoice: at least one recipient is required");
  const aad = new TextEncoder().encode(inv.id);
  // Keys registered on chain are ML-KEM only; add X25519 (hybrid) only when every recipient has one.
  const mode = recipients.every((r) => r.x25519PublicKey) ? "hybrid" : "mlkem";
  return { envelope: seal({ chainId: CHAIN_ID, purpose: PURPOSE, recipients, plaintext: canonical(inv), aad, mode }), commitment: commitInvoice(inv) };
}

export function openInvoice(sealed: SealedInvoice, keys: SealKeyPair, invoiceId: string): Invoice {
  const bytes = open({ chainId: CHAIN_ID, purpose: PURPOSE, envelope: sealed.envelope, keys, aad: new TextEncoder().encode(invoiceId) });
  const inv = JSON.parse(new TextDecoder().decode(bytes)) as Invoice;
  if (commitInvoice(inv) !== sealed.commitment) throw new Error("openInvoice: commitment mismatch");
  return inv;
}

/** One hash for a whole run: SHA-256 over the sorted invoice commitments. */
export function commitRun(commitments: string[]): string {
  return hex(sha256(new TextEncoder().encode([...commitments].sort().join(""))));
}

export { recipientOf };
