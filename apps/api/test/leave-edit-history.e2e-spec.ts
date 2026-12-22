import {
  type ExecutionContext,
  type INestApplication,
  ValidationPipe,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { JwtAuthGuard } from "../src/modules/auth/jwt-auth.guard";
import { LeaveReportController } from "../src/modules/leave/leave-report.controller";
import { LeaveReportService } from "../src/modules/leave/leave-report.service";

describe("AT-34 manual leave audit access", () => {
  let app: INestApplication;
  let permissions: string[];
  const editHistory = jest
    .fn()
    .mockResolvedValue({ items: [], hasMore: false });
  const path = "/leave-reports/qa/edit-history";
  const actor = {
    account: {
      id: "hr",
      employeeId: "hr",
      adminRole: "user",
      accountStatus: "active",
    },
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [LeaveReportController],
      providers: [
        { provide: LeaveReportService, useValue: { editHistory } },
        {
          provide: PrismaService,
          useValue: {
            userAccount: {
              findUnique: async () => ({
                adminRole: "user",
                accountStatus: "active",
                customPermissionsEnabled: false,
                permissionGroup: { status: "active", permissions },
              }),
            },
            permissionDefinition: {
              findMany: async () => [
                { key: "permission.leave.manage" },
                { key: "permission.requests.view" },
              ],
            },
          },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(ctx: ExecutionContext) {
          ctx.switchToHttp().getRequest().user = actor;
          return true;
        },
      })
      .useMocker(() => ({}))
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
  });
  beforeEach(() => editHistory.mockClear());
  it("denies regular balance readers", async () => {
    permissions = ["permission.requests.view"];
    await request(app.getHttpServer()).get(path).expect(403);
    expect(editHistory).not.toHaveBeenCalled();
  });
  it("checks paging and allows leave managers", async () => {
    permissions = ["permission.leave.manage"];
    await request(app.getHttpServer())
      .get(path + "?page=0")
      .expect(400);
    await request(app.getHttpServer())
      .get(path + "?page=2")
      .expect(200);
    expect(editHistory).toHaveBeenCalledWith(actor, "qa", 2);
  });
});
