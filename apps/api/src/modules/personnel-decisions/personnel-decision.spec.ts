import { decisionChanges } from "./personnel-decision.handler";

describe("personnel decision changes (HR-19)", () => {
  const before = { departmentId: "sales", positionId: "p1", jobTitleId: "staff", managerId: "m1" };

  it("only the terms the decision changes are applied", () => {
    // An appointment drafted while the employee was in sales: applying it must not move them back
    // to sales if a transfer took effect in the meantime.
    expect(decisionChanges(before, { ...before, jobTitleId: "lead", managerId: "m2" })).toEqual({ jobTitleId: "lead", managerId: "m2" });
    expect(decisionChanges(before, { ...before })).toEqual({});
  });

  it("never clears a term", () => {
    expect(decisionChanges(before, { ...before, managerId: null })).toEqual({});
  });
});
