import { ForbiddenException, type ExecutionContext, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { PrismaService } from "../src/common/prisma/prisma.service";
import type { AuthenticatedUser } from "../src/modules/auth/auth.types";
import { JwtAuthGuard } from "../src/modules/auth/jwt-auth.guard";
import { PayrollCycleAttachmentsController } from "../src/modules/payroll/payroll-cycle-attachments.controller";
import { PayrollCycleAttachmentsService } from "../src/modules/payroll/payroll-cycle-attachments.service";
import { PayrollCycleMutationsController } from "../src/modules/payroll/payroll-cycle-mutations.controller";
import { PayrollCalculationRunsService } from "../src/modules/payroll/payroll-calculation-runs.service";
import { PayrollCycleMutationsService } from "../src/modules/payroll/payroll-cycle-mutations.service";
import { PayrollCycleApprovalService } from "../src/modules/payroll/payroll-cycle-approval.service";

// HTTP regression for real legacy records. PermissionGuard remains real; scoped service
// failures are preserved. No database or financial operation is performed by this suite.
describe("Legacy payroll cycle routing", () => {
  let app: INestApplication;
  let permissions: string[];
  const list = jest.fn(), configuration = jest.fn(), submit = jest.fn();
  const actor: AuthenticatedUser = { sub: "viewer", roles: [], claims: {}, account: {
    id: "viewer", email: "qa@example.test", displayName: "QA", employeeId: null,
    adminRole: "user", accountStatus: "active", effectivePermissionKeys: []
  } };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [PayrollCycleAttachmentsController, PayrollCycleMutationsController],
      providers: [
        { provide: PayrollCycleAttachmentsService, useValue: { list } },
        { provide: PayrollCalculationRunsService, useValue: { calculateNew: async () => undefined } },
        { provide: PayrollCycleMutationsService, useValue: { configuration } },
        { provide: PayrollCycleApprovalService, useValue: { submit } },
        { provide: PrismaService, useValue: {
          userAccount: { findUnique: async () => ({ adminRole: "user", accountStatus: "active",
            customPermissionsEnabled: false, permissionGroup: { status: "active", permissions } }) },
          permissionDefinition: { findMany: async () => ["permission.payroll.view", "permission.payroll.manage"].map(key => ({ key })) }
        } }
      ]
    }).overrideGuard(JwtAuthGuard).useValue({ canActivate: (context: ExecutionContext) => {
      context.switchToHttp().getRequest().user = actor; return true;
    } }).compile();
    app = module.createNestApplication(); await app.init();
  });
  afterAll(async () => { await app.close(); });
  beforeEach(() => {
    permissions = ["permission.payroll.view"];
    list.mockReset().mockResolvedValue([]); configuration.mockReset(); submit.mockReset().mockResolvedValue({ id: "request" });
  });

  it.each(["pay-2026-06", "41d8c26b-6c91-4ab8-817d-d8bd7216839e"])("reads attachments for %s with view permission", async id => {
    const response = await request(app.getHttpServer()).get(`/payroll-cycles/${id}/attachments`).expect(200, []);
    expect(response.headers["cache-control"]).toBe("private, no-store");
    expect(list).toHaveBeenCalledWith(actor, id);
  });
  it("does not bypass payroll permission for a legacy record", async () => {
    permissions = [];
    await request(app.getHttpServer()).get("/payroll-cycles/pay-2026-06/attachments").expect(403);
    expect(list).not.toHaveBeenCalled();
  });
  it("keeps management-only configuration protected", async () => {
    await request(app.getHttpServer()).get("/payroll-cycles/pay-2026-06/configuration").expect(403);
    expect(configuration).not.toHaveBeenCalled();
  });
  it("preserves an out-of-scope attachment denial", async () => {
    list.mockRejectedValue(new ForbiddenException());
    await request(app.getHttpServer()).get("/payroll-cycles/pay-2026-06/attachments").expect(403);
  });
  it("passes the same legacy ID to an authorized mutation without rewriting records", async () => {
    permissions = ["permission.payroll.manage"];
    await request(app.getHttpServer()).post("/payroll-cycles/pay-2026-06/submit").expect(201, { id: "request" });
    expect(submit).toHaveBeenCalledWith(actor, "pay-2026-06");
  });
  it.each(["pay-2026-00", "pay-2026-13", "pay-2026-6", "arbitrary"])("rejects malformed IDs before the service: %s", async id => {
    await request(app.getHttpServer()).get(`/payroll-cycles/${id}/attachments`).expect(400);
    expect(list).not.toHaveBeenCalled();
  });
});
