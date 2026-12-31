import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { ContractCommentDto, UpdateContractDto } from "./contracts.dto";
import { ContractsService } from "./contracts.service";

jest.mock("./contract-settings", () => ({
  lockContractSettings: async () => ({ allowCodeEdit: true }),
  readContractSettings: async () => ({ requireApproval: false }),
  directContractPolicy: async () => ({ allowCodeEdit: true })
}));

const user = { account: { id: "qa", employeeId: "actor", displayName: "QA" } } as AuthenticatedUser;
const patch = {
  salaryProfiles: [{ effectiveFrom: "2026-12-01", previousPeriodId: "old", lines: [{ componentId: "base", amount: 6200000 }] }]
};

function editFixture(canManage: boolean) {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    contract: {
      findUniqueOrThrow: async () => ({ status: "active", startDate: new Date("2026-12-01"), endDate: null }),
      findMany: async () => [],
      update: jest.fn().mockResolvedValue({ id: "c" })
    },
    salaryProfile: { findFirst: jest.fn() },
    employee: { findUniqueOrThrow: async () => ({}) },
    contractComment: { create: jest.fn().mockResolvedValue({ id: "note" }) },
    auditLog: { create: jest.fn() }
  };
  const db = { $transaction: jest.fn((fn: (client: typeof tx) => Promise<unknown>) => fn(tx)) };
  const access = { access: async () => ({ canManage }) };
  const service = new ContractsService(db as never, {} as never, { contextFields: () => ({}) } as never, {} as never, access as never);
  const load = jest.fn().mockResolvedValue({ employeeId: "e", employee: { id: "e", departmentId: "d" } });
  Object.assign(service, { load });
  return { db, tx, service, load };
}

describe("CT-02 / CT-04", () => {
  it("validates calendar dates, positive rates and nonblank comments", () => {
    expect(
      validateSync(
        plainToInstance(UpdateContractDto, {
          endDate: "2026-02-29",
          currencyCode: "vn",
          exchangeRate: "0.000"
        })
      )
        .map((e) => e.property)
        .sort()
    ).toEqual(["currencyCode", "endDate", "exchangeRate"]);
    expect(
      validateSync(
        plainToInstance(UpdateContractDto, {
          startDate: "2028-02-29",
          currencyCode: "VND",
          exchangeRate: "0.125"
        })
      )
    ).toEqual([]);
    expect(validateSync(plainToInstance(ContractCommentDto, { body: "   " }))).toHaveLength(1);
  });

  it("checks visibility and audits only comment and file ids", async () => {
    const { tx, service, load } = editFixture(false);
    await service.addComment(user, "c", "   nội dung ");
    expect(load).toHaveBeenCalledWith(user, "c", "view");
    expect(tx.contractComment.create.mock.calls[0][0].data).toEqual({
      id: expect.any(String),
      contractId: "c",
      body: "nội dung",
      bodyHtml: null,
      authorId: "qa",
      authorName: "QA"
    });
    expect(tx.auditLog.create.mock.calls[0][0].data.afterValue).toEqual({ commentId: "note", fileIds: [] });
  });

  it("blocks salary changes even for a contract manager outside salary scope", async () => {
    const { service, db } = editFixture(false);
    await expect(service.update(user, "c", patch)).rejects.toThrow("quyền quản lý lương");
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("rejects a partial replacement that would erase a previously agreed allowance", async () => {
    const { service, tx } = editFixture(true);
    tx.salaryProfile.findFirst.mockResolvedValue({
      id: "old",
      sourceId: "c",
      sourceType: "contract",
      lines: [{ componentId: "base" }, { componentId: "extra" }]
    });
    await expect(service.update(user, "c", patch)).rejects.toThrow("Cần giữ các khoản");
  });

  it.each([false, true])("rechecks salary access and period version at approval (access %s)", async allowed => {
    const { service, tx } = editFixture(allowed);
    const version = new Date("2026-12-01T00:00:00Z");
    const change = { operation: "update", id: "c", employeeId: "e", departmentId: "d", dto: patch };
    Object.assign(service, {
      pii: { decrypt: () => JSON.stringify({ change, actorId: "qa", version }) },
      canManage: async () => true
    });
    const approval = {
      ...tx,
      contractApprovalDraft: { findUnique: async () => ({ dataCipher: "encrypted" }), delete: jest.fn() },
      userAccount: { findUnique: async () => ({ id: "qa", accountStatus: "active", employee: { id: "actor" } }) },
      employee: { findUniqueOrThrow: async () => ({ id: "e", departmentId: "d" }) },
      contract: { ...tx.contract, findUniqueOrThrow: async () => ({
        employeeId: "e", updatedAt: version, status: "active", startDate: version, endDate: null
      }) }
    };
    tx.salaryProfile.findFirst.mockResolvedValue({ id: "newer", sourceType: "contract", sourceId: "c" });
    const request = { id: "draft", type: "labor_contract", requesterId: "actor" };
    await expect(service.approveDraft(approval as never, request as never)).rejects.toThrow(
      allowed ? "Kỳ lương đã thay đổi" : "Người gửi không còn quyền"
    );
    expect(approval.contractApprovalDraft.delete).not.toHaveBeenCalled();
  });

  it.each([
    null,
    { id: "changed", sourceType: "contract", sourceId: "c" },
    { id: "old", sourceType: "contract", sourceId: "another" },
    { id: "old", sourceType: "manual", sourceId: "c" }
  ])("refuses to replace a stale or unrelated period %j", async (current) => {
    const { service, tx } = editFixture(true);
    tx.salaryProfile.findFirst.mockResolvedValue(current);
    await expect(service.update(user, "c", patch)).rejects.toThrow("Kỳ lương đã thay đổi");
  });
});
