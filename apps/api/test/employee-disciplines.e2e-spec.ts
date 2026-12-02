import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { AuthService } from "../src/modules/auth/auth.service";

const path = "/api/v1/employees/staff/disciplines";
const penaltyId = "6e515581-361f-42e5-9cab-c05a726a54de";
const fixture = { penaltyId, decisionNumber: "KL-1", decisionDate: "2026-12-01", effectiveDate: "2026-12-02" };
const penalty = { id: penaltyId, violation: "Hình thức thử" };

describe("Employee disciplines (e2e)", () => {
  let app: INestApplication;
  const rows: Record<string, unknown>[] = [];
  const tx = {
    employee: { findUnique: async () => ({ id: "staff", departmentId: "sales" }) },
    employeeDiscipline: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        rows.push({ ...data, id: "created" });
        return { id: "created" };
      },
      findMany: async () => rows
    },
    internalPenalty: {
      findFirst: async ({ where }: { where: { id: string } }) => where.id === penaltyId ? penalty : null,
      findMany: async () => [penalty]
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

  it("blocks cross-profile reads and writes without a management grant", async () => {
    const server = request(app.getHttpServer());
    await server.get(path).set("Authorization", "Bearer outsider").expect(404);
    await server.post(path).set("Authorization", "Bearer staff").send(fixture).expect(403);
    const response = await server.get(path).set("Authorization", "Bearer staff").expect("Cache-Control", "private, no-store").expect(200);
    expect(response.body).toMatchObject({ permissions: { canAdd: false }, penalties: [] });
  });

  it("validates dates and catalog selection and returns the admin-created record to the employee", async () => {
    const server = request(app.getHttpServer());
    await server.post(path).set("Authorization", "Bearer admin").send({ ...fixture, decisionDate: "2026-02-30" }).expect(400);
    await server.post(path).set("Authorization", "Bearer admin").send({ ...fixture, penaltyId: "23ca068e-4b78-4ebe-a5fa-86f91d00d4be" }).expect(400);
    await server.post(path).set("Authorization", "Bearer admin").send({ ...fixture, compensation: 5000, execution: "settled" }).expect(201, { id: "created" });
    expect(rows[0]?.compensation).toMatch(/^pii:v1:/);
    const owner = await server.get(path).set("Authorization", "Bearer staff").expect(200);
    expect(owner.body.entries).toMatchObject([{ penaltyName: penalty.violation, decisionNumber: "KL-1", compensation: 5000 }]);
  });
});
