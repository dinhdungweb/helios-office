import { ForbiddenException, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { JwtAuthGuard } from "../src/modules/auth/jwt-auth.guard";
import { PermissionGuard } from "../src/modules/auth/permission.guard";
import { PayrollCalculationRunsService } from "../src/modules/payroll/payroll-calculation-runs.service";
import { PayrollCycleCalculationService } from "../src/modules/payroll/payroll-cycle-calculation.service";
import { PayrollCyclePreviewController } from "../src/modules/payroll/payroll-cycle-preview.controller";
import { PayrollCyclePreviewService } from "../src/modules/payroll/payroll-cycle-preview.service";

// Authentication/permission coverage for every registered route lives in auth-guards.e2e.
// This HTTP regression protects polling clients from Nest's empty body for a bare null.
describe("Payroll calculation polling response", () => {
  let app: INestApplication;
  const latest = jest.fn();
  const endpoint = "/payroll-cycles/41d8c26b-6c91-4ab8-817d-d8bd7216839e/calculation-run";
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [PayrollCyclePreviewController],
      providers: [
        { provide: PayrollCyclePreviewService, useValue: {} },
        { provide: PayrollCycleCalculationService, useValue: {} },
        { provide: PayrollCalculationRunsService, useValue: { latest } }
      ]
    }).overrideGuard(JwtAuthGuard).useValue({ canActivate: () => true })
      .overrideGuard(PermissionGuard).useValue({ canActivate: () => true }).compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(async () => { await app.close(); });
  beforeEach(() => latest.mockReset());

  it("returns valid JSON and no-store when no calculation has been requested", async () => {
    latest.mockResolvedValue(null);
    const response = await request(app.getHttpServer()).get(endpoint).expect(200);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.headers["cache-control"]).toBe("private, no-store");
    expect(response.body).toEqual({ run: null });
  });

  it("returns the current progress in the same envelope", async () => {
    const run = { id: "run", status: "running", total: 2, completed: 1, progress: 50, errors: [] };
    latest.mockResolvedValue(run);
    await request(app.getHttpServer()).get(endpoint).expect(200, { run });
  });

  it("preserves an out-of-scope failure instead of returning a misleading empty run", async () => {
    latest.mockRejectedValue(new ForbiddenException());
    await request(app.getHttpServer()).get(endpoint).expect(403);
  });
});
