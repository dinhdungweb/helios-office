import { ValidationPipe, type ExecutionContext, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { JwtAuthGuard } from "../src/modules/auth/jwt-auth.guard";
import { AttendanceTemplateSharesController } from "../src/modules/attendance/attendance-template-shares.controller";
import { AttendanceTemplateSharesService } from "../src/modules/attendance/attendance-template-shares.service";

describe("AT-26 reading shared attendance", () => {
  let app: INestApplication;
  let actor: object | null;
  const list = jest.fn().mockResolvedValue({ items: [] });
  const path = "/attendance-template-shares?month=2026-12";
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AttendanceTemplateSharesController],
      providers: [{ provide: AttendanceTemplateSharesService, useValue: { list } },
        { provide: PrismaService, useValue: { userAccount: { findUnique: async () => ({accountStatus:"active",adminRole:"user",permissionGroup:null}) }, permissionDefinition: { findMany: async () => [] } } }]
    }).overrideGuard(JwtAuthGuard).useValue({ canActivate(ctx: ExecutionContext) {
      ctx.switchToHttp().getRequest().user = actor;
      return Boolean(actor);
    } }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidUnknownValues: true, transform: true }));
    await app.init();
  });
  beforeEach(() => { actor = { account: { id: "a", adminRole: "system_admin" } }; list.mockClear(); });
  afterAll(() => app.close());
  it("takes identity from JWT and validates the month only", async () => {
    await request(app.getHttpServer()).get(path + "&employeeId=other").expect(200, { items: [] });
    await request(app.getHttpServer()).get(path.replace("-12", "-13")).expect(400);
    await request(app.getHttpServer()).get(path).expect(200, { items: [] });
    expect(list).toHaveBeenCalledTimes(2);
    expect(list).toHaveBeenCalledWith(actor, "2026-12");
  });
  it("rejects anonymous users and accounts without attendance permission", async () => {
    actor = null;
    await request(app.getHttpServer()).get(path).expect(403);
    actor = { account: { id: "denied" } };
    await request(app.getHttpServer()).get(path).expect(403);
    expect(list).not.toHaveBeenCalled();
  });
});
