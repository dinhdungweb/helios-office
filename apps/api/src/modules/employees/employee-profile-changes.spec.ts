import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { UpdateEmployeeDto } from "./employees.dto";
import { EmployeesService } from "./employees.service";
import { projectEditableProfileData } from "./employee-profile-changes";

it("projects only editable scalars and row fields, including the legacy last onboarding checkbox", () => {
  expect(projectEditableProfileData({
    gender: "female", email: "pii:old", personalEmail: { value: "secret" }, customField: "secret",
    height: 170, taxCode: "secret", onboardingItem22: "on", onboardingItem23: true, onboardingItem1: false,
    partyHistory: [{ cardNumber: "QA", type: "pii:legacy", identityNumber: "secret" }, null],
    relatedObjects: [{ kind: "employee", targetId: "qa-1", salary: "secret" }, { data: "secret" }]
  })).toEqual({
    gender: "female", height: "170", onboardingItem22: true, onboardingItem1: false,
    partyHistory: [{ cardNumber: "QA" }], relatedObjects: [{ kind: "employee", targetId: "qa-1" }]
  });
});

function setup() {
  const before = {
    id: "employee", departmentId: "dept", department: { name: "QA" },
    title: "Manual title", positionId: "position", jobTitleId: null,
    fullName: "QA", status: "active", startDate: new Date("2023-01-01"), contracts: [],
    profileData: { phone: "old", currentAddress: "stale" }
  };
  const current = {
    departmentId: before.departmentId,
    profileData: {
      phone: "old", currentAddress: "concurrent change", unknown: { retained: true },
      compensationUnreadable: "pii:legacy", note: "old note", onboardingItem22: true
    }
  };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([current]),
    employee: {
      update: jest.fn().mockImplementation(({ data }) => ({ ...before, profileData: data.profileData })),
      count: jest.fn().mockResolvedValue(1)
    },
    workflowRunTask: { count: jest.fn().mockResolvedValue(1) },
    auditLog: { create: jest.fn() }
  };
  const commit = jest.fn();
  const prisma = {
    employee: { findUnique: jest.fn().mockResolvedValue(before) },
    auditLog: { create: jest.fn() },
    jobPosition: { findUnique: jest.fn().mockResolvedValue({ id: "position", name: "Catalog title", status: "active" }) },
    $transaction: jest.fn(async (work: (db: typeof tx) => Promise<unknown>) => {
      const result = await work(tx);
      commit();
      return result;
    })
  };
  const scope = {
    assertEmployeeInScope: jest.fn(), resolve: jest.fn(),
    employeeWhere: jest.fn().mockReturnValue({ departmentId: "dept" })
  };
  const fields = { saveValues: jest.fn() };
  const empty = {} as never;
  const service = new EmployeesService(prisma as never, empty, empty, empty, scope as never,
    { contextFields: () => ({}) } as never, empty, empty, empty, fields as never);
  const patch = (dto: UpdateEmployeeDto) => service.updateEmployee(before.id, dto, "editor", undefined, { account: { employeeId: "editor" } } as never);
  return { patch, tx, prisma, current, commit, scope, fields };
}

it("keeps the manual title and job links when only the employee name changes", async () => {
  const { patch, tx, prisma } = setup();
  await patch({ fullName: "QA edited" });
  expect(prisma.jobPosition.findUnique).not.toHaveBeenCalled();
  const { data } = tx.employee.update.mock.calls[0][0];
  expect(data.fullName).toBe("QA edited");
  expect(data.title).toBeUndefined();
  expect(data.positionId).toBeUndefined();
  expect(data.jobTitleId).toBeUndefined();
});

it("keeps other keys from the current locked row, preserves protected data and audits only field names", async () => {
  const { patch, tx, current, commit } = setup();
  const profileChanges = {
    phone: " 0901234567 ", onboardingItem22: false, note: null, birthDate: "1992-02-29",
    partyHistory: [{ cardNumber: "QATEST", fromDate: "2022-01-21" }],
    relatedObjects: [{ kind: "manager" }, { kind: "task", targetId: "qa-task" }]
  };
  const dto = plainToInstance(UpdateEmployeeDto, { profileChanges });
  expect(validateSync(dto, { whitelist: true, forbidNonWhitelisted: true })).toEqual([]);
  const response = await patch(dto);
  expect(tx.$queryRaw.mock.calls[0][0].join("")).toContain("FOR UPDATE");
  const data = tx.employee.update.mock.calls[0][0].data;
  expect(data.title).toBeUndefined();
  expect(data.profileData).toEqual({ ...current.profileData, ...profileChanges, note: undefined, phone: "0901234567" });
  expect(data.profileData).not.toHaveProperty("note");
  expect(response.profileData).not.toHaveProperty("compensationUnreadable");
  expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
  const audit = tx.auditLog.create.mock.calls[0][0].data;
  expect(audit.afterValue.profileData.fields).toEqual(Object.keys(profileChanges));
  expect(JSON.stringify(audit)).not.toMatch(/0901234567|QATEST|1992-02-29|pii:|old note/);
  expect(commit).toHaveBeenCalledTimes(1);
});

it("combines edits with HR-35 in the same transaction, including clearing all repeated rows", async () => {
  const { patch, tx, current, fields, commit } = setup();
  tx.$queryRaw.mockResolvedValueOnce([{ ...current, profileData: null }]);
  tx.auditLog.create.mockRejectedValueOnce(new Error("audit failed"));
  await expect(patch({ profileChanges: { partyHistory: [], relatedObjects: [], height: "170" }, customFields: { values: [] } }))
    .rejects.toThrow("audit failed");
  expect(fields.saveValues.mock.calls[0][3].tx).toBe(tx);
  expect(tx.employee.update.mock.calls[0][0].data.profileData).toEqual({ partyHistory: [], relatedObjects: [], height: "170" });
  expect(commit).not.toHaveBeenCalled();
});

it("refuses invalid envelopes, protected fields, unrecognised rows, invalid dates and ambiguous replacements", async () => {
  const { patch, prisma } = setup();
  for (const profileChanges of [null, [], "x"]) {
    expect(validateSync(plainToInstance(UpdateEmployeeDto, { profileChanges })).map(e => e.property)).toContain("profileChanges");
  }
  for (const profileChanges of [
    {}, { taxCode: null }, { identityNumber: "1" }, { bankAccountNumber: "2" }, { compensationAmount: "1" },
    { _migratedAt: null }, { customFields: [] }, { onboardingItem23: false }, { onboardingItem1: "false" },
    { note: "pii:spoof" }, { email: "no" }, { birthDate: "1991-02-29" }, { gender: { nested: true } },
    { partyHistory: [{ fromDate: "2025-01-01", toDate: "2024-01-01" }] },
    { partyHistory: [{ identityNumber: "test" }] }, { relatedObjects: [{ kind: "admin" }] }, { relatedObjects: [{ kind: "task" }] },
    { relatedObjects: [{ kind: "task", targetId: "../other" }] }, JSON.parse('{"__proto__":{"foo":true}}')
  ]) {
    await expect(patch({ profileChanges })).rejects.toThrow(BadRequestException);
  }
  await expect(patch({ profileData: {}, profileChanges: { gender: "female" } })).rejects.toThrow(BadRequestException);
  expect(prisma.$transaction).not.toHaveBeenCalled();
});

it("requires employee scope and aborts on concurrent department changes or an encrypted legacy value", async () => {
  const { patch, scope, tx, prisma, current } = setup();
  const change = { profileChanges: { phone: "0901234567" } };
  scope.assertEmployeeInScope.mockRejectedValueOnce(new ForbiddenException());
  await expect(patch(change)).rejects.toThrow(ForbiddenException);
  expect(prisma.$transaction).not.toHaveBeenCalled();
  for (const locked of [{ ...current, departmentId: "other" }, { ...current, profileData: { phone: "pii:existing" } }]) {
    tx.$queryRaw.mockResolvedValueOnce([locked]);
    await expect(patch(change)).rejects.toThrow(ConflictException);
  }
  expect(tx.employee.update).not.toHaveBeenCalled();
});

it("keeps an unknown nested legacy field when editing other keys and prevents replacing its containing group", async () => {
  const { patch, tx, current } = setup();
  const partyHistory = [{ type: "Đảng viên chính thức", hidden: "pii:old" }];
  tx.$queryRaw.mockResolvedValue([{ ...current, profileData: { partyHistory } }]);
  const response = await patch({ profileChanges: { note: "QA" } });
  expect(response.profileData).toEqual({ partyHistory: [{ type: "Đảng viên chính thức" }], note: "QA" });
  expect(tx.employee.update.mock.calls[0][0].data.profileData).toEqual({ partyHistory, note: "QA" });
  await expect(patch({ profileChanges: { partyHistory: [] } })).rejects.toThrow(ConflictException);
  expect(tx.employee.update).toHaveBeenCalledTimes(1);
});

it("checks new employee and workflow task IDs in picker scope without revalidating retained targets", async () => {
  const { patch, tx, current } = setup();
  const retained = { kind: "employee", targetId: "former" };
  const relatedObjects = [retained, { kind: "employee", targetId: "added" }, { kind: "task", targetId: "task" }];
  tx.$queryRaw.mockResolvedValue([{ ...current, profileData: { relatedObjects: [retained] } }]);
  tx.employee.count.mockResolvedValueOnce(0);
  await expect(patch({ profileChanges: { relatedObjects } })).rejects.toThrow(BadRequestException);
  expect(tx.employee.count.mock.calls[0][0].where.AND).toEqual([
    { departmentId: "dept" }, { id: { in: ["added"] }, status: "active" }
  ]);
  tx.workflowRunTask.count.mockResolvedValueOnce(0);
  await expect(patch({ profileChanges: { relatedObjects } })).rejects.toThrow(BadRequestException);
  expect(tx.workflowRunTask.count.mock.calls[0][0].where).toMatchObject({
    id: { in: ["task"] }, run: { OR: expect.arrayContaining([{ createdById: "editor" }]) }
  });
  expect(tx.employee.update).not.toHaveBeenCalled();
  await patch({ profileChanges: { relatedObjects } });
  expect(tx.employee.update.mock.calls[0][0].data.profileData.relatedObjects).toEqual(relatedObjects);
});
