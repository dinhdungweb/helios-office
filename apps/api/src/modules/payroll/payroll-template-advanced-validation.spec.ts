import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { PayrollTemplateDefaultsDto } from "./payroll-template-configuration";

const base = { keyword: "QA", source: "manual", departmentIds: [], positionIds: [], managerIds: [], followerIds: [], showPayslip: true, description: "" };
const errors = async (extra: object) => validate(plainToInstance(PayrollTemplateDefaultsDto, { ...base, ...extra }), { whitelist: true, forbidNonWhitelisted: true });

it("validates nested schedules instead of silently accepting invalid days or extra properties", async () => {
  expect(await errors({ autoCreate: { mode: "day", month: "previous", day: 31 } })).toHaveLength(0);
  for (const autoCreate of [{ mode: "day", month: "previous" }, { mode: "day", month: "current", day: 0 },
    { mode: "day", month: "current", day: 32 }, { mode: "day", month: "current", day: 1.5 },
    { mode: "daily", month: "current" }, { mode: "none", month: "current", adminRole: "system_admin" }]) {
    expect((await errors({ autoCreate })).length).toBeGreaterThan(0);
  }
});

it("validates mixed subjects, scopes and duplicate assignments", async () => {
  const subject = { type: "employee", id: "emp-qa" };
  expect(await errors({ viewerRules: [{ scope: "department", subjects: [subject, { type: "department", id: "emp-qa" }] }] })).toHaveLength(0);
  for (const viewerRules of [[{ scope: "global", subjects: [subject] }], [{ scope: "all", subjects: [subject, subject] }],
    [{ scope: "all", subjects: [{ type: "admin", id: "x" }] }], [{ scope: "all", subjects: [{ type: "employee", id: " " }] }],
    [{ scope: "all", subjects: [null] }], [{ scope: "all", subjects: [] }, ...Array.from({ length: 30 }, () => ({ scope: "all", subjects: [] }))]]) {
    expect((await errors({ viewerRules })).length).toBeGreaterThan(0);
  }
});
