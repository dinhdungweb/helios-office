import { BadRequestException, ConflictException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Prisma, SalaryGradeLevel } from "@prisma/client";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { decodeLevel, encodeLevels, gradeAmountFields, gradeComponentId, resolveSalaryGrade } from "./salary-grade-rules";
import { CreateSalaryGradeDto, UpdateSalaryGradeDto } from "./salary-grades.dto";
import { EditSalaryProfilesDto } from "./salary-profile-edit.dto";

const pii = new PiiCipherService(new ConfigService({ PII_ENCRYPTION_KEY: "unit-test-only", PII_INDEX_KEY: "unit-index" }));
const fixed = { level: 1, months: 0, amount: 1820164 };
const range = { level: 2, months: 24, min: 0, max: 2000000 };
const grade = {
  code: "QA-04", name: "Thử", positionIds: ["job"], status: "active", kind: "fixed", editable: false, levels: [fixed]
};
const row = (level: object) => ({ amount: null, min: null, max: null, ...level }) as SalaryGradeLevel;
const employee = { salaryForm: "grade", positionId: "job" };
const base = { componentId: "basic", amount: fixed.amount };
const selected = { ...base, gradeId: "qa-grade", gradeLevel: 1 };
const draft = { effectiveFrom: "2026-12-19", lines: [selected] };

function context(kind = "fixed", editable = false) {
  const levels = encodeLevels(kind, kind === "fixed" ? [fixed] : [range], pii).map(row);
  const findFirst = jest.fn().mockResolvedValue({ ...grade, id: "qa-grade", kind, editable, levels });
  const findMany = jest.fn().mockResolvedValue([{ id: "cb", code: "CB" }, { id: "basic", code: "basic" }]);
  const db = { salaryGrade: { findFirst }, salaryComponent: { findMany }, $queryRaw: jest.fn() };
  return { tx: db as unknown as Prisma.TransactionClient, findFirst, findMany };
}

describe("HR-04 salary grade catalogue", () => {
  it("only accepts complete nested levels, real step numbers, integer VND and unique positions", () => {
    const errors = (data: object) => validateSync(plainToInstance(CreateSalaryGradeDto, { ...grade, ...data }), { whitelist: true });
    expect(errors({})).toEqual([]);
    for (const change of [
      { code: "   " }, { name: "   " }, { positionIds: [] }, { positionIds: ["p", "p"] },
      { levels: [] }, { levels: [[fixed]] }, { levels: [{ ...fixed, level: 0 }] },
      { levels: [{ ...fixed, months: -1 }] }, { levels: [{ ...fixed, amount: 4.3 }] },
      { levels: [{ ...fixed, amount: -1 }] }, { levels: [{ ...fixed, amount: 1000000000000 }] },
      { levels: [{ ...fixed, amount: null }] }, { kind: "none" }, { editable: "false" }
    ]) expect(errors(change).length).toBeGreaterThan(0);
    const updatedAt = "2026-12-19T15:00:00.000Z";
    expect(validateSync(plainToInstance(UpdateSalaryGradeDto, { status: "archived", updatedAt }))).toEqual([]);
    expect(validateSync(plainToInstance(UpdateSalaryGradeDto, { status: null, updatedAt }))).not.toEqual([]);
    expect(validateSync(plainToInstance(UpdateSalaryGradeDto, { ...grade }))).not.toEqual([]);
  });

  it("rejects incompatible fixed and ranged levels, duplicate steps and inverted bounds", () => {
    for (const levels of [[fixed, fixed], [range], [{ ...fixed, min: 0 }], [{ ...fixed, amount: undefined }]]) {
      expect(() => encodeLevels("fixed", levels, pii)).toThrow(BadRequestException);
    }
    for (const levels of [[fixed], [{ ...range, max: undefined }], [{ ...range, min: 2500000 }]]) {
      expect(() => encodeLevels("range", levels, pii)).toThrow(BadRequestException);
    }
  });

  it("encrypts all amounts including zero with independent field contexts", () => {
    const flat = row(encodeLevels("fixed", [fixed], pii)[0]);
    const bounds = row(encodeLevels("range", [range], pii)[0]);
    for (const value of [flat.amount, bounds.min, bounds.max]) expect(value).toMatch(/^pii:v1:/);
    expect(decodeLevel(flat, pii)).toEqual(fixed);
    expect(decodeLevel(bounds, pii)).toEqual(range);
    expect(() => pii.decryptAmount(bounds.min!, gradeAmountFields.max)).toThrow();
  });

  it("resolves active gross only, including case-insensitive Trial codes", async () => {
    const { tx, findMany } = context();
    expect(await gradeComponentId(tx)).toBe("basic");
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { kind: "salary", status: "active", code: { in: ["basic", "cb", "salary_type_cb"], mode: "insensitive" } }
    }));
    findMany.mockResolvedValue([{ id: "cb", code: "CB" }]);
    expect(await gradeComponentId(tx)).toBe("cb");
    findMany.mockResolvedValue([]);
    expect(await gradeComponentId(tx)).toBeNull();
  });
});

describe("HR-04 salary grade binding", () => {
  it("accepts a paired grade id and number only on the special edit DTO", () => {
    const errors = (line: object) => validateSync(plainToInstance(EditSalaryProfilesDto, {
      expectedVersions: [], retireIds: [], groups: [{ ...draft, lines: [line] }]
    }), { whitelist: true });
    expect(errors(base)).toEqual([]);
    expect(errors(selected)).toEqual([]);
    for (const value of [{ ...base, gradeId: "g" }, { ...base, gradeLevel: 1 }, { ...selected, gradeLevel: 0 }, { ...selected, gradeId: [] }]) {
      expect(errors(value)).not.toEqual([]);
    }
  });

  it("uses the employee position and active catalogue, checking both step and gross", async () => {
    const { tx, findFirst } = context();
    const result = await resolveSalaryGrade(tx, pii, employee, draft);
    expect(result).toEqual({ componentId: "basic", snapshot: {
      gradeName: "Thử", gradeCode: "QA-04", gradeId: "qa-grade", gradeLevel: 1, gradePositionId: "job"
    } });
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: "qa-grade", status: "active", positions: { some: { positionId: "job", position: { status: "active" } } } },
      select: expect.objectContaining({ levels: { where: { level: 1 } } })
    });
    for (const lines of [[{ ...selected, componentId: "allowance" }], [selected, selected], [selected, base]]) {
      await expect(resolveSalaryGrade(tx, pii, employee, { ...draft, lines })).rejects.toThrow(BadRequestException);
    }
    findFirst.mockResolvedValue(null);
    await expect(resolveSalaryGrade(tx, pii, employee, draft)).rejects.toThrow(ConflictException);
    await expect(resolveSalaryGrade(tx, pii, { ...employee, salaryForm: "fixed" }, draft)).rejects.toThrow(ConflictException);
    await expect(resolveSalaryGrade(tx, pii, { ...employee, positionId: null }, draft)).rejects.toThrow(ConflictException);
  });

  it("distinguishes editable gross from a locked amount and enforces range endpoints", async () => {
    const change = (amount: number, gradeLevel = 1) => ({ ...draft, lines: [{ ...selected, amount, gradeLevel }] });
    await expect(resolveSalaryGrade(context().tx, pii, employee, change(0))).rejects.toThrow(ConflictException);
    await expect(resolveSalaryGrade(context("fixed", true).tx, pii, employee, change(0))).resolves.toBeDefined();
    const lockedRange = context("range", false).tx;
    await expect(resolveSalaryGrade(lockedRange, pii, employee, change(0, 2))).resolves.toBeDefined();
    await expect(resolveSalaryGrade(lockedRange, pii, employee, change(1, 2))).rejects.toThrow(ConflictException);
    const { tx } = context("range", true);
    for (const amount of [0, 2000000]) await expect(resolveSalaryGrade(tx, pii, employee, change(amount, 2))).resolves.toBeDefined();
    await expect(resolveSalaryGrade(tx, pii, employee, change(2000001, 2))).rejects.toThrow(BadRequestException);
  });

  it("requires a grade for a new gross when configured, but permits a manual fallback otherwise", async () => {
    const { tx, findFirst } = context();
    const manual = { ...draft, lines: [base] };
    await expect(resolveSalaryGrade(tx, pii, employee, manual)).rejects.toThrow(BadRequestException);
    findFirst.mockResolvedValue(null);
    await expect(resolveSalaryGrade(tx, pii, employee, manual)).resolves.toBeUndefined();
    await expect(resolveSalaryGrade(tx, pii, employee, { ...draft, lines: [{ ...base, componentId: "lunch" }] })).resolves.toBeUndefined();
  });

  it("keeps the old name and amount when editing another field, but revalidates a moved date", async () => {
    const { tx, findFirst } = context();
    findFirst.mockResolvedValue(null);
    const original = { effectiveFrom: new Date(draft.effectiveFrom), lines: [{
      ...selected, gradeName: "Cũ", gradeCode: "C", gradePositionId: "previous",
      amount: pii.encryptAmount(base.amount, { table: "SalaryProfileLine", column: "amount" })
    }] };
    const existing = await resolveSalaryGrade(tx, pii, employee, draft, original);
    expect(existing?.snapshot).toMatchObject({ gradeName: "Cũ", gradePositionId: "previous" });
    expect(findFirst).not.toHaveBeenCalled();
    const duplicate = { ...draft, lines: [selected, { ...base, componentId: "cb" }] };
    await expect(resolveSalaryGrade(tx, pii, employee, duplicate, original)).rejects.toThrow(BadRequestException);
    await expect(resolveSalaryGrade(tx, pii, employee, { ...draft, effectiveFrom: "2026-12-20" }, original)).rejects.toThrow(ConflictException);
  });
});

describe("HR-04 salary grade coefficients", () => {
  const step = { level: 1, months: 12, coefficient: 1.75 };

  it("computes before encryption and returns a rounded VND amount and original coefficient", () => {
    const derived = row(encodeLevels("coefficient", [step], pii, 2000002)[0]);
    expect(derived.amount).toMatch(/^pii:v1:/);
    expect(decodeLevel(derived, pii)).toEqual({ ...step, amount: 3500004 });
    const half = row(encodeLevels("coefficient", [{ ...step, coefficient: 1.005 }], pii, 2000100)[0]);
    expect(decodeLevel(half, pii).amount).toBe(2010101);
    const tiny = row(encodeLevels("coefficient", [{ ...step, coefficient: 0.000001 }], pii, 1000000)[0]);
    expect(decodeLevel(tiny, pii)).toMatchObject({ amount: 1, coefficient: 0.000001 });
    const max = row(encodeLevels("coefficient", [{ ...step, coefficient: 999999.999999 }], pii, 1000000)[0]);
    expect(decodeLevel(max, pii)).toMatchObject({ amount: 999999999999 });
  });

  it("rejects invalid scale bases, excess precision, overflow and altered derived amounts", () => {
    for (const base of [undefined, -1, 0, 1.5, 1000000000000, 999999999999]) {
      expect(() => encodeLevels("coefficient", [step], pii, base)).toThrow(BadRequestException);
    }
    for (const coefficient of [undefined, -1, 0, 0.0000001, 1.0000001, 1000000, Infinity, NaN]) {
      expect(() => encodeLevels("coefficient", [{ ...step, coefficient }], pii, 1000)).toThrow(BadRequestException);
    }
    expect(() => encodeLevels("coefficient", [{ ...step, amount: 1 }], pii, 1000)).toThrow(BadRequestException);
    expect(() => encodeLevels("coefficient", [{ ...step, min: 0 }], pii, 1000)).toThrow(BadRequestException);
    expect(() => encodeLevels("fixed", [{ ...step, amount: 100 }], pii)).toThrow(BadRequestException);
    expect(() => encodeLevels("range", [{ ...step, min: 0, max: 10 }], pii)).toThrow(BadRequestException);
  });

  it("locks computed amounts unless HR explicitly configured editable", async () => {
    const { tx, findFirst } = context();
    const coefficient = { ...grade, id: "qa-grade", kind: "coefficient", levels: encodeLevels("coefficient", [step], pii, 2000000).map(row) };
    findFirst.mockResolvedValue(coefficient);
    const matching = { ...draft, lines: [{ ...selected, amount: 3500000 }] };
    await expect(resolveSalaryGrade(tx, pii, employee, matching)).resolves.toBeDefined();
    await expect(resolveSalaryGrade(tx, pii, employee, draft)).rejects.toThrow(ConflictException);
    findFirst.mockResolvedValue({ ...coefficient, editable: true });
    await expect(resolveSalaryGrade(tx, pii, employee, draft)).resolves.toBeDefined();
  });
});
