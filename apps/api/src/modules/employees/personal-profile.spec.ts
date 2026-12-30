import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomUUID } from "node:crypto";
import type { Request } from "@prisma/client";
import type { AuthenticatedUser } from "../auth/auth.types";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { EmployeeDocumentFilePolicy } from "./employee-document-file.policy";
import { PersonalProfileController } from "./personal-profile.controller";
import { PersonalOverviewService, workPerformance, profileFigures } from "./personal-overview.service";
import { ProfileChangeHandler } from "./profile-change.handler";
import {
  applyRecord,
  checkEducationFile,
  currentRecord,
  describeRecord,
  validateProfileRecord,
} from "./profile-record-change";
const pii = new PiiCipherService(
  new ConfigService({ PII_ENCRYPTION_KEY: "test-profile-record-qa", PII_INDEX_KEY: "test-profile-index-qa" }),
);
const user = {
  account: { id: "account", employeeId: "staff", adminRole: "user", effectivePermissionKeys: [] },
} as unknown as AuthenticatedUser;

describe("HR-27 personal data scope", () => {
  it("allows a self upload, not uploads for others or deletion of HR files", async () => {
    const service = new EmployeeDocumentFilePolicy({} as never, {} as never);
    const owner = { ownerType: "Employee", ownerId: "staff" };
    expect(await service.canUpload(user, owner)).toBe(true);
    expect(await service.canUpload(user, { ...owner, ownerId: "other" })).toBe(false);
    expect(await service.canUpload(user, { ...owner, ownerType: "Request" })).toBe(false);
    expect(await service.canDelete(user, owner as never)).toBe(false);
  });
  it("attaches only a ready file of the logged-in employee and fixes the destination", async () => {
    const fileId = randomUUID();
    const findFirst = jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: fileId });
    const attachDocument = jest.fn();
    const api = new PersonalProfileController(
      { storedFile: { findFirst } } as never,
      {} as never,
      {} as never,
      { attachDocument } as never,
      {} as never,
      {} as never,
      {} as never,
    );
    await expect(api.attach(user, { fileId })).rejects.toBeInstanceOf(BadRequestException);
    expect(attachDocument).not.toHaveBeenCalled();
    await api.attach(user, { fileId });
    expect(findFirst.mock.calls[0][0].where).toEqual({
      id: fileId,
      ownerId: "staff",
      uploadedById: "account",
      ownerType: "Employee",
      purpose: "employee_document",
      status: "ready",
      deletedAt: null,
    });
    expect(attachDocument).toHaveBeenCalledWith(
      "staff",
      { fileId, fieldName: "personalAttachment" },
      "staff",
      expect.objectContaining({ level: "self" }),
    );
  });
  it("scopes insurance and pending decisions to the requester and never returns sealed payloads", async () => {
    const list = jest
      .fn()
      .mockResolvedValue([
        {
          id: "test",
          requester: { fullName: "QA" },
          status: "pending",
          round: 1,
          steps: [],
          payload: { sealed: "PRIVATE" },
        },
      ]);
    const movements = jest.fn();
    const api = new PersonalProfileController(
      { request: { count: async () => 1, findMany: list }, insuranceMovement: { findMany: movements } } as never,
      {} as never,
      {} as never,
      {} as never,
      { present: async () => ({ payload: { label: "Tên", before: "QA", proposed: "QA2" } }) } as never,
      {} as never,
      {} as never,
    );
    expect(() => api.insurance({} as never)).toThrow(ForbiddenException);
    api.insurance(user);
    expect(movements.mock.calls[0][0].where).toEqual({ employeeId: "staff" });
    const rows = await api.history(user, { page: 2, status: "pending" });
    expect(list.mock.calls[0][0]).toMatchObject({
      where: { requesterId: "staff", status: "pending", type: "profile_change" },
      take: 20,
      skip: 20,
    });
    expect(rows.items[0].change).toMatchObject({ before: "QA", proposed: "QA2" });
    expect(JSON.stringify(rows)).not.toContain("PRIVATE");
  });
  it("preserves absence of amounts and distinguishes it from a saved zero", () => {
    const figures = profileFigures(
      [
        { id: "a", name: "Công ty nợ" },
        { id: "b", name: "Bạn nợ" },
        { id: "c", name: "Kỹ năng: Tư vấn" },
      ],
      [
        { fieldId: "a", version: 0, value: 800 },
        { fieldId: "b", version: 1, value: 0 },
        { fieldId: "c", version: 1, value: "3.5" },
      ],
    );
    expect(figures).toEqual({
      company: null,
      employee: 0,
      assets: null,
      sales: null,
      roi: null,
      skills: [{ name: "Tư vấn", score: 3.5 }],
    });
  });
  it("classifies work by local due date and completion time", () => {
    const dueAt = new Date("2026-12-02T06:00Z");
    const done = (s: string) => ({ dueAt, status: "done", finishedAt: new Date(s) });
    expect(
      workPerformance([
        done("2026-12-01T15:00Z"),
        done("2026-12-01T20:00Z"),
        done("2026-12-02T07:00Z"),
        { status: "doing", dueAt, finishedAt: null },
      ]),
    ).toEqual({ early: 1, onTime: 1, late: 1, unfinished: 1 });
  });
  it("omits unlocked dates and requests outside the personal viewing window", async () => {
    const now = jest.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-29T01:00Z"));
    const empty = { findMany: async () => [] };
    const dates = ["2026-10-25", "2026-11-23", "2026-12-01"].map((d) => new Date(d));
    try {
      const service = new PersonalOverviewService(
        {
          attendancePolicy: {
            findUniqueOrThrow: async () => ({ personalTimesheetMonths: 1, timezone: "Asia/Ho_Chi_Minh" }),
          },
          attendancePeriod: { findMany: async () => [{ month: "2026-11" }] },
          assetAssignment: empty,
          trainingEnrollment: empty,
          workflowRunTask: empty,
          attendanceDay: {
            findMany: async () =>
              dates.map((workDate) => ({ workDate, workUnits: 0.75, lateMinutes: 12, earlyMinutes: 0 })),
          },
          request: {
            findMany: async () => dates.map((fromDate) => ({ fromDate, type: "overtime", quantity: 2 })),
          },
        } as never,
        { values: async () => ({ fields: [], values: [] }) } as never,
      );
      const data = await service.load(user);
      expect(data.attendance).toEqual([{ date: "2026-11-23", units: 0.75, late: 12, early: 0 }]);
      expect(data.events).toEqual([{ date: "2026-11-23", type: "overtime", quantity: 2 }]);
    } finally {
      now.mockRestore();
    }
  });
});

describe("HR-28 proposed profile records", () => {
  it.each([
    ["education", { level: "Đại học", toDate: "2023-05-01", fromDate: "2024-05-01" }],
    ["education", { level: "Đại học", mode: "Từ xa; injected" }],
    ["education", { mode: "Từ xa" }],
    ["relative", { fullName: "ABC", relation: "child", birthDate: "2026-02-30" }],
    ["relative", { fullName: "ABC", relation: "child", isDependent: "false" }],
    ["nationalId", { number: "ABC123", employeeId: "other" }],
  ] as const)("validates %s record values and allowed keys", async (section, input) => {
    await expect(validateProfileRecord(section, JSON.stringify(input))).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
  it("limits lookup to the requester and the chosen record kind", async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    await expect(
      currentRecord({ employeeQualification: { findFirst } } as never, pii, "staff", "education", "other"),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(findFirst).toHaveBeenCalledWith({ where: { employeeId: "staff", id: "other", kind: "education" } });
  });
  it("keeps degree, training mode and unrelated notes separate", async () => {
    const update = jest.fn();
    const tx = {
      employeeQualification: {
        findFirstOrThrow: async () => ({ note: "Ghi chú cũ; Hình thức đào tạo: Tại chức" }),
        update,
      },
    };
    const input = JSON.stringify({ level: "Đại học", mode: "Từ xa", institution: "HOFF" });
    await applyRecord(tx as never, pii, "staff", "education", input, "degree");
    expect(update.mock.calls[0][0]).toMatchObject({
      where: { employeeId: "staff", id: "degree" },
      data: { name: "Đại học", level: "Đại học", note: "Ghi chú cũ; Hình thức đào tạo: Từ xa" },
    });
    expect(describeRecord("education", input)).toContain("Hình thức đào tạo: Từ xa");
  });
  it("refuses someone else's education file and preserves an existing attachment", async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const old = JSON.stringify({ attachmentFileId: randomUUID() });
    const next = JSON.stringify({ attachmentFileId: randomUUID() });
    await expect(
      checkEducationFile({ storedFile: { findFirst } } as never, "staff", "account", old, next),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(findFirst.mock.calls[0][0].where).toMatchObject({
      purpose: "employee_certificate",
      ownerId: "staff",
      status: "ready",
      uploadedById: "account",
    });
    expect(JSON.parse(await checkEducationFile({} as never, "staff", "account", old, "{}"))).toMatchObject(
      JSON.parse(old),
    );
  });
  it("seals the proposal, denies self approval and rejects an intervening HR edit", async () => {
    const employee = { id: "staff", userAccountId: "account", profileData: { heartRate: "74" } };
    const update = jest.fn();
    const tx = {
      $queryRaw: jest.fn(),
      userAccount: { findFirst: async () => ({ id: "manager" }) },
      employee: { findUniqueOrThrow: async () => employee, update },
    };
    const access = jest.fn().mockResolvedValue({ canManageSensitive: true });
    const handler = new ProfileChangeHandler(
      {} as never,
      pii,
      {} as never,
      {} as never,
      { access } as never,
      {} as never,
    );
    const ctx = { tx: tx as never, requesterId: "staff" };
    const change = await handler.prepare({ field: "heartRate", value: "75", reason: "TEST-PROTECTED" }, ctx);
    expect(JSON.stringify(change)).not.toContain("TEST-PROTECTED");
    const row = { requesterId: "staff", payload: change.payload } as unknown as Request;
    await expect(handler.authorizeDecision(row, { ...ctx, actorId: "staff" })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    access.mockResolvedValueOnce({ canManage: true, canManageSensitive: false });
    await expect(handler.authorizeDecision(row, { ...ctx, actorId: "hr" })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    employee.profileData.heartRate = "78";
    await expect(handler.onApproved(row, { ...ctx, actorId: "hr" })).rejects.toBeInstanceOf(ConflictException);
    expect(update).not.toHaveBeenCalled();
  });
});
