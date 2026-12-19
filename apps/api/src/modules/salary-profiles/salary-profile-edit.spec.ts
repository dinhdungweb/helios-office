import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { EditSalaryProfilesDto } from "./salary-profile-edit.dto";
import { SalaryProfileEditService, salaryRetirementPlan } from "./salary-profile-edit.service";
import { SalaryProfilesService } from "./salary-profiles.service";
import { isReplaced, rowAt } from "./salary-timeline";

const group = (effectiveFrom: string) => ({ effectiveFrom, lines: [{ componentId: "s", amount: 45678765 }] });
const periods = [
  { id: "a", effectiveFrom: "2028-02-01", effectiveTo: "2028-02-29", sourceType: "manual" },
  { id: "b", effectiveFrom: "2028-03-01", effectiveTo: "2028-04-30", sourceType: "manual" },
  { id: "c", effectiveFrom: "2028-05-01", effectiveTo: null, sourceType: "manual" },
  { id: "old", effectiveFrom: "2028-02-01", effectiveTo: "2028-01-31", sourceType: "manual" }
];
const expectedVersions = periods.filter(row => !isReplaced(row)).map(({ id, effectiveTo }) => ({ id, effectiveTo }));
const change: EditSalaryProfilesDto = { expectedVersions, retireIds: ["b"], groups: [group("2028-03-01")] };

describe("HR-04 salary profile revisions", () => {
  it("rejects malformed, negative, nested array and unversioned payloads", () => {
    const invalid = (data: unknown) => validateSync(plainToInstance(EditSalaryProfilesDto, data), { whitelist: true, forbidNonWhitelisted: true });
    expect(invalid(change)).toEqual([]);
    for (const dto of [
      { ...change, expectedVersions: undefined },
      { ...change, expectedVersions: [{ id: "b" }] },
      { ...change, retireIds: ["b", "b"] },
      { ...change, groups: [[group("2028-03-01")]] },
      { ...change, groups: [{ ...group("2028-03-01"), sourceType: "contract" }] },
      { ...change, groups: [{ effectiveFrom: "2028-03-01", lines: [{ componentId: "s", amount: -1 }] }] }
    ]) expect(invalid(dto).length).toBeGreaterThan(0);
  });

  it("closes removed dates, restores only adjacent predecessors and leaves superseded rows alone", () => {
    const plan = salaryRetirementPlan(periods, { ...change, groups: [], retireIds: ["b", "c"] });
    expect(Object.fromEntries(plan.changes)).toEqual({ a: null, b: "2028-02-29", c: "2028-04-30" });
    const separated = [{ ...periods[0], effectiveTo: "2028-02-14" }, ...periods.slice(1)];
    const snapshot = [{ id: "a", effectiveTo: "2028-02-14" }, ...expectedVersions.slice(1)];
    expect(salaryRetirementPlan(separated, { ...change, groups: [], expectedVersions: snapshot }).changes.has("a")).toBe(false);
  });

  it("rejects stale end dates, foreign ids, contract/decision changes and conflicting dates", () => {
    for (const dto of [
      { ...change, expectedVersions: expectedVersions.slice(1) },
      { ...change, expectedVersions: expectedVersions.map(row => ({ ...row, effectiveTo: null })) },
      { ...change, retireIds: ["outside"] },
      { ...change, retireIds: ["old"] }
    ]) expect(() => salaryRetirementPlan(periods, dto)).toThrow(ConflictException);
    for (const sourceType of ["contract", "appendix", "decision"]) {
      expect(() => salaryRetirementPlan(periods.map(row => ({ ...row, sourceType })), change)).toThrow(ForbiddenException);
    }
    for (const groups of [[group("2028-05-01")], [group("2028-02-30")], [group("2028-03-03"), group("2028-03-03")]]) {
      expect(() => salaryRetirementPlan(periods, { ...change, groups })).toThrow(BadRequestException);
    }
  });

  const actor = { account: { employeeId: "hr" } } as never;
  function setup(withAllowance = false) {
    const db = new Map(periods.map(p => [p.id, {
      ...p, effectiveFrom: new Date(p.effectiveFrom), effectiveTo: p.effectiveTo && new Date(p.effectiveTo),
      lines: [
        { id: p.id + "-base", componentId: "s", amount: "pii:900" },
        ...(withAllowance ? [{ id: p.id + "-lunch", componentId: "food", amount: p.id === "a" ? "pii:330" : "pii:440" }] : [])
      ]
    }]));
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: "e", endDate: null }]),
      employeeTermination: { findFirst: jest.fn().mockResolvedValue(null) },
      salaryProfile: {
        findMany: jest.fn().mockImplementation(({ where }) => Array.from(db.values())
          .filter(p => !where.effectiveFrom?.lt || p.effectiveFrom < where.effectiveFrom.lt)
          .sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime())),
        update: jest.fn().mockImplementation(({ where, data }) => {
          expect(where.employeeId || db.has(where.id)).toBeTruthy();
          db.set(where.id, { ...db.get(where.id), ...data });
        }),
        create: jest.fn().mockImplementation(({ data }) => {
          const inserted = { ...data, lines: data.lines.create, id: "new-" + db.size };
          db.set(inserted.id, inserted);
          return inserted;
        })
      },
      salaryComponent: { findMany: jest.fn().mockResolvedValue([
        { id: "s", name: "Lương", status: "active" }, { id: "food", name: "Phụ cấp ăn", status: "active" }
      ]) },
      employeeWorkHistory: { create: jest.fn() },
      auditLog: { create: jest.fn() }
    };
    const committed = jest.fn();
    const prisma = { $transaction: async (run: (client: typeof tx) => Promise<unknown>) => {
      const result = await run(tx);
      committed();
      return result;
    } };
    const audit = { contextFields: () => ({}) };
    const scope = { resolve: jest.fn(), assertEmployeeInScope: jest.fn() };
    const cipher = {
      encryptAmount: jest.fn((amount: number) => "pii:" + amount),
      decryptAmount: jest.fn((value: string) => Number(value.slice(4)))
    };
    const salaries = new SalaryProfilesService(prisma as never, cipher as never, scope as never, audit as never);
    const permissions = jest.spyOn(salaries, "access").mockResolvedValue({ canView: true, canManage: true, isSelf: false });
    const editor = new SalaryProfileEditService(prisma as never, salaries, scope as never, audit as never, cipher as never);
    const at = (date: string) => rowAt(Array.from(db.values()).map(p => ({
      id: p.id, effectiveFrom: p.effectiveFrom.toISOString().slice(0, 10), effectiveTo: p.effectiveTo ? p.effectiveTo.toISOString().slice(0, 10) : null
    })), date)?.id;
    return { tx, scope, editor, permissions, cipher, at, committed };
  }

  it("uses the actual salary insert, encrypts amounts and records only ids in the audit", async () => {
    const { tx, editor, at, cipher, committed } = setup();
    await expect(editor.edit(actor, "e", change)).resolves.toEqual({ added: 1, retired: 1 });
    expect(tx.$queryRaw.mock.calls[0][0].join("")).toContain("FOR UPDATE");
    expect(tx.salaryProfile.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { employeeId: "e" } }));
    expect(cipher.encryptAmount).toHaveBeenCalledWith(45678765, expect.anything());
    expect(tx.salaryProfile.create.mock.calls[0][0].data.lines.create[0].amount).toBe("pii:45678765");
    expect([at("2028-02-29"), at("2028-03-01"), at("2028-04-30"), at("2028-05-01")]).toEqual(["a", "new-4", "new-4", "c"]);
    expect(JSON.stringify([tx.employeeWorkHistory.create.mock.calls, tx.auditLog.create.mock.calls])).not.toContain("45678765");
    expect(tx.auditLog.create.mock.calls[0][0].data).toMatchObject({ actorId: "hr", beforeValue: { retiredIds: ["b"] }, afterValue: { addedIds: ["new-4"] } });
    expect(committed).toHaveBeenCalledTimes(1);
    await expect(editor.edit(actor, "e", change)).rejects.toThrow(ConflictException);
    expect(committed).toHaveBeenCalledTimes(1);
  });

  it("keeps a break in pay when revising, moving or splitting a period before it", async () => {
    for (const [start, replace] of [["2028-02-01", true], ["2028-02-04", true], ["2028-02-06", false]] as const) {
      const { editor, tx, at } = setup();
      await tx.salaryProfile.update({ where: { id: "a" }, data: { effectiveTo: new Date("2028-02-14") } });
      await editor.edit(actor, "e", {
        expectedVersions: [{ id: "a", effectiveTo: "2028-02-14" }, ...expectedVersions.slice(1)],
        retireIds: replace ? ["a"] : [],
        groups: [{ ...group(start), replacesId: replace ? "a" : undefined }]
      });
      expect([at(start), at("2028-02-14"), at("2028-02-15"), at("2028-02-29"), at("2028-03-01")])
        .toEqual(["new-4", "new-4", undefined, undefined, "b"]);
    }
  });

  it("restores an adjacent deleted period without bridging a later gap", async () => {
    const { editor, tx, at } = setup();
    await tx.salaryProfile.update({ where: { id: "b" }, data: { effectiveTo: new Date("2028-04-20") } });
    await editor.edit(actor, "e", {
      expectedVersions: expectedVersions.map(row => row.id === "b" ? { ...row, effectiveTo: "2028-04-20" } : row),
      retireIds: ["a", "b"],
      groups: [{ ...group("2028-02-01"), replacesId: "a" }]
    });
    expect([at("2028-03-01"), at("2028-04-20"), at("2028-04-21"), at("2028-05-01")])
      .toEqual(["new-4", "new-4", undefined, "c"]);
  });

  it("recalculates both sides of a moved date and records the removed period", async () => {
    const { tx, editor, at } = setup();
    await editor.edit(actor, "e", { ...change, groups: [group("2028-03-20")] });
    expect([at("2028-03-19"), at("2028-03-20"), at("2028-05-01")]).toEqual(["a", "new-4", "c"]);
    expect(tx.employeeWorkHistory.create.mock.calls[0][0].data).toMatchObject({ sourceId: "b" });
  });

  it("carries a removed allowance only from the previous declaration and lets zero win on re-edit", async () => {
    const { editor, tx, cipher, at } = setup(true);
    await editor.edit(actor, "e", { ...change, groups: [{ ...group("2028-03-01"), replacesId: "b", removedLineIds: ["b-lunch"] }] });
    expect(cipher.decryptAmount).toHaveBeenCalledTimes(1);
    expect(tx.salaryProfile.create.mock.calls[0][0].data.lines.create).toEqual([
      { componentId: "s", amount: "pii:45678765" }, { componentId: "food", amount: "pii:330" }
    ]);
    await editor.edit(actor, "e", {
      expectedVersions: expectedVersions.map(p => p.id === "b" ? { ...p, id: "new-4" } : p),
      retireIds: ["new-4"], groups: [{
        effectiveFrom: "2028-03-01", replacesId: "new-4",
        lines: [{ componentId: "s", amount: 123 }, { componentId: "food", amount: 0 }]
      }]
    });
    expect(cipher.decryptAmount).toHaveBeenCalledTimes(1);
    expect(tx.salaryProfile.create.mock.calls[1][0].data.lines.create).toEqual([
      { componentId: "s", amount: "pii:123" }, { componentId: "food", amount: "pii:0" }
    ]);
    expect(at("2028-03-02")).toBe("new-5");
  });

  it("rejects duplicate or unrelated replacement ids before writing a period", async () => {
    const { editor, tx } = setup(true);
    for (const groups of [
      [{ ...group("2028-03-01"), replacesId: "a" }],
      [{ ...group("2028-03-01"), replacesId: "b" }, { ...group("2028-03-20"), replacesId: "b" }]
    ]) await expect(editor.edit(actor, "e", { ...change, groups })).rejects.toThrow(BadRequestException);
    expect(tx.salaryProfile.update).not.toHaveBeenCalled();
  });

  it("does not carry a replaced selection and rejects a removed line from another salary group", async () => {
    const { editor, cipher, tx } = setup(true);
    await editor.edit(actor, "e", { ...change, groups: [{ ...group("2028-03-01"), replacesId: "b" }] });
    expect(cipher.decryptAmount).not.toHaveBeenCalled();
    expect(tx.salaryProfile.create.mock.calls[0][0].data.lines.create).toHaveLength(1);
    const outside = setup(true);
    await expect(outside.editor.edit(actor, "e", {
      ...change, groups: [{ ...group("2028-03-01"), replacesId: "b", removedLineIds: ["a-lunch"] }]
    })).rejects.toThrow(ConflictException);
    expect(outside.committed).not.toHaveBeenCalled();
  });

  it("checks HR and salary scopes and guards pending termination and invalid components", async () => {
    for (const cause of ["employee", "salary", "termination", "component"]) {
      const { tx, editor, scope, permissions, committed } = setup();
      if (cause === "employee") scope.assertEmployeeInScope.mockRejectedValue(new NotFoundException());
      if (cause === "salary") permissions.mockResolvedValue({ canView: true, canManage: false, isSelf: true });
      if (cause === "termination") tx.employeeTermination.findFirst.mockResolvedValue({ id: "t" });
      if (cause === "component") tx.salaryComponent.findMany.mockResolvedValue([]);
      await expect(editor.edit(actor, "e", change)).rejects.toThrow();
      expect(committed).not.toHaveBeenCalled();
      expect(tx.auditLog.create).not.toHaveBeenCalled();
      if (cause !== "component") expect(tx.salaryProfile.update).not.toHaveBeenCalled();
    }
  });
});
