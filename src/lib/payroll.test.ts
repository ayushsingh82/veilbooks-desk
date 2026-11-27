import { describe, expect, it } from "vitest";
import { auditFull, buildRun, generateSealKeys, openSummary, parseCsv, recipientOf, toRailManifest } from "./payroll";
import { openInvoice } from "./invoice";

const A = "qor1" + "a".repeat(38);
const B = "qor1" + "b".repeat(38);
const csv = `# name,address,amount\nAnn,${A},2000000\nBob,${B},3000000\n`;

describe("parseCsv", () => {
  it("parses lines and skips comments", () => expect(parseCsv(csv)).toHaveLength(2));
  it("rejects a bad amount with the line number", () => expect(() => parseCsv(`Ann,${A},-5`)).toThrow(/line 1/));
  it("rejects a bad address", () => expect(() => parseCsv("Ann,notanaddress,5")).toThrow(/address/));
  it("rejects an empty file", () => expect(() => parseCsv("# nothing")).toThrow());
});

describe("payroll run", () => {
  const ann = generateSealKeys();
  const bob = generateSealKeys();
  const aud = generateSealKeys();
  const keyFor = (p: string) => recipientOf(p === A ? ann : bob);
  const lines = parseCsv(csv);

  it("summary mode: auditor learns total and count, not lines", () => {
    const run = buildRun("r1", "qor1payer", lines, keyFor, recipientOf(aud), "summary", 1);
    const s = openSummary(run, aud);
    expect(s.totalUqor).toBe("5000000");
    expect(s.count).toBe(2);
    expect(() => openInvoice(run.lines[0]!.sealed, aud, run.lines[0]!.invoice.id)).toThrow();
  });
  it("each person sees only their own line", () => {
    const run = buildRun("r1", "qor1payer", lines, keyFor, recipientOf(aud), "summary", 1);
    expect(openInvoice(run.lines[0]!.sealed, ann, "r1-1").amountUqor).toBe("2000000");
    expect(() => openInvoice(run.lines[0]!.sealed, bob, "r1-1")).toThrow();
  });
  it("full mode: an honest run audits clean", () => {
    const run = buildRun("r2", "qor1payer", lines, keyFor, recipientOf(aud), "full", 1);
    expect(auditFull(run, aud, openInvoice)).toEqual([]);
  });
  it("full mode catches a summary that lies about the total", () => {
    const run = buildRun("r3", "qor1payer", lines, keyFor, recipientOf(aud), "full", 1);
    const liar = buildRun("r3", "qor1payer", [{ ...lines[0]!, amountUqor: "9" }, lines[1]!], keyFor, recipientOf(aud), "full", 1);
    const mixed = { ...run, summary: liar.summary, runCommitment: run.runCommitment };
    expect(() => openSummary(mixed, aud)).toThrow(); // commitment inside differs from the run's
  });
});

describe("toRailManifest", () => {
  it("carries id, payee and amount for every line and no names", () => {
    const aKeys = generateSealKeys(), bKeys = generateSealKeys(), audKeys = generateSealKeys();
    const run = buildRun("r2", "qor1payer", parseCsv(csv), (p) => recipientOf(p === A ? aKeys : bKeys), recipientOf(audKeys), "summary", 1);
    const m = toRailManifest(run);
    expect(m.runId).toBe("r2");
    expect(m.lines.map((l) => l.amountUqor)).toEqual(["2000000", "3000000"]);
    expect(JSON.stringify(m)).not.toMatch(/Ann|Bob/);
  });
});
