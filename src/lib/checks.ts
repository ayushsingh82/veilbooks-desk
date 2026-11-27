import { generateSealKeys } from "@qorechain/qoreseal";
import { openInvoice, recipientOf, sealInvoice, type Invoice } from "./invoice";
import { auditFull, buildRun, openSummary, parseCsv } from "./payroll";

export interface Check {
  group: "attack" | "control";
  name: string;
  /** What should happen. */
  expect: string;
  /** What actually happened. */
  got: string;
  pass: boolean;
}

const INV: Invoice = { id: "chk-1", payer: "qor1payer", payee: "qor1payee", amountUqor: "2500000", memo: "Nov", dueUnix: 1796000000 };

function refused(fn: () => unknown): { refused: boolean; message: string } {
  try {
    fn();
    return { refused: false, message: "was accepted" };
  } catch (e) {
    return { refused: true, message: e instanceof Error ? e.message.slice(0, 90) : String(e) };
  }
}

/** Run every check live, in this browser, with fresh keys. Nothing is mocked. */
export function runChecks(): Check[] {
  const payee = generateSealKeys();
  const auditor = generateSealKeys();
  const stranger = generateSealKeys();
  const sealed = sealInvoice(INV, [recipientOf(payee), recipientOf(auditor)]);
  const out: Check[] = [];

  const attack = (name: string, fn: () => unknown) => {
    const r = refused(fn);
    out.push({ group: "attack", name, expect: "refused", got: r.refused ? `refused: ${r.message}` : "ACCEPTED", pass: r.refused });
  };
  const control = (name: string, fn: () => boolean) => {
    let ok = false;
    let msg = "";
    try {
      ok = fn();
      msg = ok ? "works" : "wrong result";
    } catch (e) {
      msg = e instanceof Error ? e.message.slice(0, 90) : String(e);
    }
    out.push({ group: "control", name, expect: "works", got: msg, pass: ok });
  };

  attack("A stranger opens a sealed invoice", () => openInvoice(sealed, stranger, INV.id));
  attack("A recipient opens it under another invoice id", () => openInvoice(sealed, payee, "chk-2"));
  attack("One flipped bit in the envelope", () => {
    const env = sealed.envelope.slice();
    env[env.length - 1]! ^= 1;
    openInvoice({ ...sealed, envelope: env }, payee, INV.id);
  });
  attack("A swapped commitment", () => openInvoice({ ...sealed, commitment: "00".repeat(32) }, payee, INV.id));
  attack("Envelope with the first bytes cut off", () => openInvoice({ ...sealed, envelope: sealed.envelope.slice(40) }, payee, INV.id));

  const ann = generateSealKeys();
  const bob = generateSealKeys();
  const A = "qor1" + "a".repeat(38);
  const B = "qor1" + "b".repeat(38);
  const keyFor = (p: string) => recipientOf(p === A ? ann : bob);
  const lines = parseCsv(`Ann,${A},2000000\nBob,${B},3000000`);
  const run = buildRun("chk", "qor1payer", lines, keyFor, recipientOf(auditor), "summary", 1);
  attack("A colleague opens someone else's pay line", () => openInvoice(run.lines[0]!.sealed, bob, run.lines[0]!.invoice.id));
  attack("The auditor, in total-only mode, opens a pay line", () => openInvoice(run.lines[0]!.sealed, auditor, run.lines[0]!.invoice.id));
  attack("A CSV line with a negative amount", () => parseCsv(`Ann,${A},-5`));
  attack("A CSV line with a bad address", () => parseCsv("Ann,not-an-address,5"));
  attack("A summary that does not match the run commitment", () => openSummary({ ...run, runCommitment: "11".repeat(32) }, auditor));

  control("The payee opens their invoice", () => openInvoice(sealed, payee, INV.id).amountUqor === "2500000");
  control("The auditor opens the same invoice", () => openInvoice(sealed, auditor, INV.id).payee === "qor1payee");
  control("Each person opens their own pay line", () => openInvoice(run.lines[0]!.sealed, ann, run.lines[0]!.invoice.id).amountUqor === "2000000");
  control("The auditor reads the run total", () => openSummary(run, auditor).totalUqor === "5000000");
  const full = buildRun("chk2", "qor1payer", lines, keyFor, recipientOf(auditor), "full", 1);
  control("A full audit of an honest run finds no issues", () => auditFull(full, auditor, openInvoice).length === 0);

  return out;
}
