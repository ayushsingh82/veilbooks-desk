import { useEffect, useMemo, useState } from "react";
import { generateSealKeys, recipientOf } from "@qorechain/qoreseal";
import { fetchKemKey } from "./lib/chain";
import { buildRun, openSummary, parseCsv } from "./lib/payroll";
import { SAMPLE } from "./Payroll";
import { BarChart, Card, Icon, Kpi } from "./chrome";

/** The testnet account whose ML-KEM key is registered on chain (see scripts/register-kem.ts). */
const KEY_ACCOUNT = "qor1wzazq8gtxnuhq9mj5x6h5phenvvmxe8c0jwdyc";
const qor = (u: string | number | bigint) => Number(u) / 1e6;

/** Builds a real sample payroll run in the browser and reports what each party could see of it. */
export default function Dashboard() {
  const [chainKey, setChainKey] = useState<"loading" | "yes" | "no">("loading");
  const data = useMemo(() => {
    const auditor = generateSealKeys();
    const lines = parseCsv(SAMPLE);
    const run = buildRun("sample", "qor1payer", lines, () => recipientOf(generateSealKeys()), recipientOf(auditor), "summary", Math.floor(Date.now() / 1000) + 7 * 86400);
    const sum = openSummary(run, auditor);
    return { run, lines, total: qor(sum.totalUqor), bytes: run.lines.reduce((t, l) => t + l.sealed.envelope.length, 0) + run.summary.length };
  }, []);

  useEffect(() => {
    fetchKemKey(KEY_ACCOUNT).then((k) => setChainKey(k ? "yes" : "no")).catch(() => setChainKey("no"));
  }, []);

  const avg = data.total / data.lines.length;
  return (
    <div className="vb-dash" id="dashboard">
      <div className="vb-dash-head">
        <h3>Payroll overview</h3>
        <span className="vb-live sample">Sample run, sealed in your browser</span>
      </div>
      <div className="vb-kpis">
        <Kpi label="Total payroll" value={`${data.total.toLocaleString()} QOR`} sub={`${data.lines.length} people, avg ${avg.toLocaleString(undefined, { maximumFractionDigits: 2 })} QOR`} icon="coins" />
        <Kpi label="Sealed envelopes" value={data.run.lines.length + 1} sub={`${(data.bytes / 1024).toFixed(1)} KB, one per person plus the audit summary`} icon="lock" />
        <Kpi label="Amounts public on chain" value="0" sub="only a SHA-256 commitment is published" icon="eye-off" tone="ok" />
        <Kpi label="Encryption key on chain" value={chainKey === "loading" ? "Checking…" : chainKey === "yes" ? "Registered" : "Not found"} sub="ML-KEM-1024, read live from QoreChain" icon="key" tone={chainKey === "yes" ? "ok" : chainKey === "no" ? "warn" : "mute"} />
      </div>
      <div className="vb-cards two">
        <Card title="Pay per person" sub="what the owner sees">
          <BarChart data={data.lines.map((l) => ({ label: l.name, value: qor(l.amountUqor) }))} unit="" />
        </Card>
        <Card title="Who can read what" sub="in this run">
          <table>
            <thead><tr><th>Who</th><th>Sees</th></tr></thead>
            <tbody>
              <tr><td>Each person</td><td><span className="tag pay">their own line</span></td></tr>
              <tr><td>A colleague</td><td><span className="tag reject">nothing</span></td></tr>
              <tr><td>Auditor (total only)</td><td><span className="tag escalate">sum and count</span></td></tr>
              <tr><td>Auditor (every line)</td><td><span className="tag escalate">all {data.lines.length} lines</span></td></tr>
              <tr><td>Anyone on the chain</td><td><span className="tag reject">a hash</span></td></tr>
            </tbody>
          </table>
        </Card>
      </div>
      <div className="vb-cards">
        <Card title="Run commitment"><p className="mono" style={{ margin: 0 }}>{data.run.runCommitment}</p><p className="note" style={{ margin: "10px 0 0" }}>One hash for the whole run. It does not depend on line order.</p></Card>
        <Card title="Audit modes"><p style={{ margin: 0 }}><Icon name="scale" size={18} /> <b>Total only:</b> the auditor learns the sum and the count.</p><p style={{ margin: "8px 0 0" }}><Icon name="search" size={18} /> <b>Every line:</b> the auditor re-adds them and checks the commitment.</p></Card>
        <Card title="Hand off to Rail"><p style={{ margin: 0 }}>Export the run as a manifest with ids, payees and amounts only. Names never leave Desk.</p></Card>
      </div>
    </div>
  );
}
