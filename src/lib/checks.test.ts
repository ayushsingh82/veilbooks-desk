import { describe, expect, it } from "vitest";
import { runChecks } from "./checks";

describe("judge checks", () => {
  const checks = runChecks();
  it("every attack is refused and every control works", () => {
    expect(checks.filter((c) => !c.pass).map((c) => c.name)).toEqual([]);
  });
  it("covers both groups", () => {
    expect(checks.filter((c) => c.group === "attack").length).toBeGreaterThanOrEqual(8);
    expect(checks.filter((c) => c.group === "control").length).toBeGreaterThanOrEqual(4);
  });
});
