import { useState } from "react";
import { runChecks, type Check } from "./lib/checks";

export default function Checks() {
  const [checks, setChecks] = useState<Check[] | null>(null);
  const passed = checks?.filter((c) => c.pass).length ?? 0;
  return (
    <section>
      <h2>Check it yourself</h2>
      <p className="muted">No wallet, no account. This runs in your browser with fresh keys. Attacks must be refused; controls must work.</p>
      <button onClick={() => setChecks(runChecks())}>Run all checks</button>
      {checks && (
        <>
          <p className={passed === checks.length ? "ok" : "no"}><b>{passed} of {checks.length} behave as expected</b></p>
          <table>
            <thead><tr><th></th><th>Check</th><th>Result</th></tr></thead>
            <tbody>
              {checks.map((c) => (
                <tr key={c.name}>
                  <td>{c.pass ? "✓" : "✗"}</td>
                  <td>{c.group === "attack" ? "Attack: " : "Control: "}{c.name}</td>
                  <td className={c.pass ? "ok" : "no"}>{c.got}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
