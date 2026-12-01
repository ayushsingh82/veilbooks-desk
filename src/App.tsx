import { useCallback, useMemo, useState } from "react";
import { generateSealKeys, envelopeToText, type SealRecipient } from "@qorechain/qoreseal";
import { openInvoice, recipientOf, sealInvoice, type Invoice, type SealedInvoice } from "./lib/invoice";
import { fetchKemKey, isQorAddress } from "./lib/chain";
import Payroll from "./Payroll";
import Checks from "./Checks";
import WalletBar, { type WalletState } from "./WalletBar";
import Dashboard from "./Dashboard";
import { Card, Cta, Features, Footer, Hero, Navbar, SectionHead, Split, Steps, Shell, Flow } from "./chrome";

type Role = "payee" | "auditor" | "stranger";
type Tab = "invoice" | "payroll" | "checks";

export default function App() {
  const keys = useMemo(() => ({ payee: generateSealKeys(), auditor: generateSealKeys(), stranger: generateSealKeys() }), []);
  const [wallet, setWallet] = useState<WalletState | null>(null);
  const onWallet = useCallback((w: WalletState | null) => setWallet(w), []);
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

  const path = typeof window !== "undefined" ? window.location.pathname.replace(/\/$/, "") : "";
  const tab: Tab | "dashboard" = path === "/app/payroll" ? "payroll" : path === "/app/invoice" ? "invoice" : path === "/app/checks" ? "checks" : "dashboard";
  const isApp = typeof window !== "undefined" && window.location.pathname.startsWith("/app");
  return (
    <>
      {!isApp && (
      <Navbar
          kind="desk"
          name="Veilbooks Desk"
          items={[{ label: "Features", href: "#features" }, { label: "How it works", href: "#how" }]}
          cta={isApp ? undefined : { label: "Dashboard", href: "/app" }}
        />
      )}
      <Shell isApp={isApp} name="Veilbooks Desk" items={[{ label: "Dashboard", href: "/app", icon: "chart" }, { label: "Payroll run", href: "/app/payroll", icon: "layers" }, { label: "Single invoice", href: "/app/invoice", icon: "file" }, { label: "Attack checks", href: "/app/checks", icon: "shield" }]} resources={[["Threat model", "https://github.com/ayushsingh82/veilbooks-desk/blob/main/THREAT_MODEL.md"], ["README", "https://github.com/ayushsingh82/veilbooks-desk#readme"], ["Source", "https://github.com/ayushsingh82/veilbooks-desk"]]}>
      <main>
      {!isApp && (
        <>
      <Hero
        kind="desk"
        kicker="Encrypted invoices and payroll"
        title="Pay people."
        accent="Keep the amount between you."
        lead="Every amount is sealed to the recipient's post-quantum key, in your browser. Employees see their own pay, suppliers see their own invoices, and an auditor sees only what you allow."
        points={["Sealed in your browser, never uploaded", "Each person opens only their own line", "An auditor sees a total or every line, your choice"]}
        stats={[
          { value: "0", label: "amounts visible on chain" },
          { value: "15", label: "attack checks that must pass" },
          { value: "33", label: "automated tests" },
          { value: "1 file", label: "manifest handed to Rail" },
        ]}
        primary={{ label: "Open dashboard", href: "/app" }}
        secondary={{ label: "See what it does", href: "#features" }}
      />

      <div className="vb-band">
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

      </div>

      <SectionHead id="how" eyebrow="How it works" title="From a spreadsheet to sealed payments in four steps" />
      <Steps
        steps={[
          { title: "Seal", text: "Each line is encrypted to one person's key. The chain sees only a commitment." },
          { title: "Open", text: "The payee opens their own line. A stranger or a colleague is refused." },
          { title: "Audit", text: "Give the auditor the run total, or every line to re-add and verify." },
          { title: "Settle", text: "Export the run as a manifest for Veilbooks Rail." },
        ]}
      />

      <SectionHead eyebrow="Follow the data" title="From a spreadsheet to the chain" text="Four hand-offs, and the amount is hidden at every one of them." />
      <Flow
        nodes={[
          { icon: "file", title: "Your payroll", text: "A list of names, addresses and amounts." },
          { icon: "lock", title: "Sealed per person", text: "Each line is encrypted in your browser to one key." },
          { icon: "eye-off", title: "Hash on chain", text: "Only a commitment is public. No amount, no name." },
          { icon: "layers", title: "Manifest to Rail", text: "Ids, payees and amounts move on for private settlement." },
        ]}
      />

      <SectionHead eyebrow="Under the hood" title="Built so a recording of the chain tells nobody anything" text="Payroll is personal, and a public chain keeps its data forever. Desk makes both true." />
      <Split
        points={[
          { title: "Pay stays personal", text: "Only a hash of each invoice is public. The amount, the name and the memo are sealed to the people who need them." },
          { title: "Safe against harvest now, decrypt later", text: "Envelopes use ML-KEM-1024 alongside X25519, so ciphertext recorded today stays unreadable to a future quantum computer." },
          { title: "Auditors verify without seeing everyone", text: "Hand over the run total, or every line so they can re-add the amounts and check the commitment themselves." },
        ]}
        spec={[["Encryption", "ML-KEM-1024 + X25519 (QoreSeal)"], ["Commitment", "SHA-256, public"], ["Keys", "Made in your browser, never uploaded"], ["Audit modes", "Total only, or every line"], ["Network", "QoreChain testnet (qorechain-diana)"], ["Hand-off", "JSON manifest for Veilbooks Rail"]]}
      />
      <Cta title="See it sealed in your own browser" text="Paste a payroll, seal it and try to open it as the wrong person. It takes under a minute and needs no wallet." label="Open dashboard" href="/app" />
        </>
      )}
      {isApp && (
        <>
      {tab === "dashboard" && (
        <>
      <SectionHead eyebrow="Dashboard" title="Your payroll at a glance" text="This is a real run, sealed in your browser with fresh keys. The key lookup is live." />
      <Dashboard />
      <div className="vb-cards">
        <Card title="Payroll run" sub="Seal a run, open it as each person"><p style={{ margin: 0 }}><a href="/app/payroll">Open the payroll workspace</a></p></Card>
        <Card title="Single invoice" sub="Seal one invoice to a registered key"><p style={{ margin: 0 }}><a href="/app/invoice">Open the invoice workspace</a></p></Card>
        <Card title="Attack checks" sub="15 checks, run live"><p style={{ margin: 0 }}><a href="/app/checks">Run the checks</a></p></Card>
      </div>
        </>
      )}
      {tab !== "dashboard" && (
        <SectionHead
          eyebrow="Workspace"
          title={tab === "payroll" ? "Seal a payroll run" : tab === "invoice" ? "Seal a single invoice" : "Attack checks"}
          text={tab === "payroll" ? "Paste your payroll, seal one envelope per person, then open it as each role." : tab === "invoice" ? "Seal one invoice to an address with a registered encryption key." : "Every attack must be refused and every control must work."}
        />
      )}
      {tab !== "dashboard" && <div className="vb-work">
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
      </div>}
        </>
      )}
      </main>
      {!isApp && (
      <Footer
          kind="desk"
          name="Veilbooks Desk"
          blurb="Sealed invoices and payroll. Only the right person sees the amount."
          links={[
            { title: "Desk", items: [["App", "/app"], ["Features", "/#features"], ["How it works", "/#how"]] },
            { title: "Built on", items: [["QoreChain", "https://qore.host"], ["ML-KEM (NIST FIPS 203)", "https://csrc.nist.gov/pubs/fips/203/final"], ["QoreSeal", "https://www.npmjs.com/package/@qorechain/qoreseal"]] },
          ]}
        />
      )}
      </Shell>
    </>
  );
}
