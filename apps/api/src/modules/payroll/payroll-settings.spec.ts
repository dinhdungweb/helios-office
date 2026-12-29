import { suggestPayrollTemplateCode, type PayrollCodePolicy } from "./payroll-settings";
import type { AuthenticatedUser } from "../auth/auth.types";

const user: AuthenticatedUser = { sub: "admin", roles: [], claims: {}, account: null };
const policy = (pattern: string): PayrollCodePolicy => ({ pattern, next: 7, allowManual: true });
const db = (used: string[]) => ({
  adminSetting: { upsert: jest.fn() }, payrollTemplate: { findUnique: jest.fn(async ({ where }) => used.includes(where.code) ? { id: "x" } : null) }
});

it("PY-03 suggests the next free template code without moving the counter", async () => {
  const tx = db(["BL_0007"]);
  await expect(suggestPayrollTemplateCode(tx as never, user, policy("BL_{count,4}"))).resolves.toBe("BL_0008");
  expect(tx.adminSetting.upsert).not.toHaveBeenCalled();
});

it("PY-03 suggests nothing when the creator has no data for the pattern", async () => {
  await expect(suggestPayrollTemplateCode(db([]) as never, user, policy("BL_{user_company_code}"))).resolves.toBeNull();
});
