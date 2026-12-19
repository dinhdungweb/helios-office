import { type INestApplication, UnauthorizedException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { AuthService } from "../src/modules/auth/auth.service";

// Exercise the real decorators, independent scopes and validation pipe. The
// synthetic actors are not administrators, and have no employee of their own.
describe("HR-04 salary edit access (e2e)", () => {
  let app: INestApplication;
  const hr = "employees.department.manage";
  const salary = "permission.salary.manage";
  const permissions = [hr, salary];
  const path = "/api/v1/employees/staff/salary-profiles";
  const data = {
    expectedVersions: [], retireIds: [],
    groups: [{ effectiveFrom: "2026-12-15", lines: [{ componentId: "gross", amount: 1820164 }] }]
  };

  const store = {
    $queryRaw: jest.fn(async () => [{ id: "staff", endDate: null }]),
    userAccount: { findUnique: async ({ where: { id } }: { where: { id: string } }) => ({
      adminRole: "user", accountStatus: "active", customPermissionsEnabled: true,
      customPermissions: id === "hr-only" ? [hr] : id === "salary-only" ? [salary] : permissions,
      customPermissionScopes: {
        [hr]: id === "outside-hr" ? "department" : "company",
        [salary]: id === "outside-salary" ? "department" : "company"
      }
    }) },
    permissionDefinition: { findMany: async ({ where }: { where?: { key: { in: string[] } } }) =>
      permissions.filter(key => !where || where.key.in.includes(key)).map(key => ({ key, scopable: true })) },
    adminSetting: { findUnique: async () => null },
    department: { findMany: async () => [] },
    employee: {
      findUnique: async () => ({ id: "staff", departmentId: "qa" }),
      findMany: async () => [], count: async () => 0
    },
    employeeTermination: { findFirst: async () => null },
    employeeWorkHistory: { create: jest.fn() },
    salaryComponent: { findMany: async () => [{ id: "gross", name: "QA", status: "active" }] },
    salaryProfile: { findMany: async () => [], create: jest.fn(async () => ({ id: "revision" })) },
    auditLog: { create: jest.fn() }
  };

  beforeAll(async () => {
    process.env.KEYCLOAK_ISSUER = "http://127.0.0.1:9/realms/helios-e2e";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService).useValue({
        ...store, $transaction: (run: (tx: typeof store) => Promise<unknown>) => run(store)
      }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    jest.spyOn(app.get(AuthService), "verifyAuthorizationHeader").mockImplementation(async header => {
      if (!header) throw new UnauthorizedException();
      const id = String(header).replace(/^Bearer /, "");
      return {
        sub: id, roles: [], claims: {},
        account: {
          id, employeeId: null, email: null, displayName: id, accountStatus: "active", adminRole: "user",
          effectivePermissionKeys: permissions
        }
      };
    });
  });
  afterAll(async () => { await app?.close(); });

  const edit = (actor: string, body: unknown = data) =>
    request(app.getHttpServer()).patch(path).set("Authorization", "Bearer " + actor).send(body as object);

  it("requires both grants and rejects a target outside either scope", async () => {
    await request(app.getHttpServer()).patch(path).send(data).expect(401);
    await edit("hr-only").expect(403);
    await edit("salary-only").expect(403);
    expect(store.$queryRaw).not.toHaveBeenCalled();
    await edit("outside-hr").expect(404);
    await edit("outside-salary").expect(403);
    expect(store.salaryProfile.create).not.toHaveBeenCalled();
  });

  it("rejects invalid and stale changes, then stores an encrypted revision with a safe audit", async () => {
    await edit("both", { ...data, groups: [{ ...data.groups[0], effectiveFrom: "2026-02-30" }] }).expect(400);
    await edit("both", { ...data, retireIds: ["other-person"] }).expect(409);
    await edit("both").expect(200, { added: 1, retired: 0 });
    expect(store.salaryProfile.create).toHaveBeenCalledTimes(1);
    expect(store.salaryProfile.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        employeeId: "staff", lines: { create: [{ componentId: "gross", amount: expect.stringMatching(/^pii:v1:/) }] }
      })
    }));
    expect(JSON.stringify(store.auditLog.create.mock.calls)).not.toContain("1820164");
  });
});
