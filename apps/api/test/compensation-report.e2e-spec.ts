import { type ExecutionContext, type INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { JwtAuthGuard } from "../src/modules/auth/jwt-auth.guard";
import { CompensationReportController } from "../src/modules/leave/compensation-report.controller";
import { CompensationReports } from "../src/modules/leave/compensation-reports";

describe("LV-41 compensation HTTP permissions and DTOs", () => {
  let app: INestApplication;
  let permissions: string[];
  const view = "permission.requests.view";
  const manage = "permission.leave.manage";
  const path = "/leave-reports/compensatory";
  const list = jest.fn().mockResolvedValue({ items: [] });
  const service = { list, settings: jest.fn(), saveSettings: jest.fn(), imports: jest.fn(), importRows: jest.fn(), change: jest.fn() };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [CompensationReportController],
      providers: [
        { provide: CompensationReports, useValue: service },
        {
          provide: PrismaService,
          useValue: {
            userAccount: {
              findUnique: async () => ({
                adminRole: "user",
                accountStatus: "active",
                permissionGroup: { status: "active", permissions },
              }),
            },
            permissionDefinition: { findMany: async () => [{ key: view }, { key: manage }] },
          },
        },
      ],
    }).overrideGuard(JwtAuthGuard).useValue({
      canActivate(ctx: ExecutionContext) {
        ctx.switchToHttp().getRequest().user = { account: { id: "qa", adminRole: "user" } };
        return true;
      },
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();
  });
  afterAll(async () => { await app.close(); });

  it("requires read access and converts the requested period", async () => {
    const url = path + "?year=2026&month=11";
    permissions = [];
    await request(app.getHttpServer()).get(url).expect(403);
    permissions = [view];
    await request(app.getHttpServer()).get(url).expect(200);
    expect(list).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ year: 2026, month: 11 }));
  });

  it("denies management routes to a reader", async () => {
    permissions = [view];
    const http = request(app.getHttpServer());
    await http.get(path + "/settings").expect(403);
    await http.put(path + "/settings").send({}).expect(403);
    await http.get(path + "/imports").expect(403);
    await http.post(path + "/imports").send({}).expect(403);
    await http.post(path).send({}).expect(403);
  });

  it("validates management payloads after granting access", async () => {
    permissions = [manage];
    const http = request(app.getHttpServer());
    await http.get(path + "/settings").expect(200);
    await http.get(path + "/imports").expect(200);
    await http.put(path + "/settings").send({ delay: 32 }).expect(400);
    await http.post(path + "/imports").send({ rows: [] }).expect(400);
    await http.post(path).send({ action: "close" }).expect(400);
    expect(service.saveSettings).not.toHaveBeenCalled();
    expect(service.importRows).not.toHaveBeenCalled();
    expect(service.change).not.toHaveBeenCalled();
  });
});
