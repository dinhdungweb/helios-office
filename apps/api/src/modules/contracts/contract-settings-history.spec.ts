import { ForbiddenException } from "@nestjs/common";
import type { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { ContractSettingsService } from "./contract-settings.service";

const admin = { account: { id: "qa", adminRole: "system_admin" } } as AuthenticatedUser;
const event = {
  id: "change", createdAt: new Date("2026-12-20T08:00:00Z"), action: "contract.settings.update",
  employee: { fullName: "QA" }, actorAccount: { displayName: "QA account" }
};

function historyFixture(rows: unknown[]) {
  const db = { auditLog: { findMany: jest.fn().mockResolvedValue(rows) }, contractPolicy: { findUnique: jest.fn() } };
  const scope = { grantsFor: async () => [{ scope: "department" }] };
  const service = new ContractSettingsService(db as unknown as PrismaService, scope as unknown as DataScopeService);
  return { service, db };
}

describe("CT-16 contract settings history", () => {
  it("retains separate enable and restore events with the same displayed minute", async () => {
    const original = { counter: 267, pattern: "{person_code}-{contract_count}-{count,5}",
      allowCodeEdit: false, requireApproval: false, allowSalaryView: true, excludeExpiredSalary: true };
    const enabled = { ...original, allowCodeEdit: true };
    const changes = ["Cho phép chỉnh sửa"];
    const { service } = historyFixture([
      { ...event, id: "restore", beforeValue: enabled, afterValue: { ...original, changes } },
      { ...event, id: "enable", beforeValue: original, afterValue: { ...enabled, changes } }
    ]);
    const { items } = await service.history(admin);
    expect(items.map(item => item.details?.filter(field => field.changed))).toEqual([
      [{ label: changes[0], before: "1", after: "0", changed: true }],
      [{ label: changes[0], before: "0", after: "1", changed: true }]
    ]);
    for (const item of items) {
      expect(item.details).toHaveLength(6);
      expect(item.details?.[0]).toMatchObject({ before: "267", after: "267" });
    }
  });

  it("compares the six historical settings in Trial order, preserving zero and false and omitting private keys", async () => {
    const { service, db } = historyFixture([{
      ...event,
      beforeValue: { counter: 0, pattern: "", allowCodeEdit: true, requireApproval: false, allowSalaryView: false, excludeExpiredSalary: true, extra: "private" },
      afterValue: {
        counter: 267, pattern: "{person_code}-{count,5}", allowCodeEdit: false, requireApproval: false,
        allowSalaryView: true, excludeExpiredSalary: false, secret: "private", updatedAt: "private",
        changes: ["Cấu trúc mã", "Cho phép chỉnh sửa", "private", { extra: "private" }]
      }
    }]);
    const { items } = await service.history(admin);
    expect(db.auditLog.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { entityType: "ContractPolicy", entityId: "labor-contract", source: "domain" },
      select: expect.objectContaining({ beforeValue: true, afterValue: true })
    }));
    expect(db.contractPolicy.findUnique).not.toHaveBeenCalled();
    expect(items).toEqual([{
      id: event.id, actor: "QA", createdAt: event.createdAt, action: "update", changes: ["Cấu trúc mã", "Cho phép chỉnh sửa"],
      details: [
        { label: "Bộ đếm tự tăng bắt đầu từ", before: "0", after: "267", changed: true },
        { label: "Cấu trúc mã", before: "--", after: "{person_code}-{count,5}", changed: true },
        { label: "Cho phép chỉnh sửa", before: "1", after: "0", changed: true },
        { label: "Áp dụng quy trình duyệt vào hợp đồng", before: "Không", after: "Không", changed: false },
        { label: "Quyền được xem thông tin lương trong hợp đồng", before: "Không", after: "Có", changed: true },
        { label: "Không lấy thông tin lương, phụ cấp từ hợp đồng/phụ lục đã hết hiệu lực hoặc thanh lý", before: "Có", after: "Không", changed: true }
      ]
    }]);
  });

  it("renders absent values as -- and omits details for logs without a snapshot", async () => {
    const { service } = historyFixture([
      { ...event, action: "contract.settings.create", employee: null, beforeValue: null, afterValue: { counter: 0, allowCodeEdit: false } },
      { ...event, beforeValue: null, afterValue: { changes: ["Cấu trúc mã"], extra: "private" } },
      { ...event, beforeValue: [], afterValue: null }
    ]);
    const { items } = await service.history(admin);
    expect(items[0]).toMatchObject({ actor: "QA account", action: "create" });
    expect(items[0].details?.[0]).toMatchObject({ before: "--", after: "0", changed: true });
    expect(items[0].details?.[1]).toMatchObject({ before: "--", after: "--", changed: false });
    expect(items[0].details?.[2]).toMatchObject({ before: "--", after: "0", changed: true });
    expect(items[1].changes).toEqual(["Cấu trúc mã"]);
    expect(items[1]).not.toHaveProperty("details");
    expect(items[2]).not.toHaveProperty("details");
  });

  it("keeps department-only users outside the settings audit trail", async () => {
    const { service, db } = historyFixture([]);
    await expect(service.history({ account: { id: "local" } } as AuthenticatedUser)).rejects.toThrow(ForbiddenException);
    expect(db.auditLog.findMany).not.toHaveBeenCalled();
  });
});
