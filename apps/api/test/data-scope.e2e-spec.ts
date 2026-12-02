import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { Prisma } from "@prisma/client";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { AuthService } from "../src/modules/auth/auth.service";
import type { AuthenticatedUser } from "../src/modules/auth/auth.types";

// Verifies data scope through the HTTP stack: guard → controller → DataScopeService → Prisma query.

const KEY = "employees.department.manage";

const departments = [
  { id: "company", parentId: null, permissionStructure: "company" },
  { id: "sales", parentId: "company", permissionStructure: "department" },
  { id: "accounting", parentId: "company", permissionStructure: "department" }
];
const employees = [
  { id: "sales-head", departmentId: "sales", managerId: null, code: "E-01", status: "active", fullName: "Sales lead" },
  { id: "sales-staff", departmentId: "sales", managerId: "sales-head", code: "E-02", status: "resigned", fullName: "Sales staff" },
  { id: "accountant", departmentId: "accounting", managerId: null, code: "E-03", status: "active", fullName: "Accountant" }
];

const accounts: Record<string, { employeeId: string; scope: string; adminRole: "user" | "system_admin" }> = {
  "token-sales-department": { employeeId: "sales-head", scope: "department", adminRole: "user" },
  "token-company": { employeeId: "accountant", scope: "company", adminRole: "user" }
};

const employeeQueries: Prisma.EmployeeWhereInput[] = [];

function matches(employee: (typeof employees)[number], where: Prisma.EmployeeWhereInput): boolean {
  if (where.AND) return ([] as Prisma.EmployeeWhereInput[]).concat(where.AND).every((part) => matches(employee, part));
  if (where.OR && !where.OR.some((part) => matches(employee, part))) return false;
  if (where.code && typeof where.code === "object" && typeof where.code.contains === "string") {
    return employee.code.toLowerCase().includes(where.code.contains.toLowerCase());
  }
  if (typeof where.status === "string") return employee.status === where.status;
  if (where.status && typeof where.status === "object" && where.status.not) return employee.status !== where.status.not;
  if (typeof where.id === "string") return employee.id === where.id;
  if (where.id && typeof where.id === "object" && "in" in where.id) return (where.id.in as string[]).includes(employee.id);
  if (where.departmentId && typeof where.departmentId === "object" && "in" in where.departmentId) {
    return (where.departmentId.in as string[]).includes(employee.departmentId);
  }
  if (typeof where.departmentId === "string") return employee.departmentId === where.departmentId;
  return Object.keys(where).every((key) => key === "OR");
}

function accountRecord(token: string) {
  const account = accounts[token];
  return {
    id: token,
    adminRole: account.adminRole,
    accountStatus: "active",
    customPermissionsEnabled: false,
    customPermissions: null,
    customPermissionScopes: null,
    permissionGroup: { status: "active", permissions: [KEY], permissionScopes: { [KEY]: account.scope } }
  };
}

const prismaStub = {
  $connect: async () => undefined,
  $disconnect: async () => undefined,
  $transaction: (queries: Promise<unknown>[]) => Promise.all(queries),
  userAccount: { findUnique: async ({ where }: { where: { id: string } }) => (accounts[where.id] ? accountRecord(where.id) : null) },
  permissionDefinition: {
    findMany: async (args?: { where?: { key?: { in?: string[] } } }) =>
      [{ key: KEY, scopable: true, defaultScope: "department" }].filter(
        (definition) => !args?.where?.key?.in || args.where.key.in.includes(definition.key)
      )
  },
  // Security policies (AU-18/19) read by the auth guard and /auth/me: none stored = defaults.
  adminSetting: { findUnique: async () => null },
  department: { findMany: async () => departments },
  employee: {
    findMany: async (args: { where?: Prisma.EmployeeWhereInput; include?: unknown; select?: Prisma.EmployeeSelect; skip?: number; take?: number }) => {
      // Scope resolution reads the plain tree.
      if (args?.include) {
        employeeQueries.push(args.where ?? {});
        return [];
      }
      if (args?.select?.attendanceCode) {
        return employees
          .filter((employee) => matches(employee, args.where ?? {}))
          .slice(args.skip ?? 0, (args.skip ?? 0) + (args.take ?? 50))
          .map((employee) => ({ ...employee, department: { name: employee.departmentId } }));
      }
      return employees;
    },
    groupBy: async ({ where }: { where: Prisma.EmployeeWhereInput }) => {
      const scoped = employees.filter((employee) => matches(employee, where));
      return ["active", "resigned"].map((status) => ({
        status, _count: { _all: scoped.filter((employee) => employee.status === status).length }
      }));
    },
    findUnique: async ({ where }: { where: { id: string } }) => employees.find((employee) => employee.id === where.id) ?? null,
    count: async ({ where }: { where: Prisma.EmployeeWhereInput }) => employees.filter((employee) => matches(employee, where)).length
  }
};

function fakeUser(token: string): AuthenticatedUser {
  const account = accounts[token];
  return {
    sub: token,
    roles: [],
    claims: {},
    account: {
      id: token,
      email: `${token}@helios.test`,
      displayName: token,
      employeeId: account.employeeId,
      adminRole: account.adminRole,
      accountStatus: "active",
      effectivePermissionKeys: [KEY]
    }
  };
}

describe("Data scope on /employees (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.KEYCLOAK_ISSUER = "http://127.0.0.1:9/realms/helios-e2e";

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prismaStub)
      .compile();

    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    jest.spyOn(app.get(AuthService), "verifyAuthorizationHeader").mockImplementation(async (header) => {
      const token = typeof header === "string" ? header.replace(/^Bearer\s+/i, "") : "";
      return fakeUser(token);
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  const get = (path: string, token: string) =>
    request(app.getHttpServer()).get(`/api/v1${path}`).set("Authorization", `Bearer ${token}`);

  it("lists only the caller's department (plus reports) for a department-scoped grant", async () => {
    employeeQueries.length = 0;
    const legacy = await get("/employees?view=legacy", "token-sales-department").expect(200);
    expect(Array.isArray(legacy.body)).toBe(true);
    const visible = employees.filter((employee) => matches(employee, employeeQueries[0])).map((employee) => employee.id);
    expect(visible.sort()).toEqual(["sales-head", "sales-staff"]);
  });

  it("lists everyone for a company-wide grant", async () => {
    employeeQueries.length = 0;
    await get("/employees?view=legacy", "token-company").expect(200);
    expect(employeeQueries[0]).toEqual({});
  });

  it("counts and paginates matched rows within scope", async () => {
    const response = await get("/employees?q=e-&departmentId=sales&limit=1&page=2", "token-sales-department").expect(200);
    expect(response.body).toMatchObject({
      items: [{ id: "sales-staff" }], page: 2, pageCount: 2, total: 2, limit: 1,
      counts: { all: 2, active: 1, new: 0, resigned: 1 }
    });
    const resigned = await get("/employees?filter=resigned&q=e-", "token-sales-department").expect(200);
    expect(resigned.body).toMatchObject({ items: [{ id: "sales-staff" }], total: 1, counts: { all: 2, active: 1, resigned: 1 } });
    const excluded = await get("/employees?departmentId=accounting&q=e-03", "token-sales-department").expect(200);
    expect(excluded.body).toMatchObject({ items: [], total: 0, counts: { all: 0, active: 0, resigned: 0 } });
  });

  it("validates filters, identifiers and sort fields", async () => {
    await get("/employees?filter=unknown", "token-company").expect(400);
    await get("/employees?limit=201", "token-company").expect(400);
    await get("/employees?sort=taxCode", "token-company").expect(400);
    await get("/employees?departmentId=", "token-company").expect(400);
  });

  it("returns 404 for a single employee outside the scope", async () => {
    await get("/employees/accountant", "token-sales-department").expect(404);
  });

  it("returns 404 when updating an employee outside the scope", async () => {
    await request(app.getHttpServer())
      .patch("/api/v1/employees/accountant")
      .set("Authorization", "Bearer token-sales-department")
      .send({ fullName: "Changed" })
      .expect(404);
  });

  it("exposes the caller's scopes on /auth/me", async () => {
    const response = await get("/auth/me", "token-sales-department").expect(200);
    expect(response.body.permissionScopes).toEqual({ [KEY]: "department" });
  });

  it("does not let a non-admin read another account's effective permissions", async () => {
    await get("/account-access/accounts/token-company/effective-permissions", "token-sales-department").expect(403);
  });

  it("rejects moving an employee into a department outside the scope", async () => {
    await request(app.getHttpServer())
      .patch("/api/v1/employees/sales-staff")
      .set("Authorization", "Bearer token-sales-department")
      .send({ departmentId: "accounting" })
      .expect(400);
  });
});
