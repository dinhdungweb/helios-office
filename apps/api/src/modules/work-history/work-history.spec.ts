import { classifyChange } from "./work-history";

describe("work history classification (HR-18)", () => {
  const base = { departmentId: "d1", positionId: "p1", jobTitleId: "t1", managerId: "m1" };

  it("nothing changed: nothing recorded", () => {
    expect(classifyChange(base, { ...base })).toBeNull();
    expect(classifyChange({ departmentId: "d1" }, { departmentId: "d1", managerId: null })).toBeNull();
  });

  it("names the change", () => {
    expect(classifyChange(base, { ...base, departmentId: "d2" })?.kind).toBe("transfer");
    expect(classifyChange(base, { ...base, positionId: "p2" })?.title).toBe("Thay đổi vị trí công việc");
    expect(classifyChange(base, { ...base, jobTitleId: "t2" })?.kind).toBe("title_change");
    expect(classifyChange(base, { ...base, managerId: "m2" })?.kind).toBe("manager_change");
  });

  it("a higher title rank is a promotion, even with a transfer", () => {
    expect(classifyChange(base, { ...base, departmentId: "d2", jobTitleId: "t2" }, { before: 1, after: 3 })?.kind).toBe("promotion");
    expect(classifyChange(base, { ...base, jobTitleId: "t2" }, { before: 3, after: 1 })?.kind).toBe("title_change");
  });
});
