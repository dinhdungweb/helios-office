import { type ExecutionContext, type INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { JwtAuthGuard } from "../src/modules/auth/jwt-auth.guard";
import { AttendanceController } from "../src/modules/attendance/attendance.controller";
import { AttendanceAdjustmentsService } from "../src/modules/attendance/attendance-adjustments.service";
import { AttendanceEditAccess } from "../src/modules/attendance/attendance-edit-access";

describe("AT-37 template hand punches", () => {
  let app: INestApplication;
  let permissions: string[];
  const handPunches = jest.fn().mockResolvedValue({ punches: [] });
  const path = "/attendance/hand-punches/qa/2026-12-18";
  const actor = { account: { id: "hr", employeeId: "hr", adminRole: "user", accountStatus: "active" } };
  const dto = { previousIds: [], punches: [{ time: "09:17", direction: "" }] };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AttendanceController],
      providers: [
        { provide: AttendanceAdjustmentsService, useValue: { handPunches } },
        { provide: AttendanceEditAccess, useValue: { headedScope: async () => null } },
        { provide: PrismaService, useValue: {
          userAccount: { findUnique: async () => ({
            adminRole: "user", accountStatus: "active", customPermissionsEnabled: false,
            permissionGroup: { status: "active", permissions },
          }) },
          permissionDefinition: { findMany: async () => [{ key: "permission.attendance.manage" }] },
        } },
      ],
    }).overrideGuard(JwtAuthGuard).useValue({
      canActivate(ctx: ExecutionContext) { ctx.switchToHttp().getRequest().user = actor; return true; },
    }).useMocker(() => ({})).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(async () => { await app?.close(); });
  beforeEach(() => { permissions = ["permission.attendance.manage"]; handPunches.mockClear(); });

  it("checks edit permission on both read and write", async () => {
    permissions = [];
    await request(app.getHttpServer()).get(path).expect(403);
    await request(app.getHttpServer()).patch(path).send(dto).expect(403);
    expect(handPunches).not.toHaveBeenCalled();
  });

  it("passes the selected person, civil date and unlabelled time to the editor", async () => {
    await request(app.getHttpServer()).get(path).expect(200);
    await request(app.getHttpServer()).patch(path).send(dto).expect(200);
    expect(handPunches).toHaveBeenLastCalledWith(actor, "qa", "2026-12-18", dto);
  });

  it("validates the complete dated batch and forbids nested or malformed edits", async () => {
    const day = { ...dto, date: "2026-12-19" };
    for (const additionalDays of [null, [null], [dto], [{ ...day, additionalDays: [] }],
      [{ ...day, punches: [{ time: "25:00", direction: "" }] }], Array(31).fill(day)]) {
      await request(app.getHttpServer()).patch(path).send({ ...dto, additionalDays }).expect(400);
    }
    expect(handPunches).not.toHaveBeenCalled();
    const batch = { ...dto, additionalDays: [day] };
    await request(app.getHttpServer()).patch(path).send(batch).expect(200);
    expect(handPunches).toHaveBeenLastCalledWith(actor, "qa", "2026-12-18", batch);
  });

  it("rejects invalid times, directions, spoofed origins and writes without the original list", async () => {
    for (const patch of [{ time: "24:00" }, { direction: "both" }, { source: "machine" }]) {
      await request(app.getHttpServer()).patch(path).send({ ...dto, punches: [{ ...dto.punches[0], ...patch }] }).expect(400);
    }
    await request(app.getHttpServer()).patch(path).send({ punches: [] }).expect(400);
    expect(handPunches).not.toHaveBeenCalled();
  });
});
