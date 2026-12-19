import { type INestApplication, UnauthorizedException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { AuthService } from "../src/modules/auth/auth.service";
import { SalaryProfilesService } from "../src/modules/salary-profiles/salary-profiles.service";

describe("HR-04 salary grades and employee choices (e2e)", () => {
  let app: INestApplication;
  const hr = "employees.department.manage";
  const pay = "permission.salary.manage";
  const keys = [hr, pay];
  const catalog = "/api/v1/salary-grades";
  const picker = "/api/v1/employees/qa/salary-grades";
  const profiles = "/api/v1/employees/qa/salary-profiles";
  const grade = {
    code: "QA", name: "QA mức 1", positionIds: ["p", "p2"], description: null, kind: "fixed", editable: false,
    status: "active", levels: [{ level: 1, months: 12, amount: 1820164 }]
  };
  const component = { id: "gross", name: "CB", kind: "salary", code: "basic", status: "active" };
  const employee = { id: "qa", endDate: null, positionId: "p", departmentId: "dept", salaryForm: "grade" };
  const updatedAt = new Date("2026-12-19T05:00:00Z");
  const db = {
    $queryRaw: jest.fn().mockResolvedValue([employee]),
    userAccount: { findUnique: async ({ where: { id } }: { where: { id: string } }) => ({
      adminRole: "user", accountStatus: "active", customPermissionsEnabled: true,
      customPermissions: id === "hr" ? [hr] : id === "pay" ? [pay] : keys,
      customPermissionScopes: {
        [hr]: id === "no-hr-scope" ? "department" : "company",
        [pay]: ["limited", "no-pay-scope"].includes(id) ? "self" : "company"
      }
    }) },
    permissionDefinition: { findMany: async ({ where }: { where?: { key: { in: string[] } } }) =>
      keys.filter(key => !where || where.key.in.includes(key)).map(key => ({ key, scopable: true })) },
    adminSetting: { findUnique: async () => null },
    department: { findMany: async () => [] },
    employee: { findUnique: async () => employee, findMany: async () => [], count: async () => 0 },
    employeeTermination: { findFirst: async () => null },
    employeeWorkHistory: { create: jest.fn() },
    jobPosition: { findMany: async () => [{ id: "p", name: "QA", code: "QA" }], count: jest.fn().mockResolvedValue(2) },
    salaryComponent: { findMany: async () => [component] },
    salaryGrade: {
      findMany: jest.fn(), create: jest.fn(), findFirst: jest.fn(), update: jest.fn(), findUnique: jest.fn()
    },
    salaryProfile: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn().mockResolvedValue({ id: "rev" }) },
    salaryProfileLine: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    auditLog: { create: jest.fn() }
  };

  beforeAll(async () => {
    process.env.KEYCLOAK_ISSUER = "http://127.0.0.1:9/realms/helios-e2e";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService).useValue({
        ...db, $transaction: (run: (tx: typeof db) => Promise<unknown>) => run(db)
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
          id, employeeId: id === "limited" ? "qa" : null, email: null, displayName: id, accountStatus: "active",
          adminRole: "user", effectivePermissionKeys: keys
        }
      };
    });
  });
  afterAll(async () => { await app?.close(); });

  const get = (path: string, actor = "both") => request(app.getHttpServer()).get(path).set("Authorization", "Bearer " + actor);
  const create = (body: object, actor = "both") =>
    request(app.getHttpServer()).post(catalog).set("Authorization", "Bearer " + actor).send(body);
  const update = (body: object, actor = "both") =>
    request(app.getHttpServer()).patch(catalog + "/g").set("Authorization", "Bearer " + actor).send(body);
  const choose = (line: object) => request(app.getHttpServer()).patch(profiles).set("Authorization", "Bearer both")
    .send({ expectedVersions: [], retireIds: [], groups: [{ effectiveFrom: "2026-12-15", lines: [line] }] });

  it("requires company salary management to list, configure and disable grades", async () => {
    await request(app.getHttpServer()).get(catalog).expect(401);
    for (const actor of ["hr", "limited"]) {
      await get(catalog, actor).expect(403);
      await create(grade, actor).expect(403);
      await update({ status: "archived", updatedAt }, actor).expect(403);
    }
    expect(db.salaryGrade.findMany).not.toHaveBeenCalled();
    expect(db.salaryGrade.create).not.toHaveBeenCalled();
    expect(db.salaryGrade.update).not.toHaveBeenCalled();
  });

  it("checks both HR and salary scopes and refuses to browse unrelated positions", async () => {
    await get(picker).expect(400);
    const path = picker + "?positionId=p";
    await get(path, "pay").expect(403);
    await get(path, "hr").expect(403);
    await get(path, "no-pay-scope").expect(403);
    await get(path, "no-hr-scope").expect(404);
    await get(picker + "?positionId=p2", "limited").expect(403);
    expect(db.salaryGrade.findMany).not.toHaveBeenCalled();
    db.salaryGrade.findMany.mockResolvedValueOnce([]);
    await get(path, "limited").expect(200, { items: [], componentId: "gross" });
    expect(db.salaryGrade.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: "active", positions: { some: { positionId: "p", position: { status: "active" } } } }
    }));
  });

  it("blocks duplicate levels, stale revisions and unavailable positions before mutation", async () => {
    await create({ ...grade, levels: [grade.levels[0], grade.levels[0]] }).expect(400);
    db.jobPosition.count.mockResolvedValueOnce(1);
    await create(grade).expect(400);
    await update({ status: "active" }).expect(400);
    db.salaryGrade.findUnique.mockResolvedValueOnce({ updatedAt });
    await update({ status: "archived", updatedAt: "2026-12-18T04:04:04.000Z" }).expect(409);
    expect(db.salaryGrade.create).not.toHaveBeenCalled();
    expect(db.salaryGrade.update).not.toHaveBeenCalled();
  });

  it("stores a catalogue, selects an exact step, reopens, calculates, then archives without repricing history", async () => {
    const { positionIds, ...other } = grade;
    const positions = positionIds.map(positionId => ({ positionId }));
    const record = { ...other, id: "g", positions, updatedAt };
    db.salaryGrade.create.mockImplementation(({ data }) => ({
      ...record, levels: data.levels.create.map((step: object) => ({ min: null, max: null, ...step }))
    }));
    const created = await create(grade, "pay").expect(201);
    expect(created.body).toMatchObject({ ...grade, id: "g", updatedAt: updatedAt.toISOString() });
    const stored = db.salaryGrade.create.mock.results.at(-1)!.value;
    expect(stored.levels[0].amount).toMatch(/^pii:v1:/);
    db.salaryGrade.findMany.mockResolvedValueOnce([stored]);
    expect((await get(catalog, "pay").expect(200)).body.items).toEqual([created.body]);
    const choice = { id: "g", code: grade.code, name: grade.name, kind: "fixed", editable: false, levels: stored.levels };
    db.salaryGrade.findMany.mockResolvedValueOnce([choice]);
    await get(picker + "?positionId=p", "limited").expect(200, { componentId: "gross", items: [{ ...choice, levels: grade.levels }] });
    db.salaryGrade.findFirst.mockResolvedValue(choice);
    const line = { componentId: "gross", amount: 1820164, gradeId: "g", gradeLevel: 1 };
    await choose({ ...line, amount: 0 }).expect(409);
    await choose({ ...line, gradeId: undefined }).expect(400);
    await choose({ ...line, gradeName: "Untrusted value" }).expect(200, { added: 1, retired: 0 });
    const metadata = db.salaryProfileLine.updateMany.mock.calls.at(-1)![0];
    expect(metadata).toEqual({
      where: { salaryProfileId: "rev", componentId: "gross" },
      data: { gradeId: "g", gradeCode: "QA", gradeLevel: 1, gradeName: grade.name, gradePositionId: "p" }
    });
    const revision = db.salaryProfile.create.mock.calls.at(-1)![0].data;
    const savedLine = revision.lines.create[0];
    expect(savedLine.amount).toMatch(/^pii:v1:/);
    db.salaryProfile.findMany.mockResolvedValue([{ ...revision, id: "rev", lines: [{ ...savedLine, ...metadata.data, component, id: "l" }] }]);
    db.salaryGrade.findUnique.mockResolvedValueOnce(stored);
    db.salaryGrade.update.mockResolvedValueOnce({ ...stored, status: "archived" });
    await update({ status: "archived", updatedAt }, "pay").expect(200);
    const history = await get(profiles, "both").expect(200);
    expect(history.body.history[0].lines[0]).toMatchObject({ ...line, ...metadata.data });
    const payroll = await app.get(SalaryProfilesService).salaryAt("qa", "2026-12-20");
    expect(payroll?.basicSalary).toEqual(1820164);
    expect(JSON.stringify(db.auditLog.create.mock.calls)).not.toContain("1820164");
    expect(JSON.stringify(db.employeeWorkHistory.create.mock.calls)).not.toContain("1820164");
  });

  it("encrypts the base, checks submitted amounts, then recalculates all levels for a new base", async () => {
    const input = {
      ...grade, kind: "coefficient", baseAmount: 2000000,
      levels: [1.5, 1.75, 2].map((coefficient, index) => ({ level: index + 1, months: 12, coefficient }))
    };
    await create({ ...input, baseAmount: undefined }).expect(400);
    await create({ ...input, levels: [{ ...input.levels[0], amount: 2000001 }] }).expect(400);
    await create({ ...input, levels: [{ ...input.levels[0], coefficient: 0.0000001 }] }).expect(400);
    const record = { id: "g", updatedAt, ...grade, positions: [{ positionId: "p" }, { positionId: "p2" }] };
    const write = ({ data }: { data: { baseAmount: string; levels: { create: object[] } } }) => ({
      ...record, kind: "coefficient", baseAmount: data.baseAmount,
      levels: data.levels.create.map(step => ({ min: null, max: null, ...step }))
    });
    db.salaryGrade.create.mockImplementationOnce(write);
    const created = await create(input).expect(201);
    expect(created.body.baseAmount).toBe(2000000);
    expect(created.body.levels).toEqual(input.levels.map(level => ({ ...level, amount: 2000000 * level.coefficient })));
    const stored = db.salaryGrade.create.mock.results.at(-1)!.value;
    expect(stored.baseAmount).toMatch(/^pii:v1:/);
    db.salaryGrade.findUnique.mockResolvedValueOnce(stored);
    db.salaryGrade.update.mockImplementationOnce(write);
    const edited = await update({ baseAmount: 2100000, updatedAt }).expect(200);
    expect(edited.body.baseAmount).toBe(2100000);
    expect(edited.body.levels).toEqual(input.levels.map(level => ({ ...level, amount: 2100000 * level.coefficient })));
    expect(JSON.stringify(db.auditLog.create.mock.calls)).not.toMatch(/2000000|2100000|3500000|3675000/);
  });
});
