import { ConfigService } from "@nestjs/config";
import type { Request } from "@prisma/client";
import type { AuthenticatedUser } from "../../modules/auth/auth.types";
import { PROFILE_CHANGE_CIPHER, ProfileChangeHandler } from "../../modules/employees/profile-change.handler";
import { DECISION_AMOUNT, PersonnelDecisionHandler } from "../../modules/personnel-decisions/personnel-decision.handler";
import { PersonnelDecisionsService } from "../../modules/personnel-decisions/personnel-decisions.service";
import { PiiCipherService } from "./pii-cipher.service";

const actor = { account: { id: "auditor", employeeId: "hr" } } as AuthenticatedUser;
const pii = new PiiCipherService(new ConfigService({ PII_ENCRYPTION_KEY: "request-test-key", PII_INDEX_KEY: "request-test-index" }));

it("only decrypts a visible sensitive profile change, and audits a third-party read without values", async () => {
  const write = jest.fn();
  const access = jest.fn().mockResolvedValueOnce({ isSelf: false, canViewSensitive: false })
    .mockResolvedValueOnce({ isSelf: false, canViewSensitive: true })
    .mockResolvedValueOnce({ isSelf: true, canViewSensitive: true });
  const handler = new ProfileChangeHandler({} as never, pii, { contextFields: () => ({ actorAccountId: "auditor" }) } as never,
    { auditLog: { create: write } } as never, { access } as never, {} as never);
  const req = { id: "req", requesterId: "staff", payload: { field: "taxCode", sealed: "unreadable" } } as unknown as Request;
  expect((await handler.present(req, actor)).payload).toEqual({ label: "Mã số thuế", restricted: true });
  expect(write).not.toHaveBeenCalled();
  const change = { before: "9000000011", value: "9000000012", reason: "Fixture" };
  req.payload = { field: "taxCode", sealed: pii.encrypt(JSON.stringify(change), PROFILE_CHANGE_CIPHER) };
  expect((await handler.present(req, actor)).payload).toMatchObject({ before: change.before, proposed: change.value });
  await handler.present(req, actor);
  expect(write).toHaveBeenCalledTimes(1);
  expect(write).toHaveBeenCalledWith({ data: {
    action: "employee_sensitive.view", actorAccountId: "auditor", actorId: "hr", entityType: "Employee",
    entityId: "staff", afterValue: { requestId: "req", field: "taxCode" }
  } });
});

it("keeps salary labels in the approval request and reserves amounts for the audited decision detail", async () => {
  const amount = pii.encryptAmount(15000000, DECISION_AMOUNT);
  const row = {
    id: "decision", code: "DEC-1", title: "Lương", status: "approved", createdAt: new Date(),
    requesterId: "hr", requester: { fullName: "HR" }, steps: [],
    payload: { items: [{
      employeeId: "staff", before: { department: null }, after: { department: null },
      salary: { lines: [{ componentId: "base", name: "Lương", amount }], insuranceSalary: amount }
    }] }
  };
  const handler = new PersonnelDecisionHandler({} as never, pii, {} as never);
  const approval = await handler.present(row as unknown as Request);
  expect(approval.payload.items[0].salary).toEqual({ lines: [{ componentId: "base", name: "Lương" }] });

  const write = jest.fn();
  const grantsFor = jest.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{ key: "permission.salary.view" }]);
  const service = new PersonnelDecisionsService({
    request: { findFirst: async () => row },
    employee: { findUnique: async () => ({ id: "staff", departmentId: "hr" }) },
    auditLog: { createMany: write }
  } as never, { grantsFor, resolve: async () => ({ level: "company" }) } as never,
  {} as never, handler, {} as never, pii, { contextFields: () => ({ actorAccountId: "auditor" }) } as never);
  expect((await service.detail(actor, row.id)).items[0].salary).toMatchObject({ hidden: true, lines: [{ amount: null }] });
  expect(write).not.toHaveBeenCalled();
  expect((await service.detail(actor, row.id)).items[0].salary).toMatchObject({ hidden: false, lines: [{ amount: 15000000 }] });
  expect(write).toHaveBeenCalledWith({ data: [{
    actorAccountId: "auditor", actorId: "hr", action: "salary.view", entityType: "Employee",
    entityId: "staff", afterValue: { requestId: "decision" }
  }] });
});

it("only offers cancellation before a personnel decision is applied", async () => {
  const handler = new PersonnelDecisionHandler({} as never, pii, {} as never);
  const before = { payload: { items: [], appliedAt: null } } as unknown as Request;
  const after = { payload: { items: [], appliedAt: "2026-12-01T00:00:00Z" } } as unknown as Request;
  expect((await handler.present(before)).canCancel).toBe(true);
  expect((await handler.present(after)).canCancel).toBe(false);
});
