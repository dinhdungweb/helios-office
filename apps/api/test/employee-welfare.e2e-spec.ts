import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { AuthService } from "../src/modules/auth/auth.service";

const path = "/api/v1/employees/staff/welfare";
const benefitId = "6e515581-361f-42e5-9cab-c05a726a54de";
const fixture = { benefitId, effectiveDate: "2026-12-01", paymentMethod: "one_time" };

describe("Employee welfare (e2e)", () => {
  let app: INestApplication;
  const rows: Record<string, unknown>[] = [];
  const employee = { id: "staff", departmentId: "sales", positionId: null, jobTitleId: null, jobTitle: null };
  const benefit = { id: benefitId, name: "Phúc lợi kiểm thử", amount: 2500 };
  const tx = {
    employee: { findUnique: async () => employee, findUniqueOrThrow: async () => employee },
    employeeWelfareGrant: {
      createManyAndReturn: async ({ data }: { data: Record<string, unknown>[] }) => {
        rows.push(...data.map((row) => ({ ...row, id: "created" })));
        return [{ id: "created" }];
      },
      findMany: async () => rows
    },
    welfareBenefit: { findFirst: async () => benefit, findMany: async () => [benefit] },
    welfarePackage: { findMany: async () => [] },
    auditLog: { create: jest.fn() },
    adminSetting: { findUnique: async () => null },
    userAccount: { findUnique: async () => ({ accountStatus: "active", customPermissionsEnabled: false }) },
    permissionDefinition: { findMany: async () => [] }
  };
  const prisma = { ...tx, $transaction: async (run: (client: typeof tx) => unknown) => run(tx) };

  beforeAll(async () => {
    process.env.KEYCLOAK_ISSUER = "http://127.0.0.1:9/realms/helios-e2e";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(PrismaService).useValue(prisma).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    jest.spyOn(app.get(AuthService), "verifyAuthorizationHeader").mockImplementation(async (header) => {
      const role = String(header).replace(/^Bearer /, "");
      return {
        sub: role, roles: [], claims: {},
        account: {
          id: role, email: `${role}@example.invalid`, displayName: role, employeeId: role === "staff" ? "staff" : null,
          adminRole: role === "admin" ? "system_admin" : "user", accountStatus: "active", effectivePermissionKeys: []
        }
      };
    });
  });

  afterAll(async () => { await app?.close(); });

  it("denies unauthorized access and serves self-service results without catalog options", async () => {
    const server = request(app.getHttpServer());
    await server.get(path).set("Authorization", "Bearer outsider").expect(404);
    await server.post(path).set("Authorization", "Bearer staff").send(fixture).expect(403);
    const own = await server.get(path).set("Authorization", "Bearer staff").expect("Cache-Control", "private, no-store").expect(200);
    expect(own.body).toMatchObject({ permissions: { canAssign: false }, benefits: [], packages: [] });
  });

  it("validates source and date and returns an encrypted catalog assignment to its recipient", async () => {
    const server = request(app.getHttpServer());
    await server.post(path).set("Authorization", "Bearer admin").send({ ...fixture, effectiveDate: "2026-02-30" }).expect(400);
    await server.post(path).set("Authorization", "Bearer admin").send({ ...fixture, packageId: benefitId }).expect(400);
    await server.post(path).set("Authorization", "Bearer admin").send(fixture).expect(201, { ids: ["created"] });
    expect(rows[0]?.amount).toMatch(/^pii:v1:/);
    const own = await server.get(path).set("Authorization", "Bearer staff").expect(200);
    expect(own.body.entries).toMatchObject([{ benefitName: benefit.name, amount: benefit.amount, paymentMethod: "one_time" }]);
  });
});
