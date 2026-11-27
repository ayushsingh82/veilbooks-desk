import { useMemo, useState } from "react";
import { generateSealKeys, envelopeToText } from "@qorechain/qoreseal";
import { openInvoice, recipientOf, sealInvoice, type Invoice, type SealedInvoice } from "./lib/invoice";
import Payroll from "./Payroll";
import Checks from "./Checks";
import "./App.css";

type Role = "payee" | "auditor" | "stranger";

export default function App() {
  // Guest accounts: keys are made in this browser and never leave it.
  const keys = useMemo(() => ({ payee: generateSealKeys(), auditor: generateSealKeys(), stranger: generateSealKeys() }), []);
  const [tab, setTab] = useState<"invoice" | "payroll" | "checks">("payroll");
  const [amount, setAmount] = useState("2500000");
  const [memo, setMemo] = useState("November services");
  const [sealed, setSealed] = useState<SealedInvoice | null>(null);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [view, setView] = useState<{ role: Role; text: string; ok: boolean } | null>(null);

  function create() {
    const inv: Invoice = { id: `inv-${Date.now()}`, payer: "qor1payer…", payee: "qor1payee…", amountUqor: amount, memo, dueUnix: Math.floor(Date.now() / 1000) + 14 * 86400 };
    setInvoice(inv);
    setSealed(sealInvoice(inv, [recipientOf(keys.payee), recipientOf(keys.auditor)]));
    setView(null);
  }

  function tryOpen(role: Role) {
    if (!sealed || !invoice) return;
    try {
      const got = openInvoice(sealed, keys[role], invoice.id);
      setView({ role, ok: true, text: `${got.amountUqor} uqor to ${got.payee} (${got.memo})` });
    } catch {
      setView({ role, ok: false, text: "Cannot open: this key is not a recipient of the envelope." });
    }
  }

  return (
    <main>
      <h1>Veilbooks Desk</h1>
      <p className="tag">Invoices and payroll where only the right person sees the amount.</p>

      <nav className="row">
        <button className={tab === "payroll" ? "on" : ""} onClick={() => setTab("payroll")}>Payroll run</button>
        <button className={tab === "invoice" ? "on" : ""} onClick={() => setTab("invoice")}>Single invoice</button>
        <button className={tab === "checks" ? "on" : ""} onClick={() => setTab("checks")}>Checks</button>
      </nav>
      {tab === "payroll" && <Payroll />}
      {tab === "checks" && <Checks />}
      {tab === "invoice" && (<>
      <section>
        <h2>1. Create an invoice</h2>
        <label>Amount (uqor) <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} /></label>
        <label>Memo <input value={memo} onChange={(e) => setMemo(e.target.value)} /></label>
        <button onClick={create} disabled={!amount}>Seal invoice</button>
      </section>

      {sealed && (
        <>
          <section>
            <h2>2. What anyone can see</h2>
            <p>Commitment (safe to publish): <code>{sealed.commitment}</code></p>
            <p>Sealed envelope ({sealed.envelope.length} bytes, ML-KEM-1024 + X25519):</p>
            <code className="env">{envelopeToText(sealed.envelope).slice(0, 120)}…</code>
          </section>
          <section>
            <h2>3. Try to open it as…</h2>
            <div className="row">
              <button onClick={() => tryOpen("payee")}>Payee</button>
              <button onClick={() => tryOpen("auditor")}>Auditor</button>
              <button onClick={() => tryOpen("stranger")}>Stranger</button>
            </div>
            {view && <p className={view.ok ? "ok" : "no"}><b>{view.role}:</b> {view.text}</p>}
          </section>
        </>
      )}
      </>)}
      <footer>Testnet demo. Part of Veilbooks: settles over Veilbooks Rail.</footer>
    </main>
  );
}
