import { useCallback, useMemo, useState } from "react";
import { generateSealKeys, envelopeToText, type SealRecipient } from "@qorechain/qoreseal";
import { openInvoice, recipientOf, sealInvoice, type Invoice, type SealedInvoice } from "./lib/invoice";
import { fetchKemKey, isQorAddress } from "./lib/chain";
import Payroll from "./Payroll";
import Checks from "./Checks";
import WalletBar, { type WalletState } from "./WalletBar";
import "./App.css";

type Role = "payee" | "auditor" | "stranger";
type Tab = "invoice" | "payroll" | "checks";

export default function App() {
  const keys = useMemo(() => ({ payee: generateSealKeys(), auditor: generateSealKeys(), stranger: generateSealKeys() }), []);
  const [wallet, setWallet] = useState<WalletState | null>(null);
  const onWallet = useCallback((w: WalletState | null) => setWallet(w), []);
  const [tab, setTab] = useState<Tab>("payroll");
  const [amount, setAmount] = useState("2500000");
  const [memo, setMemo] = useState("November services");
  const [recipientAddr, setRecipientAddr] = useState("");
  const [lookup, setLookup] = useState<{ ok: boolean; text: string } | null>(null);
  const [sealed, setSealed] = useState<SealedInvoice | null>(null);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [onChain, setOnChain] = useState(false);
  const [view, setView] = useState<{ role: Role; text: string; ok: boolean } | null>(null);

  async function create() {
    setLookup(null);
    const payee = recipientAddr.trim();
    let recipients: SealRecipient[] = [recipientOf(keys.payee), recipientOf(keys.auditor)];
    let usedChain = false;
    if (payee) {
      if (!isQorAddress(payee)) return setLookup({ ok: false, text: "That is not a qor1 address." });
      try {
        const k = await fetchKemKey(payee);
        if (!k) return setLookup({ ok: false, text: "That address has no encryption key registered, so nobody can seal to it yet." });
        recipients = [{ mlkemPublicKey: k.mlkemPublicKey }, recipientOf(keys.auditor)];
        usedChain = true;
        setLookup({ ok: true, text: "Found the registered ML-KEM-1024 key. Sealing to it." });
      } catch (e) {
        return setLookup({ ok: false, text: e instanceof Error ? e.message : String(e) });
      }
    }
    const inv: Invoice = { id: `inv-${Date.now()}`, payer: wallet?.address ?? "qor1payer…", payee: payee || "qor1payee…", amountUqor: amount, memo, dueUnix: Math.floor(Date.now() / 1000) + 14 * 86400 };
    setInvoice(inv);
    setSealed(sealInvoice(inv, recipients));
    setOnChain(usedChain);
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
      <WalletBar onChange={onWallet} />

      <nav className="row">
        <button className={tab === "payroll" ? "on" : ""} onClick={() => setTab("payroll")}>Payroll run</button>
        <button className={tab === "invoice" ? "on" : ""} onClick={() => setTab("invoice")}>Single invoice</button>
        <button className={tab === "checks" ? "on" : ""} onClick={() => setTab("checks")}>Checks</button>
      </nav>
      {tab === "payroll" && <Payroll />}
      {tab === "checks" && <Checks />}
      {tab === "invoice" && (
        <>
          <section>
            <h2>1. Create an invoice</h2>
            <label>Amount (uqor) <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} /></label>
            <label>Memo <input value={memo} onChange={(e) => setMemo(e.target.value)} /></label>
            <label>Recipient address (optional) <input value={recipientAddr} onChange={(e) => setRecipientAddr(e.target.value)} placeholder="qor1… with a registered encryption key" size={46} /></label>
            <button onClick={create} disabled={!amount}>Seal invoice</button>
            {lookup && <p className={lookup.ok ? "ok" : "no"}>{lookup.text}</p>}
          </section>
          {sealed && (
            <>
              <section>
                <h2>2. What anyone can see</h2>
                <p>Commitment (safe to publish): <code>{sealed.commitment}</code></p>
                <p>Sealed envelope ({sealed.envelope.length} bytes, {onChain ? "ML-KEM-1024" : "ML-KEM-1024 + X25519"}):</p>
                <code className="env">{envelopeToText(sealed.envelope).slice(0, 120)}…</code>
              </section>
              <section>
                <h2>3. Try to open it as…</h2>
                {onChain ? (
                  <p className="muted">Sealed to the registered key of {invoice?.payee}. Only the holder of that key can open it, so the buttons below can only show the auditor and a stranger.</p>
                ) : null}
                <div className="row">
                  {!onChain && <button onClick={() => tryOpen("payee")}>Payee</button>}
                  <button onClick={() => tryOpen("auditor")}>Auditor</button>
                  <button onClick={() => tryOpen("stranger")}>Stranger</button>
                </div>
                {view && <p className={view.ok ? "ok" : "no"}><b>{view.role}:</b> {view.text}</p>}
              </section>
            </>
          )}
        </>
      )}
      <footer>Testnet demo. Settles over Veilbooks Rail.</footer>
    </main>
  );
}
