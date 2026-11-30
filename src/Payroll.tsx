import { useMemo, useState } from "react";
import { generateSealKeys, recipientOf } from "@qorechain/qoreseal";
import { openInvoice } from "./lib/invoice";
import { auditFull, buildRun, openSummary, parseCsv, toRailManifest, type AuditMode, type PayrollRun } from "./lib/payroll";

const addr = (c: string) => "qor1" + c.repeat(38);
export const SAMPLE = `# name,address,amount in uqor
Ann,${addr("a")},2000000
Bob,${addr("b")},3500000
Chen,${addr("c")},1250000
Dara,${addr("d")},4000000
Eli,${addr("e")},2750000`;

const fmt = (u: string) => `${(Number(u) / 1e6).toLocaleString()} QOR`;

function downloadManifest(run: PayrollRun) {
  const blob = new Blob([JSON.stringify(toRailManifest(run), null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${run.runId}-rail-manifest.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function Payroll() {
  const [csv, setCsv] = useState(SAMPLE);
  const [mode, setMode] = useState<AuditMode>("summary");
  const [run, setRun] = useState<PayrollRun | null>(null);
  const [error, setError] = useState("");
  const [peek, setPeek] = useState<{ who: string; text: string; ok: boolean } | null>(null);
  const [auditOut, setAuditOut] = useState<string[] | null>(null);

  const auditor = useMemo(() => generateSealKeys(), []);
  const people = useMemo(() => new Map<string, ReturnType<typeof generateSealKeys>>(), []);
  const keyFor = (payee: string) => {
    if (!people.has(payee)) people.set(payee, generateSealKeys());
    return people.get(payee)!;
  };

  function runPayroll() {
    try {
      const lines = parseCsv(csv);
      const r = buildRun(`run-${Date.now()}`, "qor1payer…", lines, (p) => recipientOf(keyFor(p)), recipientOf(auditor), mode, Math.floor(Date.now() / 1000) + 7 * 86400);
      setRun(r);
      setError("");
      setPeek(null);
      setAuditOut(null);
    } catch (e) {
      setRun(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  function openAs(i: number, who: "self" | "other" | "auditor") {
    if (!run) return;
    const l = run.lines[i]!;
    const other = run.lines[(i + 1) % run.lines.length]!;
    const keys = who === "self" ? keyFor(l.line.payee) : who === "other" ? keyFor(other.line.payee) : auditor;
    const label = who === "self" ? l.line.name : who === "other" ? `${other.line.name} (a colleague)` : "Auditor";
    try {
      const inv = openInvoice(l.sealed, keys, l.invoice.id);
      setPeek({ who: label, ok: true, text: `${l.line.name}'s pay is ${fmt(inv.amountUqor)}` });
    } catch {
      setPeek({ who: label, ok: false, text: `Cannot open ${l.line.name}'s line.` });
    }
  }

  const summary = run ? openSummary(run, auditor) : null;

  return (
    <>
      <section>
        <h2>1. Payroll run</h2>
        <p className="muted">One line per person: name, address, amount in uqor (1 QOR = 1,000,000 uqor).</p>
        <textarea rows={7} value={csv} onChange={(e) => setCsv(e.target.value)} spellCheck={false} />
        <div className="row">
          <label><input type="radio" checked={mode === "summary"} onChange={() => setMode("summary")} /> Auditor sees total only</label>
          <label><input type="radio" checked={mode === "full"} onChange={() => setMode("full")} /> Auditor sees every line</label>
        </div>
        <button onClick={runPayroll}>Seal payroll run</button>
        {error && <p className="no">{error}</p>}
      </section>

      {run && summary && (
        <>
          <section>
            <h2>2. What the chain sees</h2>
            <p>Run commitment: <code>{run.runCommitment}</code></p>
            <p>{run.lines.length} sealed envelopes. Amounts and names are not visible.</p>
          </section>
          <section>
            <h2>3. Who can read what</h2>
            <table>
              <thead><tr><th>Person</th><th>Self</th><th>Colleague</th><th>Auditor</th></tr></thead>
              <tbody>
                {run.lines.map((l, i) => (
                  <tr key={l.invoice.id}>
                    <td>{l.line.name}</td>
                    <td><button onClick={() => openAs(i, "self")}>Open</button></td>
                    <td><button onClick={() => openAs(i, "other")}>Open</button></td>
                    <td><button onClick={() => openAs(i, "auditor")}>Open</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {peek && <p className={peek.ok ? "ok" : "no"}><b>{peek.who}:</b> {peek.text}</p>}
          </section>
          <section>
            <h2>4. Settle on Veilbooks Rail</h2>
            <p className="muted">Download the run as a payment manifest. Rail seals it for the operator and the auditor, posts its hash, and settles the transfers on its private rollup.</p>
            <button onClick={() => downloadManifest(run)}>Download Rail manifest (JSON)</button>
          </section>
          <section>
            <h2>5. Auditor view</h2>
            <p>Run total: <b>{fmt(summary.totalUqor)}</b> across {summary.count} payments.</p>
            {mode === "full" ? (
              <>
                <button onClick={() => setAuditOut(auditFull(run, auditor, openInvoice))}>Re-add every line and check</button>
                {auditOut && <p className={auditOut.length ? "no" : "ok"}>{auditOut.length ? auditOut.join("; ") : "Total, count and run commitment all match the lines."}</p>}
              </>
            ) : (
              <p className="muted">In total-only mode the auditor trusts the operator's total. Choose "every line" to let the auditor re-add it.</p>
            )}
          </section>
        </>
      )}
    </>
  );
}
