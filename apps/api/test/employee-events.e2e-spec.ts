import { UnauthorizedException, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { Prisma } from "@prisma/client";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { companyDay } from "../src/modules/approvals/engine/company-day";
import { AuthService } from "../src/modules/auth/auth.service";
import { EMPLOYEE_EVENTS_PERMISSION as permission } from "../src/modules/employees/employee-events.service";

const today = companyDay().toISOString().slice(0, 10);
const employees = ["sales", "finance"].map((departmentId) => ({
  id: departmentId + "-employee",
  departmentId,
  managerId: null,
  fullName: departmentId,
  startDate: new Date("2020" + today.slice(4)),
  endDate: null,
  profileData: { birthDate: "2000" + today.slice(4), phone: "0911111111" }
}));
const departments = ["sales", "finance"].map((id) => ({ id, parentId: null, permissionStructure: "department" }));
const findEmployees = jest.fn(async ({ where }: { where?: Prisma.EmployeeWhereInput } = {}) => {
  const scope = Array.isArray(where?.AND) ? where.AND[0] : undefined;
  if (!scope?.OR) return employees;
  return employees.filter((employee) => scope.OR?.some((part) => [part.id, part.departmentId].some((filter) =>
    filter && typeof filter === "object" && "in" in filter && Array.isArray(filter.in) &&
    (filter.in.includes(employee.id) || filter.in.includes(employee.departmentId))
  )));
});
const prisma = {
  $connect: async () => undefined,
  $disconnect: async () => undefined,
  adminSetting: { findUnique: async () => null },
  employee: {
    findMany: findEmployees,
    findUnique: async ({ where }: { where: { id: string } }) => employees.find((employee) => employee.id === where.id) ?? null
  },
  department: { findMany: async () => departments },
  userAccount: {
    findUnique: async ({ where }: { where: { id: string } }) => ({
      id: where.id, adminRole: "user", accountStatus: "active", customPermissionsEnabled: false,
      permissionGroup: {
        status: "active", permissions: where.id === "hr" ? [permission] : [], permissionScopes: { [permission]: "department" }
      }
    })
  },
  permissionDefinition: { findMany: async () => [{ key: permission, scopable: true, defaultScope: "department" }] }
};

describe("Employee events (e2e)", () => {
  let app: INestApplication;
  const path = "/api/v1/employees/upcoming-events";

  beforeAll(async () => {
    process.env.KEYCLOAK_ISSUER = "http://127.0.0.1:9/realms/helios-e2e";
    const module = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(PrismaService).useValue(prisma).compile();
    app = module.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    jest.spyOn(app.get(AuthService), "verifyAuthorizationHeader").mockImplementation(async (header) => {
      const id = String(header).match(/^Bearer (admin|hr|staff)$/)?.[1];
      if (!id) throw new UnauthorizedException();
      return {
        sub: id, roles: [], claims: {},
        account: {
          id, email: `${id}@example.invalid`, displayName: id, accountStatus: "active",
          adminRole: id === "admin" ? "system_admin" : "user", employeeId: id === "hr" ? "sales-employee" : null,
          effectivePermissionKeys: id === "hr" ? [permission] : []
        }
      };
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  it("requires an authenticated account and the dashboard widget permission", async () => {
    const server = request(app.getHttpServer());
    await server.get(path).expect(401);
    await server.get(path).set("Authorization", "Bearer staff").expect(403);
  });

  it("returns events only from the HR department scope with no source dates or private data", async () => {
    const server = request(app.getHttpServer());
    const scoped = await server.get(path).set("Authorization", "Bearer hr").expect(200).expect("Cache-Control", "private, no-store");
    expect(scoped.body).toEqual({
      today, events: [
        { employeeId: "sales-employee", name: "sales", type: "birthday", date: today },
        { employeeId: "sales-employee", name: "sales", type: "work_anniversary", date: today }
      ]
    });
    const admin = await server.get(path).set("Authorization", "Bearer admin").expect(200);
    expect(admin.body.events).toHaveLength(4);
    expect(findEmployees).toHaveBeenCalledWith(expect.objectContaining({ select: {
      id: true, fullName: true, startDate: true, endDate: true, profileData: true
    } }));
  });
});
