import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { AuthService } from "../src/modules/auth/auth.service";

const employees = ["staff", "manager", "hr"].map((id) => ({
  id,
  fullName: id,
  departmentId: "department",
  department: { id: "department", name: "Department" },
  managerId: id === "staff" ? "manager" : null,
  manager: id === "staff" ? { id: "manager", fullName: "Manager", profileData: { phone: "private number" } } : null,
  profileData: { phone: id },
  contracts: [],
  documents: [],
  userAccount: { id: `account-${id}`, email: `${id}@example.invalid` }
}));
const employeeById = (id: string) => employees.find((employee) => employee.id === id);
const empty = { findMany: async () => [] };
const contractFind = jest.fn(async (_args: { where: { employeeId: string } }) => []);

const prisma = {
  $connect: async () => undefined,
  $disconnect: async () => undefined,
  employee: {
    findMany: async () => employees,
    findUnique: async ({ where }: { where: { id: string } }) => employeeById(where.id) ?? null,
    findUniqueOrThrow: async ({ where }: { where: { id: string } }) => employeeById(where.id)
  },
  userAccount: { findUnique: async () => null },
  adminSetting: { findUnique: async () => null },
  permissionDefinition: empty,
  department: empty,
  jobPosition: empty,
  jobTitle: empty,
  workplace: empty,
  employeeIdentityDocument: empty,
  employeeBankAccount: empty,
  employeeRelative: empty,
  employeeQualification: empty,
  employeeExperience: empty,
  salaryProfile: empty,
  contract: { findMany: contractFind }
};

describe("Employee self-service (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.KEYCLOAK_ISSUER = "http://127.0.0.1:9/realms/helios-e2e";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    jest.spyOn(app.get(AuthService), "verifyAuthorizationHeader").mockImplementation(async (header) => {
      const role = String(header).replace(/^Bearer /, "");
      const employee = employeeById(role);
      return {
        sub: role,
        roles: [],
        claims: {},
        account: {
          id: `account-${role}`, email: `${role}@example.invalid`, displayName: role,
          adminRole: role === "hr" ? "system_admin" : "user", employeeId: employee?.id ?? null,
          accountStatus: "active", effectivePermissionKeys: []
        }
      };
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  it.each(["staff", "manager", "hr"])("binds profile and contracts to the %s session", async (role) => {
    const server = request(app.getHttpServer());
    const profile = await server.get("/api/v1/employees/me?employeeId=staff").set("Authorization", `Bearer ${role}`).expect(200);
    expect(profile.body.employee.id).toBe(role);
    expect(profile.body.employee).not.toHaveProperty("manager");
    expect(profile.body.employee).not.toHaveProperty("userAccount");
    expect(profile.body.records.permissions).toMatchObject({ isSelf: true, canViewSensitive: true });
    expect(profile.body.salary.permissions).toMatchObject({ isSelf: true, canView: true });
    await server.get("/api/v1/contracts/me?employeeId=staff").set("Authorization", `Bearer ${role}`).expect(200);
    expect(contractFind).toHaveBeenLastCalledWith(expect.objectContaining({ where: { employeeId: role } }));
  });

  it("rejects linked-employee overrides on the contact route", async () => {
    await request(app.getHttpServer()).patch("/api/v1/employees/me").set("Authorization", "Bearer staff")
      .send({ phone: "0900000000", employeeId: "manager", fullName: "Unapproved" }).expect(400);
  });

  it("requires a linked employee even for authenticated accounts", async () => {
    const server = request(app.getHttpServer());
    await server.get("/api/v1/employees/me").set("Authorization", "Bearer no-employee").expect(403);
    await server.get("/api/v1/contracts/me").set("Authorization", "Bearer no-employee").expect(403);
  });
});
