import { parseCells } from "./profile-import-cells";
import { standardFields, otherFields, otherGroups, labels } from "./profile-import-fields";
import { relatedRecords } from "./profile-import-related";
import { salaryPeriods } from "./profile-import-terms";
import { displayImportValue } from "./profile-import-plan";
import { importRights, checkRights } from "./profile-import-writer";

describe("HR-41 import hồ sơ", () => {
  it("separates Trial fields with matching labels and preserves the two required keys", () => {
    expect(standardFields).toHaveLength(110);
    expect(Object.keys(otherGroups)).toHaveLength(8);
    expect(labels.size).toBe(standardFields.length + otherFields.length);
    expect(standardFields.filter((f) => f.required).map((f) => f.key)).toEqual(["code", "fullName"]);
    expect(standardFields.filter((f) => f.label === "Trình độ học vấn").map((f) => f.key)).toEqual([
      "trainingLevel",
      "degrees",
    ]);
  });
  it("keeps unmapped and empty values out of the patch", () => {
    expect(
      parseCells({
        fullName: "Name",
        gender: "Nữ",
        birthDate: new Date("2024-02-29"),
        salaryForm: "Lương thường",
        note: " ",
        email: null,
        unknown: "text",
        "custom:abc": "a",
        onboardingDate22: "2/3/2025",
      }),
    ).toEqual({
      gender: "female",
      birthDate: "2024-02-29",
      salaryForm: "fixed",
      onboardingDate22: "2025-03-02",
      onboardingItem22: "Có",
    });
  });
  it.each([
    ["birthDate", "29/02/2023"],
    ["email", "not-an-email"],
    ["isDigitalContract", "??"],
    ["gender", "none"],
    ["birthCount", "1.5"],
    ["salaryForm", "xxx"],
    ["other:receive:item", "Không rõ"],
    ["identityNumber", "-"],
    ["status", "invalid"],
  ])("rejects invalid %s", (key, raw) => expect(() => parseCells({ [key]: raw })).toThrow());
  it("refuses contradictory receipts", () => {
    expect(() => parseCells({ onboardingItem1: "Không", "other:receive:item": "Ảnh cá nhân" })).toThrow(/mâu thuẫn/);
    expect(() => parseCells({ onboardingItem22: "Không", onboardingDate22: "01/01/2026" })).toThrow();
  });
  it("parses multiple relatives, education and certificate dates", () => {
    const { input } = relatedRecords(
      {
        family: "Họ tên: QA 1\nMối quan hệ: Con\nNăm sinh: 2020\n\nHọ tên: QA 2\nMối quan hệ: Mẹ",
        degrees: "Trình độ học vấn: Đại học\nTừ tháng: 9/2020",
        certificates: "Loại chứng chỉ: QA\nNgày hiệu lực: 27/11/2026",
      },
      "QA",
    );
    expect(input.relatives?.map((r) => r.relation)).toEqual(["child", "mother"]);
    expect(input.qualifications?.map((q) => q.fromDate)).toEqual(["2020-09-01", "2026-11-27"]);
    expect(() => relatedRecords({ family: "Họ tên: QA\nHọ tên: QB" }, "QA")).toThrow();
    expect(() => relatedRecords({ "other:bank:accountNumber": "001" }, "QA")).toThrow();
  });
  it("matches components and rejects repeated salary periods", () => {
    const catalog = [
      { id: "a", name: "Base", code: "basic", kind: "salary" },
      { id: "b", name: "Meal", code: "meal", kind: "allowance" },
    ];
    const block =
      "Từ ngày: 01/12/2026\nLương\n-Hình thức: Base\n-personnel.profile.field.salaryallowances.salaries.step_id: G/1\n-Số tiền: 8.000.000\nPhụ cấp\n-Loại: meal\n-Số tiền: 100000";
    const [period] = salaryPeriods(block, catalog, "2026-11-01");
    expect(period.step).toBe("G/1");
    expect(period.lines.map((l) => l.amount)).toEqual([8000000, 100000]);
    expect(() => salaryPeriods(block + "\n\n" + block, catalog, "2026-11-01")).toThrow(/lặp/);
  });
  it.each(["salaryForm", "salaryAllowances", "contractType", "contractCode"])(
    "rejects unauthorized %s",
    async (field) => {
      const scopes = { resolve: async () => ({ level: "company" }), grantsFor: async () => [] };
      await expect(importRights(scopes as never, { account: { id: "qa" } } as never, [field])).rejects.toThrow(/quyền/);
    },
  );
  it("checks both current and previous department grants", () => {
    const scopes = { departmentInScope: (s: { allowed: boolean }) => s.allowed };
    const rights = (allowed: boolean) => ({ sensitive: { allowed } });
    for (const [old, current] of [
      [true, false],
      [false, true],
    ])
      expect(() =>
        checkRights(
          scopes as never,
          rights(current) as never,
          { options: { profileRights: rights(old) } } as never,
          "id",
        ),
      ).toThrow();
  });
  it("redacts sensitive values even on previous-value previews", () => {
    for (const k of [
      "identityNumber",
      "passportNumber",
      "taxCode",
      "other:bank:accountNumber",
      "family",
      "salaryAllowances",
      "other:visa:number",
    ])
      expect(displayImportValue(k, "00123456")).not.toContain("00123456");
    expect(displayImportValue("onboardingItem22", true)).toBe("Có");
  });
});
