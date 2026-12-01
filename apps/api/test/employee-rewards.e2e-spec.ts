import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { AuthService } from "../src/modules/auth/auth.service";

const path = "/api/v1/employees/staff/rewards";
const draft = { decisionNumber: "KT-1", decisionDate: "2026-12-01", effectiveDate: "2026-12-02", form: "gift" };

describe("Employee rewards (e2e)", () => {
  let app: INestApplication;
  const rows: Record<string, unknown>[] = [];
  const tx = {
    employee: { findUnique: async () => ({ id: "staff", departmentId: "sales" }) },
    employeeReward: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = { ...data, id: "created" };
        rows.push(row);
        return { id: row.id };
      },
      findMany: async () => rows
    },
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

  it("protects creation and cross-profile reads", async () => {
    const server = request(app.getHttpServer());
    await server.get(path).set("Authorization", "Bearer outsider").expect(404);
    await server.post(path).set("Authorization", "Bearer staff").send(draft).expect(403);
    await server.get(path).set("Authorization", "Bearer staff").expect("Cache-Control", "private, no-store").expect(200, {
      permissions: { canAdd: false, canViewAmount: true, canSetAmount: false }, entries: []
    });
  });

  it("validates reward data and returns an admin-created entry to the employee", async () => {
    const server = request(app.getHttpServer());
    await server.post(path).set("Authorization", "Bearer admin").send({ ...draft, effectiveDate: "2026-02-30" }).expect(400);
    await server.post(path).set("Authorization", "Bearer admin").send({ ...draft, decisionNumber: "  " }).expect(400);
    await server.post(path).set("Authorization", "Bearer admin").send({ ...draft, amount: 1000 }).expect(400);
    await server.post(path).set("Authorization", "Bearer admin").send({ ...draft, amount: 1000, payment: "paid" }).expect(201, { id: "created" });
    expect(rows[0]?.amount).toMatch(/^pii:v1:/);
    const owner = await server.get(path).set("Authorization", "Bearer staff").expect(200);
    expect(owner.body.entries).toMatchObject([{ ...draft, amount: 1000, payment: "paid" }]);
  });
});
