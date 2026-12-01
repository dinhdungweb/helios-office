import { UnauthorizedException, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { Prisma } from "@prisma/client";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { AuthService } from "../src/modules/auth/auth.service";
import type { AuthenticatedUser } from "../src/modules/auth/auth.types";

const permission = "employees.department.manage";
const employees = [
  { id: "staff", departmentId: "hr", managerId: null },
  { id: "target", departmentId: "hr", managerId: null },
  { id: "other", departmentId: "finance", managerId: null }
];
const accounts: Record<string, AuthenticatedUser["account"]> = {
  admin: {
    id: "admin", email: "admin@example.invalid", displayName: "Admin", adminRole: "system_admin",
    employeeId: null, accountStatus: "active", effectivePermissionKeys: []
  },
  hr: {
    id: "hr", email: "hr@example.invalid", displayName: "HCNS", adminRole: "user",
    employeeId: "staff", accountStatus: "active", effectivePermissionKeys: [permission]
  },
  staff: {
    id: "staff", email: "staff@example.invalid", displayName: "Nhân viên", adminRole: "user",
    employeeId: "target", accountStatus: "active", effectivePermissionKeys: []
  }
};

describe("Employee audit history (e2e)", () => {
  let app: INestApplication;
  const findMany = jest.fn();
  const count = jest.fn();
  const employee = {
    findUnique: async ({ where }: { where: { id: string } }) => employees.find(({ id }) => id === where.id) ?? null,
    findMany: async () => employees,
    findFirst: jest.fn(async ({ where }: { where: { AND: [{ id: string }, Prisma.EmployeeWhereInput] } }) => {
      const [{ id }, scope] = where.AND;
      const found = employees.find((row) => row.id === id);
      if (!found) return null;
      return Object.keys(scope).length === 0 || scope.OR?.some((criterion) => {
        const departments = typeof criterion.departmentId === "object" ? criterion.departmentId.in : undefined;
        const ids = typeof criterion.id === "object" ? criterion.id.in : undefined;
        if (Array.isArray(departments)) return departments.includes(found.departmentId);
        if (Array.isArray(ids)) return ids.includes(found.id);
        return false;
      }) ? found : null;
    })
  };
  const auditLog = { findMany, count };

  beforeAll(async () => {
    process.env.KEYCLOAK_ISSUER = "http://127.0.0.1:9/realms/helios-e2e";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({
        employee, auditLog, $transaction: (read: (tx: { employee: typeof employee; auditLog: typeof auditLog }) => unknown) => read({ employee, auditLog }),
        adminSetting: { findUnique: async () => null },
        department: { findMany: async () => [
          { id: "hr", parentId: null, permissionStructure: "department" },
          { id: "finance", parentId: null, permissionStructure: "department" }
        ] },
        userAccount: { findUnique: async ({ where }: { where: { id: string } }) => accounts[where.id] && ({
          ...accounts[where.id], employee: employees.find(({ id }) => id === accounts[where.id]?.employeeId) ?? null,
          permissionGroup: { status: "active", permissions: accounts[where.id]?.effectivePermissionKeys, permissionScopes: { [permission]: "department" } }
        }) },
        permissionDefinition: { findMany: async () => [{ key: permission, scopable: true, defaultScope: "department" }] }
      })
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    jest.spyOn(app.get(AuthService), "verifyAuthorizationHeader").mockImplementation(async (header) => {
      const token = String(header).replace(/^Bearer /, "");
      const account = accounts[token];
      if (!account) throw new UnauthorizedException();
      return { sub: token, roles: [], claims: {}, account };
    });
  });

  beforeEach(() => {
    findMany.mockReset().mockResolvedValue([]);
    count.mockReset().mockResolvedValue(0);
    employee.findFirst.mockClear();
  });

  afterAll(async () => { await app?.close(); });

  const get = (suffix: string, account: string) => request(app.getHttpServer())
    .get(`/api/v1/employees/${suffix}`).set("Authorization", `Bearer ${account}`);

  it("requires management permission, including for the employee's own profile", async () => {
    await request(app.getHttpServer()).get("/api/v1/employees/target/audit").expect(401);
    await get("target/audit", "staff").expect(403);
    expect(employee.findFirst).not.toHaveBeenCalled();
  });

  it("checks department scope and hides missing profiles", async () => {
    await get("other/audit", "hr").expect(404);
    await get("missing/audit", "admin").expect(404);
    expect(findMany).not.toHaveBeenCalled();
    await get("target/audit", "hr").expect(200);
    await get("other/audit", "admin").expect(200);
  });

  it("projects only allowed changes and scopes both the page and total to the profile", async () => {
    const createdAt = new Date("2026-12-01T08:00:00Z");
    findMany.mockResolvedValue([
      {
        id: "update", action: "employee.update", createdAt,
        actorAccount: { displayName: "HCNS", email: "actor@example.invalid" }, employee: null,
        beforeValue: { department: { name: "Hành chính" }, profileData: { phone: "0100000000" }, taxCode: "123456" },
        afterValue: { department: { name: "Nhân sự" }, profileData: { phone: "0200000000" }, taxCode: "123457", userAccount: { keycloakSub: "private" } }
      },
      {
        id: "contact", action: "employee.contact.update", createdAt,
        actorAccount: null, employee: { fullName: "Nhân viên" },
        beforeValue: null, afterValue: { fields: ["phone", "personalEmail", "unknown"], personalEmail: "private@example.invalid" }
      }
    ]);
    count.mockResolvedValue(4);
    const response = await get("target/audit?page=2&limit=2", "hr").expect(200);
    expect(response.body).toEqual({
      items: [
        {
          id: "update", label: "Cập nhật hồ sơ", action: "employee.update", createdAt: createdAt.toISOString(), actorName: "HCNS",
          changes: [{ label: "Phòng ban", before: "Hành chính", after: "Nhân sự" }], updatedFields: ["Thông tin cá nhân"]
        },
        {
          id: "contact", label: "Cập nhật thông tin liên hệ", action: "employee.contact.update", createdAt: createdAt.toISOString(), actorName: "Nhân viên",
          changes: [], updatedFields: ["Điện thoại cá nhân", "Email cá nhân"]
        }
      ],
      total: 4, page: 2, limit: 2, pageCount: 2
    });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      skip: 2, take: 2, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      where: { OR: [
        { entityType: "Employee", entityId: "target", action: { in: expect.arrayContaining(["employee.update"]) } },
        expect.objectContaining({ OR: [
          { beforeValue: { path: ["employeeId"], equals: "target" } },
          { afterValue: { path: ["employeeId"], equals: "target" } }
        ] })
      ] }
    }));
    const { where } = findMany.mock.calls[0][0];
    expect(where.OR[0].action.in).not.toContain("salary.view");
    expect(count).toHaveBeenCalledWith({ where });
  });

  it("rejects out-of-range pagination", async () => {
    await get("target/audit?limit=201", "hr").expect(400);
    await get("target/audit?page=1000001", "hr").expect(400);
    expect(findMany).not.toHaveBeenCalled();
  });
});
