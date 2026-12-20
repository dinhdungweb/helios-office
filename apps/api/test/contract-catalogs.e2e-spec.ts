import { type INestApplication, UnauthorizedException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import * as ExcelJS from "exceljs";
import { PiiCipherService } from "../src/common/pii/pii-cipher.service";
import { catalogAmount, catalogHistory } from "../src/modules/contracts/contract-catalog-rules";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { AuthService } from "../src/modules/auth/auth.service";

describe("CT-17/18 contract catalogs (e2e)", () => {
  let app: INestApplication;
  const keys = ["permission.salary.manage", "permission.hrm-contracts.manage", "employees.department.manage"];
  const db = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    $executeRaw: jest.fn().mockResolvedValue(1),
    userAccount: { findUnique: async ({ where: { id } }: { where: { id: string } }) => ({
      adminRole: "user", accountStatus: "active", customPermissionsEnabled: true,
      customPermissions: id === "none" ? [] : id === "hr" ? ["employees.department.manage"] : keys,
      customPermissionScopes: Object.fromEntries(keys.map(key => [key, id === "limited" ? "self" : "company"]))
    }) },
    permissionDefinition: { findMany: async ({ where }: { where?: { key: { in: string[] } } }) =>
      keys.filter(key => !where || where.key.in.includes(key)).map(key => ({ key, scopable: true })) },
    adminSetting: { findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn() },
    salaryComponent: {
      findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn(), update: jest.fn(), delete: jest.fn(),
      createManyAndReturn: jest.fn(), deleteMany: jest.fn()
    },
    contractComponentSettings: { createMany: jest.fn(), findMany: jest.fn(), findUnique: jest.fn() },
    contractCatalogImport: { create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn() },
    auditLog: { create: jest.fn(), createMany: jest.fn() }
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
          id, employeeId: null, email: null, displayName: id, accountStatus: "active",
          adminRole: id === "admin" ? "system_admin" : "user", effectivePermissionKeys: id === "none" ? [] : keys
        }
      };
    });
  });
  afterAll(async () => { await app?.close(); });
  beforeEach(() => {
    jest.clearAllMocks();
    db.salaryComponent.createManyAndReturn.mockImplementation(({ data }: { data: { code: string }[] }) =>
      data.map(({ code }) => ({ code, id: code + "-id", updatedAt })).reverse());
  });
  const salary = "/api/v1/contract-catalogs/salary";
  const allowance = "/api/v1/contract-catalogs/allowance";
  const picker = "/api/v1/salary-components";
  const updatedAt = new Date("2026-12-20T10:00:00.000Z");
  const row = {
    id: "one", kind: "allowance", code: "lunch", name: "Ăn ca", status: "active",
    taxable: true, contractSettings: null, updatedAt, _count: { lines: 0, roleLines: 0 }
  };
  const get = (path: string, actor = "manager") =>
    request(app.getHttpServer()).get(path).set("Authorization", "Bearer " + actor);
  const post = (path: string, actor = "manager") =>
    request(app.getHttpServer()).post(path).set("Authorization", "Bearer " + actor);
  const edit = (path: string) => request(app.getHttpServer()).patch(path).set("Authorization", "Bearer manager");


  it("requires company salary management on both catalogs, exports and history", async () => {
    await request(app.getHttpServer()).get(salary).expect(401);
    for (const actor of ["hr", "limited"]) {
      for (const path of [salary, allowance]) {
        await get(path, actor).expect(403);
        await post(path, actor).send({ items: [{ name: "QA", amount: 1 }] }).expect(403);
        await post(path + "/export", actor).send({}).expect(403);
        await post(path + "/import", actor).expect(403);
        await get(path + "/import-history", actor).expect(403);
        await get(path + "/import-history/log", actor).expect(403);
      }
    }
    await get("/api/v1/contract-catalogs/other").expect(400);
    expect(db.salaryComponent.findMany).not.toHaveBeenCalled();
    expect(db.contractCatalogImport.findMany).not.toHaveBeenCalled();
  });

  it("validates required fields, normalized aliases and all rows before writing anything", async () => {
    await post(salary).send({ items: [{ name: "QA" }] }).expect(400);
    await post(allowance).send({ items: [{ name: "QA", amount: null }] }).expect(400);
    await post(allowance).send({ items: [{ name: "QA", amount: 1.5 }] }).expect(400);
    await post(salary).send({ items: [{ name: "A", code: "A-B" }, { name: "B", code: "!" }] }).expect(400);
    expect(db.salaryComponent.createManyAndReturn).not.toHaveBeenCalled();
  });

  it("creates distinct records when contract codes or names repeat in a form", async () => {
    const wages = await post(salary).send({ items: [{ name: "A", code: "A-B" }, { name: "B", code: "A-B" }] }).expect(201);
    expect(wages.body.items.map((v: { code: string }) => v.code)).toEqual(["A-B", "A-B"]);
    expect(wages.body.items[0].id).not.toBe(wages.body.items[1].id);
    const allowances = await post(allowance).send({ items: [{ name: "A", amount: 11 }, { name: "a ", amount: 22 }] }).expect(201);
    expect(allowances.body.items[0].id).not.toBe(allowances.body.items[1].id);
    expect(db.salaryComponent.update).not.toHaveBeenCalled();
  });

  it("does not rely on INSERT RETURNING order and stores nullable defaults and taxable choice separately", async () => {
    const result = await post(allowance).send({ items: [
      { name: "Ăn ca", amount: 170018, unit: "month", taxable: false },
      { name: "Xăng xe", amount: 0, taxable: null }
    ] }).expect(201);
    const [a, b] = result.body.items;
    expect(a).toMatchObject({ code: "an_ca", amount: 170018, unit: "month", taxable: false });
    expect(b).toMatchObject({ code: "xang_xe", amount: 0, unit: null, taxable: null });
    const { data: [first, second] } = db.contractComponentSettings.createMany.mock.calls[0][0];
    expect(first).toMatchObject({ id: a.id, taxSpecified: true, amount: expect.stringMatching(/^pii:v1:/) });
    expect(second).toMatchObject({ id: b.id, taxSpecified: false });
    const pii = app.get(PiiCipherService);
    expect(pii.decryptAmount(first.amount, catalogAmount)).toBe(170018);
    expect(pii.decryptAmount(second.amount, catalogAmount)).toBe(0);
    expect(JSON.stringify(db.auditLog.createMany.mock.calls)).not.toContain("170018");
    const saved = await post(salary).send({ items: [{ code: "QA_18", name: "Lương thử" }] }).expect(201);
    expect(saved.body.items[0].amount).toBeNull();
  });

  it("exposes defaults only to salary editors and blocks bypasses of the catalog version check", async () => {
    db.salaryComponent.findMany.mockResolvedValueOnce([row]).mockResolvedValueOnce([row]);
    const amount = app.get(PiiCipherService).encryptAmount(170018, catalogAmount);
    db.contractComponentSettings.findMany.mockResolvedValueOnce([{ id: row.id, amount, unit: "year" }]);
    expect((await get(picker, "hr").expect(200)).body[0]).not.toHaveProperty("amount");
    expect(db.contractComponentSettings.findMany).not.toHaveBeenCalled();
    expect((await get(picker).expect(200)).body[0]).toMatchObject({ amount: 170018, unit: "year" });
    const managed = { ...row, contractSettings: { id: row.id } };
    db.salaryComponent.findUnique.mockResolvedValueOnce(managed).mockResolvedValueOnce(managed);
    await edit(picker + "/one").send({ kind: "salary" }).expect(409);
    await request(app.getHttpServer()).delete(picker + "/one").set("Authorization", "Bearer manager").expect(409);
    expect(db.salaryComponent.delete).not.toHaveBeenCalled();
    expect(db.salaryComponent.update).not.toHaveBeenCalled();
  });

  it("denies every legacy catalog mutation outside the company even before checking for metadata", async () => {
    await post(picker, "limited").send({ name: "Mức thử", kind: "salary" }).expect(403);
    const target = picker + "/old";
    await request(app.getHttpServer()).patch(target).set("Authorization", "Bearer limited").send({ status: "archived" }).expect(403);
    await request(app.getHttpServer()).delete(target).set("Authorization", "Bearer limited").expect(403);
    expect(db.salaryComponent.findUnique).not.toHaveBeenCalled();
    expect(db.salaryComponent.update).not.toHaveBeenCalled();
    expect(db.salaryComponent.delete).not.toHaveBeenCalled();
  });

  it("returns active defaults to scoped editors, and archived defaults only to company managers", async () => {
    const archived = { ...row, id: "old", status: "archived" };
    const amount = app.get(PiiCipherService).encryptAmount(0, catalogAmount);
    const defaults = [{ id: row.id, amount, unit: "month" }, { id: archived.id, amount, unit: "year" }];
    const path = picker + "?includeArchived=true";
    for (const actor of ["limited", "manager", "admin"]) {
      db.salaryComponent.findMany.mockResolvedValueOnce([row, archived]);
      db.contractComponentSettings.findMany.mockResolvedValueOnce(defaults);
      const [active, old] = (await get(path, actor).expect(200)).body;
      expect(active).toMatchObject({ amount: 0, unit: "month" });
      if (actor === "limited") {
        expect(db.contractComponentSettings.findMany.mock.calls[0][0].where.id.in).toEqual([row.id]);
        expect(old).not.toHaveProperty("amount");
        expect(old).not.toHaveProperty("unit");
      } else expect(old).toMatchObject({ amount: 0, unit: "year" });
    }
  });

  it("locks all seeded salary identities in both catalogs while allowing a default amount change", async () => {
    for (const code of ["basic", "hourly", "daily"]) {
      const system = { ...row, kind: "salary", code, name: "Lương " + code, id: "salcomp-" + code };
      db.salaryComponent.findMany.mockResolvedValueOnce([system]);
      expect((await get(salary).expect(200)).body.items[0].system).toBe(true);
      for (const patch of [{ code: "Changed" }, { name: "Changed" }]) {
        db.salaryComponent.findMany.mockResolvedValueOnce([system]).mockResolvedValueOnce([]);
        await edit(salary + "/" + system.id).send({ updatedAt, ...patch }).expect(409);
      }
      db.salaryComponent.findMany.mockResolvedValueOnce([system]);
      await post(salary + "/delete").send({ items: [{ id: system.id, updatedAt }] }).expect(409);
      db.salaryComponent.findUnique.mockResolvedValueOnce(system).mockResolvedValueOnce(system);
      await request(app.getHttpServer()).delete(picker + "/" + system.id).set("Authorization", "Bearer manager").expect(409);
      const settings = { amount: app.get(PiiCipherService).encryptAmount(180019, catalogAmount), unit: null, taxSpecified: false };
      db.salaryComponent.findMany.mockResolvedValueOnce([system]).mockResolvedValueOnce([]);
      db.salaryComponent.update.mockResolvedValueOnce({ ...system, contractSettings: settings });
      const response = await edit(salary + "/" + system.id).send({ updatedAt, amount: 180019 }).expect(200);
      expect(response.body).toMatchObject({ code, name: system.name, system: true, amount: 180019 });
      const write = db.salaryComponent.update.mock.calls.at(-1)![0].data;
      expect(write).not.toHaveProperty("name");
      expect(write).not.toHaveProperty("code");
    }
    expect(db.salaryComponent.delete).not.toHaveBeenCalled();
    expect(db.salaryComponent.deleteMany).not.toHaveBeenCalled();
  });

  it("rejects alias and name collisions through the legacy endpoint even on unconfigured items", async () => {
    const existing = [{ ...row, kind: "salary", code: "QA-BONUS" }, row];
    db.salaryComponent.findMany.mockResolvedValueOnce(existing).mockResolvedValueOnce(existing).mockResolvedValueOnce(existing);
    await post(picker).send({ name: "Thử", code: "qa_bonus", kind: "salary" }).expect(409);
    await post(picker).send({ name: "ĂN  CA", kind: "allowance" }).expect(409);
    const custom = { ...row, id: "custom", kind: "salary", code: "custom" };
    db.salaryComponent.findUnique.mockResolvedValueOnce(custom).mockResolvedValueOnce(custom);
    await edit(picker + "/custom").send({ code: "qa_bonus" }).expect(409);
    expect(db.salaryComponent.update).not.toHaveBeenCalled();
  });

  it("validates appended rows before updating the original, and rejects stale submissions", async () => {
    const path = allowance + "/one";
    db.salaryComponent.findMany.mockResolvedValueOnce([row]);
    await edit(path).send({ status: "archived", updatedAt: new Date(0) }).expect(409);
    db.salaryComponent.findMany.mockResolvedValueOnce([row]).mockResolvedValueOnce([]);
    await edit(path).send({ amount: 20, updatedAt, append: [{ name: row.name, amount: null }] }).expect(400);
    expect(db.salaryComponent.update).not.toHaveBeenCalled();
    db.salaryComponent.findMany.mockResolvedValueOnce([row]).mockResolvedValueOnce([]);
    db.salaryComponent.update.mockResolvedValueOnce({ ...row, status: "archived" });
    await edit(path).send({ status: "archived", updatedAt, append: [{ name: "Phụ cấp 2", amount: 55 }] }).expect(200);
    expect(db.salaryComponent.update).toHaveBeenCalledTimes(1);
    expect(db.salaryComponent.update.mock.calls[0][0].data).not.toHaveProperty("contractSettings");
    expect(db.salaryComponent.createManyAndReturn).toHaveBeenCalledTimes(1);
  });

  it("cannot delete a batch when a salary profile or employee role references a selected component", async () => {
    const items = [{ id: "one", updatedAt }, { id: "two", updatedAt }];
    for (const _count of [{ lines: 1, roleLines: 0 }, { lines: 0, roleLines: 1 }]) {
      db.salaryComponent.findMany.mockResolvedValueOnce([row, { ...row, id: "two", _count }]);
      await post(allowance + "/delete").send({ items }).expect(409);
    }
    expect(db.salaryComponent.deleteMany).not.toHaveBeenCalled();
    db.salaryComponent.findMany.mockResolvedValueOnce([row, { ...row, id: "two" }]);
    db.salaryComponent.deleteMany.mockResolvedValueOnce({ count: 2 });
    await post(allowance + "/delete").send({ items }).expect(200, { count: 2 });
    expect(db.auditLog.createMany).toHaveBeenCalledTimes(1);
  });

  it("accepts valid rows without overwriting duplicates, persists encrypted detail and scopes history to its kind", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Sheet1");
    sheet.addRows([["Mức", "Tên"], ["170,018", "Đi lại"], [0, "Ăn ca"], [-1, "Sai"], [1, "Bỏ qua"]]);
    db.salaryComponent.findMany.mockResolvedValueOnce([row]);
    db.contractCatalogImport.create.mockResolvedValueOnce({ id: "run" });
    const response = await post(allowance + "/import")
      .field("mapping", JSON.stringify({ amount: "A", name: "B" })).field("startRow", "2").field("endRow", "4")
      .attach("file", Buffer.from(await workbook.xlsx.writeBuffer()), "qa.xlsx").expect(200);
    expect(response.body).toMatchObject({ id: "run", imported: 2, skipped: 0, failed: 1, total: 3, createdBy: "manager" });
    expect(response.body.rows.map((r: { status: string }) => r.status)).toEqual(["success", "success", "error"]);
    expect(response.body.fields).toEqual(["amount", "name"]);
    expect(response.body.rows[0].values).toEqual(["170,018", "Đi lại"]);
    expect(db.contractComponentSettings.createMany.mock.calls[0][0].data[0].unit).toBe("month");
    const { data } = db.contractCatalogImport.create.mock.calls[0][0];
    expect(data.payload).toMatch(/^pii:v1:/);
    expect(JSON.stringify([data, db.auditLog.create.mock.calls, db.auditLog.createMany.mock.calls])).not.toContain("170,018");
    db.contractCatalogImport.findMany.mockResolvedValueOnce([]);
    await get(allowance + "/import-history").expect(200);
    expect(db.contractCatalogImport.findMany.mock.calls[0][0].select).not.toHaveProperty("payload");
    db.contractCatalogImport.findFirst.mockResolvedValueOnce({ id: "run", payload: data.payload }).mockResolvedValueOnce(null);
    const detail = await get(allowance + "/import-history/run").expect(200);
    expect(detail.body).toEqual({ id: "run", fields: ["amount", "name"], rows: response.body.rows });
    await get(salary + "/import-history/run").expect(404);
    expect(db.contractCatalogImport.findFirst.mock.calls[1][0].where).toEqual({ kind: "salary", id: "run" });
  });

  it("reads previous encrypted array payloads in the original complete field order", async () => {
    const rows = [{ row: 2, messages: [], status: "success", values: ["A1", "Lương cũ", "", "Hoạt động"] }];
    const payload = app.get(PiiCipherService).encrypt(JSON.stringify(rows), catalogHistory);
    db.contractCatalogImport.findFirst.mockResolvedValueOnce({ id: "old", payload });
    await get(salary + "/import-history/old").expect(200, {
      id: "old", fields: ["code", "name", "amount", "status"], rows
    });
  });

  it("isolates normalized salary key collisions without replacing the earlier salary", async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet("Sheet1").addRows([["Tên", "Mã"], ["Thử", "A-B"]]);
    db.salaryComponent.findMany.mockResolvedValueOnce([{ code: "A_B", kind: "salary", name: "Đã có" }]);
    db.contractCatalogImport.create.mockResolvedValueOnce({ id: "salary-run" });
    const response = await post(salary + "/import")
      .field("mapping", JSON.stringify({ code: "B", name: "A" }))
      .attach("file", Buffer.from(await workbook.xlsx.writeBuffer()), "qa.xlsx").expect(200);
    expect(response.body).toMatchObject({ imported: 1, skipped: 0, fields: ["code", "name"] });
    expect(response.body.rows[0].values).toEqual(["A-B", "Thử"]);
    expect(response.body.rows[0].messages).toEqual([]);
    expect(db.salaryComponent.createManyAndReturn.mock.calls[0][0].data[0].code).toBe("A-B_2");
    expect(db.contractComponentSettings.createMany.mock.calls[0][0].data[0].displayCode).toBe("A-B");
    expect(db.salaryComponent.update).not.toHaveBeenCalled();
  });
});
