import { UnauthorizedException, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { AuthService } from "../src/modules/auth/auth.service";
import type { AuthenticatedUser } from "../src/modules/auth/auth.types";

const person = {
  id: "coworker", code: "HL-001", fullName: "Nguyễn Mai", title: "Kế toán",
  department: { name: "Tài chính" }, workEmail: "mai@helios.example", workPhone: "123", avatarUrl: null
};
const user: AuthenticatedUser = {
  sub: "staff", roles: [], claims: {},
  account: {
    id: "staff", email: "staff@example.invalid", displayName: "Staff", employeeId: "me",
    adminRole: "user", accountStatus: "active", effectivePermissionKeys: []
  }
};
const working = { in: ["active", "onboarding", "offboarding"] };
const privateFields = {
  profileData: { phone: "0912345678", personalEmail: "private@example.invalid" },
  userAccount: { email: "login@example.invalid", accountStatus: "active" },
  taxCode: "encrypted-value",
  attendanceCode: "private-code"
};

describe("Employee directory (e2e)", () => {
  let app: INestApplication;
  const findMany = jest.fn();
  const count = jest.fn();

  beforeAll(async () => {
    process.env.KEYCLOAK_ISSUER = "http://127.0.0.1:9/realms/helios-e2e";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({
        employee: { findMany, count },
        $transaction: (queries: Promise<unknown>[]) => Promise.all(queries),
        adminSetting: { findUnique: async () => null },
        userAccount: { findUnique: async () => user.account },
        permissionDefinition: { findMany: async () => [] }
      })
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    jest.spyOn(app.get(AuthService), "verifyAuthorizationHeader").mockImplementation(async (header) => {
      if (header === "Bearer staff") return user;
      if (header === "Bearer unlinked") return { ...user, account: { ...user.account!, employeeId: null } };
      throw new UnauthorizedException();
    });
  });

  beforeEach(() => {
    findMany.mockReset().mockImplementation(async ({ select }: { select: Record<string, unknown> }) => {
      const record = { ...person, ...privateFields };
      return [Object.fromEntries(Object.entries(record).filter(([key]) => select[key]))];
    });
    count.mockReset().mockResolvedValue(51);
  });

  afterAll(async () => {
    await app?.close();
  });

  const get = (path: string, account = "staff") => request(app.getHttpServer()).get(`/api/v1${path}`).set("Authorization", `Bearer ${account}`);

  it("requires login even when requesting a picker", async () => {
    await request(app.getHttpServer()).get("/api/v1/directory").expect(401);
    await request(app.getHttpServer()).get("/api/v1/directory?purpose=delegation").expect(401);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("paginates the work fields for a regular employee, with a literal case-insensitive search", async () => {
    const response = await get("/directory?page=2&limit=50&q=T%C3%A0i%25").expect(200);
    expect(response.body).toEqual({ items: [person], total: 51, page: 2, limit: 50, pageCount: 2 });
    const contains = { contains: "Tài\\%", mode: "insensitive" };
    const where = { status: working, OR: [
      { fullName: contains }, { code: contains }, { title: contains }, { department: { name: contains } }
    ] };
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where, skip: 50, take: 50, orderBy: [{ fullName: "asc" }, { id: "asc" }]
    }));
    expect(count).toHaveBeenCalledWith({ where });
    await get("/employees").expect(403);
  });

  it("validates picker purpose, search length and page size", async () => {
    await get("/directory?purpose=other").expect(400);
    await get("/directory?limit=201").expect(400);
    await get("/directory?page=1000001").expect(400);
    await get(`/directory?q=${"x".repeat(101)}`).expect(400);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("preserves the old request picker fields and excludes self and inactive accounts", async () => {
    const legacy = await get("/requests/participants").expect(200);
    const current = await get("/directory?purpose=participants").expect(200);
    expect(current.body).toEqual(legacy.body);
    expect(current.body).toEqual([{ id: person.id, code: person.code, fullName: person.fullName }]);
    expect(findMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { status: working, id: { not: "me" }, userAccount: { accountStatus: "active" } }
    }));
    await get("/directory?purpose=participants", "unlinked").expect(403);
    await get("/directory", "unlinked").expect(200);
  });

  it("preserves the delegation picker shape, account filter and result cap", async () => {
    const legacy = await get("/delegations/candidates?q=Mai").expect(200);
    const current = await get("/directory?purpose=delegation&q=Mai").expect(200);
    expect(current.body).toEqual(legacy.body);
    expect(current.body).toEqual([{
      code: person.code, id: person.id, fullName: person.fullName, title: person.title, department: person.department
    }]);
    const contains = { contains: "Mai", mode: "insensitive" };
    expect(findMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { status: working, userAccount: { accountStatus: "active" }, OR: [{ fullName: contains }, { code: contains }] },
      select: { id: true, code: true, fullName: true, title: true, department: { select: { id: true, name: true } } },
      take: 20
    }));
  });
});
