import { useCallback, useMemo, useState } from "react";
import { generateSealKeys, envelopeToText, type SealRecipient } from "@qorechain/qoreseal";
import { openInvoice, recipientOf, sealInvoice, type Invoice, type SealedInvoice } from "./lib/invoice";
import { fetchKemKey, isQorAddress } from "./lib/chain";
import Payroll from "./Payroll";
import Checks from "./Checks";
import WalletBar, { type WalletState } from "./WalletBar";
import Dashboard from "./Dashboard";
import { Features, Footer, Hero, Navbar, SectionHead, Steps } from "./chrome";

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

  const go = (t: Tab) => { setTab(t); };
  return (
    <>
      <Navbar
        kind="desk"
        name="Veilbooks Desk"
        items={[{ label: "Features", href: "#features" }, { label: "Dashboard", href: "#dashboard" }, { label: "Workspace", href: "#work" }]}
        cta={{ label: "Open workspace", href: "#work" }}
      />
      <main>
      <Hero
        kind="desk"
        kicker="Encrypted invoices and payroll"
        title="Pay people."
        accent="Keep the amount between you."
        lead="Every amount is sealed to the recipient's post-quantum key, in your browser. Employees see their own pay, suppliers see their own invoices, and an auditor sees only what you allow."
        chips={["ML-KEM-1024 + X25519", "Sealed in the browser", "Auditor: total or every line", "QoreChain testnet"]}
        stats={[
          { value: "0", label: "amounts visible on chain" },
          { value: "15", label: "attack checks that must pass" },
          { value: "33", label: "automated tests" },
          { value: "1 file", label: "manifest handed to Rail" },
        ]}
        primary={{ label: "Seal a payroll run", href: "#work" }}
        secondary={{ label: "See the dashboard", href: "#dashboard" }}
      />

      <SectionHead id="features" eyebrow="What it does" title="Private by default, auditable when you choose" text="Desk keeps pay between the people it concerns, and still lets an auditor prove the books add up." />
      <Features
        items={[
          { icon: "lock", title: "Sealed per person", text: "Each line is encrypted to one person's key. A colleague who gets the envelope cannot open it." },
          { icon: "eye-off", title: "Nothing readable on chain", text: "Only a SHA-256 commitment is public. It reveals no amount, name or memo." },
          { icon: "scale", title: "Two audit modes", text: "Give an auditor the run total, or every line so they can re-add and verify the commitment." },
          { icon: "key", title: "Keys from the chain", text: "Seal to any address that has registered an ML-KEM key. The lookup reads QoreChain live." },
          { icon: "shield", title: "Tamper checks", text: "A swapped envelope, a wrong invoice id or an edited line is refused when it is opened." },
          { icon: "link", title: "Hands off to Rail", text: "Export a manifest with ids, payees and amounts only, ready for private settlement." },
        ]}
      />

      <SectionHead eyebrow="How it works" title="From a spreadsheet to sealed payments in four steps" />
      <Steps
        steps={[
          { title: "Seal", text: "Each line is encrypted to one person's key. The chain sees only a commitment." },
          { title: "Open", text: "The payee opens their own line. A stranger or a colleague is refused." },
          { title: "Audit", text: "Give the auditor the run total, or every line to re-add and verify." },
          { title: "Settle", text: "Export the run as a manifest for Veilbooks Rail." },
        ]}
      />

      <SectionHead eyebrow="Dashboard" title="Your payroll at a glance" text="This is a real run, sealed in your browser with fresh keys. The key lookup is live." />
      <Dashboard />

      <SectionHead id="work" eyebrow="Workspace" title="Try it yourself" text="Paste your own payroll, seal a single invoice, or run the attack checks." />
      <div className="seg-tabs" role="tablist">
        <button className={tab === "payroll" ? "on" : ""} onClick={() => go("payroll")}>Payroll run</button>
        <button className={tab === "invoice" ? "on" : ""} onClick={() => go("invoice")}>Single invoice</button>
        <button className={tab === "checks" ? "on" : ""} onClick={() => go("checks")}>Attack checks</button>
      </div>
      <div className="vb-work">
      <WalletBar onChange={onWallet} />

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
      </div>
      </main>
      <Footer
        kind="desk"
        name="Veilbooks Desk"
        blurb="Sealed invoices and payroll. Only the right person sees the amount."
        links={[
          { title: "Desk", items: [["Dashboard", "#dashboard"], ["Workspace", "#work"], ["Features", "#features"]] },
          { title: "Built on", items: [["QoreChain", "https://qore.host"], ["ML-KEM (NIST FIPS 203)", "https://csrc.nist.gov/pubs/fips/203/final"], ["QoreSeal", "https://www.npmjs.com/package/@qorechain/qoreseal"]] },
        ]}
      />
    </>
  );
}
