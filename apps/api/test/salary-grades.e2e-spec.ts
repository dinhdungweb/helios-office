import { type INestApplication, UnauthorizedException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { Prisma } from "@prisma/client";
import * as ExcelJS from "exceljs";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PiiCipherService } from "../src/common/pii/pii-cipher.service";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { AuthService } from "../src/modules/auth/auth.service";
import { positionSalaryFields } from "../src/modules/salary-profiles/salary-grade-rules";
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
    jobPosition: {
      findMany: async () => [{ id: "p", name: "QA", code: "QA" }], count: jest.fn().mockResolvedValue(2), create: jest.fn()
    },
    jobPositionSettings: { create: jest.fn() },
    jobTitle: { findMany: jest.fn() },
    permissionGroup: { findMany: jest.fn() },
    salaryComponent: { findMany: async () => [component] },
    salaryGrade: {
      findMany: jest.fn(), create: jest.fn(), findFirst: jest.fn(), update: jest.fn(), findUnique: jest.fn(),
      createManyAndReturn: jest.fn(), deleteMany: jest.fn()
    },
    salaryGradeImport: { create: jest.fn(), findMany: jest.fn(), findUnique: jest.fn() },
    salaryGradeLevel: { createMany: jest.fn() },
    salaryGradePosition: { createMany: jest.fn() },
    salaryProfile: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn().mockResolvedValue({ id: "rev" }) },
    salaryProfileLine: { updateMany: jest.fn().mockResolvedValue({ count: 1 }), findFirst: jest.fn() },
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
          id, employeeId: id === "limited" ? "qa" : null, email: null, displayName: id,
          accountStatus: id === "inactive-admin" ? "closed" : "active",
          adminRole: ["admin", "inactive-admin"].includes(id) ? "system_admin" : "user", effectivePermissionKeys: keys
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

  const transfer = (method: "get" | "post" | "delete", endpoint: string, actor = "both") =>
    request(app.getHttpServer())[method](catalog + "/" + endpoint).set("Authorization", "Bearer " + actor);


  it("allows only active system administrators to use the position shortcut", async () => {
    await request(app.getHttpServer()).get(catalog + "/position-options").expect(401);
    for (const actor of ["hr", "pay", "limited", "both", "inactive-admin"]) {
      await transfer("get", "position-options", actor).expect(403);
      await transfer("post", "positions", actor).send({ name: "Vị trí thử" }).expect(403);
    }
    expect(db.jobTitle.findMany).not.toHaveBeenCalled();
    expect(db.permissionGroup.findMany).not.toHaveBeenCalled();
    expect(db.jobPosition.create).not.toHaveBeenCalled();
  });

  it("only returns active position references, omitting salary and group permissions", async () => {
    const titles = [{ id: "title", name: "Chuyên viên" }];
    const groups = [{ id: "group", name: "Nhân viên" }];
    db.jobTitle.findMany.mockResolvedValueOnce(titles);
    db.permissionGroup.findMany.mockResolvedValueOnce(groups);
    const positionRows = [
      { id: "a", name: "A", code: "A", settings: null },
      { id: "b", name: "B", code: "B", settings: { parentId: "a" } },
      { id: "c", name: "C", code: "C", settings: { parentId: "archived" } }
    ];
    const positions = jest.spyOn(db.jobPosition, "findMany").mockResolvedValueOnce(positionRows);
    try {
      await transfer("get", "position-options", "admin").expect(200, {
        titles, groups, parents: [{ id: "a", parentId: null }, { id: "b", parentId: "a" }, { id: "c", parentId: null }]
      });
      const options = { where: { status: "active" }, select: { id: true, name: true }, orderBy: { name: "asc" } };
      expect(db.jobTitle.findMany).toHaveBeenCalledWith(options);
      expect(db.permissionGroup.findMany).toHaveBeenCalledWith(options);
      expect(positions).toHaveBeenCalledWith({
        ...options, select: { id: true, settings: { select: { parentId: true } } }
      });
    } finally {
      positions.mockRestore();
    }
  });

  it("rejects invalid ranges, duplicate names and codes, and inactive references before creating a position", async () => {
    const createPosition = (fields: object) => transfer("post", "positions", "admin").send({ name: "Tạo thử", ...fields });
    for (const fields of [
      { name: "  " }, { salaryMin: 100, salaryMax: 99 }, { salaryMin: -1 }, { salaryMax: 0.5 },
      { salaryMin: 1000000000000 }, { salaryMax: "2000000" }, { parentId: "invalid ID" },
      { permissionGroupId: ["untrusted"] }, { titleId: "" }
    ]) await createPosition(fields).expect(400);
    await createPosition({ code: "qa" }).expect(409);
    await createPosition({ name: " QA " }).expect(409);
    for (const field of ["parentId", "titleId", "permissionGroupId"]) {
      db.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
      await createPosition({ [field]: "archived" }).expect(409);
      expect(db.$queryRaw.mock.calls.at(-1)![0].join("")).toContain(`"status" = 'active' FOR SHARE`);
    }
    expect(db.jobPosition.create).not.toHaveBeenCalled();
    expect(db.jobPositionSettings.create).not.toHaveBeenCalled();
  });

  it("creates a position atomically, storing the group only as metadata and encrypting both salary bounds", async () => {
    const refs = { parentId: "parent", titleId: "title", permissionGroupId: "group" };
    const position = { id: "p-new", code: "POS-0002", name: "Nhân sự" };
    const options = jest.spyOn(db.jobPosition, "findMany")
      .mockResolvedValueOnce([{ id: "p", code: "pos-0001", name: "Kế toán" }]);
    db.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: "parent" }])
      .mockResolvedValueOnce([{ name: "Chuyên viên" }]).mockResolvedValueOnce([{ id: "group" }]);
    db.jobPosition.create.mockResolvedValueOnce(position);
    try {
      await transfer("post", "positions", "admin").send({
        name: " Nhân   sự ", description: " Kiểm thử ", salaryMin: 0, salaryMax: 3123456, ...refs
      }).expect(201, position);
    } finally {
      options.mockRestore();
    }
    expect(db.jobPosition.create).toHaveBeenCalledWith({
      data: { name: position.name, code: position.code, description: "Kiểm thử", family: "Chuyên viên" },
      select: { id: true, code: true, name: true }
    });
    const settings = db.jobPositionSettings.create.mock.calls.at(-1)![0].data;
    expect(settings).toMatchObject({ id: position.id, ...refs });
    expect(app.get(PiiCipherService).decryptAmount(settings.salaryMin, positionSalaryFields.min)).toBe(0);
    expect(app.get(PiiCipherService).decryptAmount(settings.salaryMax, positionSalaryFields.max)).toBe(3123456);
    const audit = db.auditLog.create.mock.calls.at(-1)![0].data;
    expect(audit).toMatchObject({
      actorAccountId: "admin", action: "job_position.create", entityId: position.id,
      afterValue: { source: "salary_grade", ...refs }
    });
    expect(JSON.stringify(audit)).not.toMatch(/salaryMin|salaryMax|3123456/);
    const manual = { ...position, id: "manual", code: "QA-OPTIONAL" };
    db.jobPosition.create.mockResolvedValueOnce(manual);
    await transfer("post", "positions", "admin").send({ code: manual.code, name: manual.name }).expect(201, manual);
    expect(db.jobPositionSettings.create.mock.calls.at(-1)![0].data).toMatchObject({ salaryMin: null, salaryMax: null });
  });

  it("guards all transfer and delete endpoints with company salary access", async () => {
    const version = { updatedAt: updatedAt.toISOString() };
    await request(app.getHttpServer()).post(catalog + "/export").send({}).expect(401);
    for (const actor of ["hr", "limited"]) {
      await transfer("post", "export", actor).send({}).expect(403);
      await transfer("post", "import", actor).expect(403);
      await transfer("get", "import-history", actor).expect(403);
      await transfer("get", "import-history/demo", actor).expect(403);
      await transfer("delete", "g", actor).send(version).expect(403);
      await transfer("post", "delete", actor).send({ items: [{ id: "g", ...version }] }).expect(403);
    }
    await transfer("post", "export").send({ ids: [] }).expect(400);
    await transfer("post", "import").expect(400);
    await transfer("delete", "g").send({}).expect(400);
    expect(db.salaryGrade.deleteMany).not.toHaveBeenCalled();
    expect(db.salaryGradeImport.create).not.toHaveBeenCalled();
  });

  it("matches the import diagnostics on duplicate codes and missing salary steps during manual entry", async () => {
    db.salaryGrade.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", { code: "P2002", clientVersion: "7" })
    );
    const duplicate = await create(grade).expect(409);
    expect(duplicate.body.message).toBe("Mã ngạch đã tồn tại, hãy chọn mã khác.");
    const missing = await create({ ...grade, levels: [] }).expect(400);
    expect(missing.body.message).toContain("Vui lòng thiết lập ít nhất một bậc lương.");
  });

  it("exports only selected grades and downloads an empty sheet with fourteen headers", async () => {
    const parse = (res: request.Response, callback: (error: Error | null, data: Buffer) => void) => {
      const chunks: Buffer[] = [];
      res.on("data", chunk => chunks.push(chunk));
      res.on("end", () => callback(null, Buffer.concat(chunks)));
    };
    const sorted = expect.objectContaining({ orderBy: [{ createdAt: "asc" }, { codeKey: "asc" }] });
    db.salaryGrade.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    await get(catalog).expect(200);
    expect(db.salaryGrade.findMany).toHaveBeenLastCalledWith(sorted);
    const blank = await transfer("post", "export").send({}).buffer(true).parse(parse).expect(200);
    expect(db.salaryGrade.findMany).toHaveBeenLastCalledWith(sorted);
    expect(blank.headers["content-disposition"]).toContain(".xlsx");
    expect(blank.headers["cache-control"]).toContain("no-store");
    const read = async (buffer: Buffer) => {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buffer as unknown as ArrayBuffer);
      return wb.worksheets[0];
    };
    const sheet = await read(blank.body);
    expect(sheet.getCell("A1").value).toBe("Mã ngạch");
    expect(sheet.getCell("N1").value).toBe("Hệ số");
    expect(sheet.actualRowCount).toBe(1);
    db.salaryGrade.findMany.mockResolvedValueOnce([]);
    await transfer("post", "export").send({ ids: ["missing"] }).expect(409);
    expect(db.salaryGrade.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: { id: { in: ["missing"] } } }));
  });

  it("verifies, persists, skips duplicates, exposes encrypted history only to managers and audits no amounts", async () => {
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet("Import");
    sheet.addRow(["Bảng thử"]);
    sheet.addRow(["Mã", "Tên", "Vị trí", "Bậc", "Tiền"]);
    sheet.addRow(["OLD", "Ngạch cũ", "QA", 1, 10000]);
    sheet.addRow(["NEW", "Ngạch mới", "QA", 1, 1820164]);
    sheet.addRow(["NEW", "Ngạch mới", "QA", 2, 2002000]);
    sheet.addRow(["MISS", "Sai vị trí", "Không tồn tại", 1, 3000000]);
    sheet.addRow(["SKIP", "Ngoài khoảng", "QA", 1, 123]);
    const file = Buffer.from(await wb.xlsx.writeBuffer());
    db.salaryGrade.findMany.mockResolvedValueOnce([{ codeKey: "old" }]);
    db.salaryGrade.createManyAndReturn.mockResolvedValueOnce([{ id: "id-new", codeKey: "new" }]);
    db.salaryGradeImport.create.mockResolvedValueOnce({ id: "sample" });
    const result = await transfer("post", "import", "pay")
      .field("startRow", "3").field("endRow", "6")
      .field("mapping", JSON.stringify({ code: "A", name: "B", positions: "C", level: "D", amount: "E" }))
      .attach("file", file, "Ngạch bậc lương.xlsx").expect(200);
    expect(result.body).toMatchObject({
      id: "sample", fileName: "Ngạch bậc lương.xlsx", imported: 2, importedGrades: 1, skipped: 1, failed: 1, total: 4
    });
    expect(result.body.rows.map((row: { status: string }) => row.status)).toEqual(["error", "success", "success", "error"]);
    expect(result.body.rows[0].messages).toEqual(["Mã ngạch đã tồn tại, hãy chọn mã khác."]);
    expect(db.salaryGrade.createManyAndReturn).toHaveBeenCalledWith(expect.objectContaining({
      data: [expect.objectContaining({ code: "NEW", codeKey: "new", createdById: "pay" })], skipDuplicates: true
    }));
    const created = db.salaryGradeLevel.createMany.mock.calls[0][0].data;
    expect(created.map((row: { level: number }) => row.level)).toEqual([1, 2]);
    expect(created[0].amount).toMatch(/^pii:v1:/);
    expect(db.salaryGradePosition.createMany).toHaveBeenCalledWith({ data: [{ gradeId: "id-new", positionId: "p" }] });
    const { payload, ...summary } = db.salaryGradeImport.create.mock.calls[0][0].data;
    expect(payload).toMatch(/^pii:v1:/);
    expect(payload).not.toContain("2002000");
    db.salaryGradeImport.findMany.mockResolvedValueOnce([{ id: "sample", ...summary }]);
    const history = await transfer("get", "import-history").expect(200);
    expect(history.body.items[0]).toMatchObject({ id: "sample", imported: 2, createdBy: "pay" });
    expect(db.salaryGradeImport.findMany.mock.calls[0][0].select.payload).toBeUndefined();
    db.salaryGradeImport.findUnique.mockResolvedValueOnce({ id: "sample", ...summary, payload });
    const detail = await transfer("get", "import-history/sample").expect(200);
    expect(detail.body.rows).toEqual(result.body.rows);
    await transfer("get", "import-history/missing").expect(404);
    expect(JSON.stringify(db.auditLog.createMany.mock.calls)).not.toMatch(/1820164|2002000|3000000/);
    expect(JSON.stringify(db.auditLog.create.mock.calls)).not.toMatch(/1820164|2002000|3000000/);
  });

  it("does not overwrite a grade or attach its new levels if another import won the creation race", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Dữ liệu");
    sheet.addRow(["Mã ngạch"]);
    sheet.addRow(["RACE", "Ngạch mới", "", "QA", "", "", "", 1, 2500000]);
    sheet.addRow(["RACE", "Ngạch mới", "", "QA", "", "", "", 2, 2800000]);
    db.salaryGrade.findMany.mockResolvedValueOnce([]);
    db.salaryGrade.createManyAndReturn.mockResolvedValueOnce([]);
    db.salaryGradeImport.create.mockResolvedValueOnce({ id: "lost-race" });
    db.salaryGradeLevel.createMany.mockClear();
    db.salaryGradePosition.createMany.mockClear();
    db.salaryGrade.update.mockClear();
    const file = Buffer.from(await workbook.xlsx.writeBuffer());
    const response = await transfer("post", "import").attach("file", file, "race.xlsx").expect(200);
    expect(response.body).toMatchObject({ id: "lost-race", total: 2, imported: 0, importedGrades: 0, skipped: 2, failed: 0 });
    expect(response.body.rows.map((row: { status: string }) => row.status)).toEqual(["error", "error"]);
    expect(db.salaryGradeLevel.createMany).not.toHaveBeenCalled();
    expect(db.salaryGradePosition.createMany).not.toHaveBeenCalled();
    expect(db.salaryGrade.update).not.toHaveBeenCalled();
  });

  it("reserves archived position names when importing a workbook that uses position delimiters", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Import");
    sheet.addRow(["Mã ngạch"]);
    sheet.addRow(["G", "Ngạch", "", "Kỹ thuật, Kho", "", "", "", 1, 100]);
    const catalog = [
      { id: "p", name: "Kỹ thuật", code: "KT", status: "active" },
      { id: "q", name: "Kho", code: "KH", status: "active" },
      { id: "old", name: "Kỹ thuật, Kho", code: "OLD", status: "archived" }
    ];
    const positions = jest.spyOn(db.jobPosition, "findMany").mockResolvedValueOnce(catalog);
    try {
      db.salaryGrade.findMany.mockResolvedValueOnce([]);
      db.salaryGrade.createManyAndReturn.mockClear();
      db.salaryGradeImport.create.mockResolvedValueOnce({ id: "reserved" });
      const file = Buffer.from(await workbook.xlsx.writeBuffer());
      const response = await transfer("post", "import").attach("file", file, "catalog.xlsx").expect(200);
      expect(positions).toHaveBeenCalledWith({ select: { id: true, name: true, status: true } });
      expect(response.body).toMatchObject({ failed: 1, imported: 0, rows: [{ row: 2, status: "error" }] });
      expect(db.salaryGrade.createManyAndReturn).not.toHaveBeenCalled();
    } finally {
      positions.mockRestore();
    }
  });

  it("does not delete a stale or referenced grade and audits deletion of the requested version", async () => {
    const original = { id: "g", status: "active", updatedAt };
    db.$queryRaw.mockResolvedValueOnce([original]).mockResolvedValueOnce([original]).mockResolvedValueOnce([original]);
    await transfer("delete", "g").send({ updatedAt: "2026-12-18T01:01:01.001Z" }).expect(409);
    db.salaryProfileLine.findFirst.mockResolvedValueOnce({ id: "line" });
    await transfer("delete", "g").send({ updatedAt }).expect(409);
    expect(db.salaryGrade.deleteMany).not.toHaveBeenCalled();
    db.salaryGrade.deleteMany.mockResolvedValueOnce({ count: 1 });
    await transfer("delete", "g").send({ updatedAt }).expect(200, { id: "g" });
    expect(db.salaryGrade.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["g"] } } });
    expect(db.auditLog.createMany).toHaveBeenLastCalledWith({
      data: [expect.objectContaining({ action: "salary_grade.delete", entityId: "g" })]
    });
  });

  it("locks the entire selection and never removes a subset if one grade is missing, stale or in use", async () => {
    db.salaryGrade.deleteMany.mockClear();
    const items = [{ id: "b", updatedAt }, { id: "a", updatedAt }];
    const rows = items.map(row => ({ ...row, status: "active" }));
    const remove = () => transfer("post", "delete").send({ items });
    for (const invalid of [[], [items[0], items[0]], [{ id: "", updatedAt }], [{ id: "b" }]]) {
      await transfer("post", "delete").send({ items: invalid }).expect(400);
    }
    db.$queryRaw.mockResolvedValueOnce([rows[0]]);
    await remove().expect(404);
    db.$queryRaw.mockResolvedValueOnce([rows[0], { ...rows[1], updatedAt: new Date(0) }]);
    await remove().expect(409);
    db.$queryRaw.mockResolvedValueOnce(rows);
    db.salaryProfileLine.findFirst.mockResolvedValueOnce({ id: "line" });
    await remove().expect(409);
    expect(db.salaryGrade.deleteMany).not.toHaveBeenCalled();
    db.$queryRaw.mockResolvedValueOnce(rows);
    db.salaryGrade.deleteMany.mockResolvedValueOnce({ count: 2 });
    await remove().expect(200, { count: 2 });
    expect(db.$queryRaw.mock.calls.at(-1)![0].join("")).toContain('ORDER BY "id" FOR UPDATE');
    expect(db.salaryGrade.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["b", "a"] } } });
    expect(db.auditLog.createMany).toHaveBeenLastCalledWith({
      data: rows.map(row => expect.objectContaining({ action: "salary_grade.delete", entityId: row.id }))
    });
  });

});
