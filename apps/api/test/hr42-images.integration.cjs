// Disposable loopback PostgreSQL + MinIO only. Run via ts-node/register/transpile-only.
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { Workbook } = require("exceljs");
const setup = require("./hr41-profile.integration.cjs");
const { ConfigService } = require("@nestjs/config");
const { FilesService } = require("../src/common/files/files.service");
const { ObjectStorageService } = require("../src/common/files/object-storage.service");
const { AccountFilePolicy } = require("../src/common/import-export/account-file.policy");
const { ProfileImageImport } = require("../src/modules/employees/profile-import-images");
const { readMappedSheet } = require("../src/common/import-export/spreadsheet");
const MB = 1024 * 1024;
async function environment() {
  const env = await setup();
  assert.equal(process.env.S3_ENDPOINT, "http://127.0.0.1:9000");
  assert.equal(process.env.S3_PUBLIC_ENDPOINT, process.env.S3_ENDPOINT);
  assert.match(process.env.S3_BUCKET, /^helios-hr41-qa-\d+$/);
  const config = new ConfigService(),
    storage = new ObjectStorageService(config),
    files = new FilesService(env.db, storage, config);
  files.registerPolicy(new AccountFilePolicy("import_file"));
  env.handler.images = new ProfileImageImport(env.db, storage, config);
  return { ...env, files, storage };
}
module.exports = environment;
const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);
async function verify({ db, user, files, storage, handler, context, dep }) {
  const request = {
    fileName: "qa.xlsx",
    size: 100 * MB,
    purpose: "import_file",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ownerId: user.account.id,
    multipart: true,
  };
  await assert.rejects(files.presignUpload(user, { ...request, size: 100 * MB + 1 }), /100 MB/);
  await assert.rejects(files.presignUpload(user, { ...request, ownerId: randomUUID() }));
  async function upload(bytes) {
    const ticket = await files.presignUpload(user, { ...request, size: bytes.length });
    assert.equal(ticket.urls.length, Math.ceil(bytes.length / (8 * MB)));
    for (const [i, url] of ticket.urls.entries()) {
      const response = await fetch(url, {
        method: "PUT",
        body: bytes.subarray(i * ticket.partSize, (i + 1) * ticket.partSize),
      });
      assert.equal(response.status, 200);
      if (i === 0 && ticket.urls.length > 1) await assert.rejects(files.complete(user, ticket.file.id), /chưa đủ/);
    }
    const done = await files.complete(user, ticket.file.id);
    assert.equal(done.size, bytes.length);
    const file = await db.storedFile.findUniqueOrThrow({ where: { id: done.id } });
    assert.ok((await storage.get(file.objectKey)).equals(bytes));
    return file;
  }
  const limit = Buffer.alloc(100 * MB);
  for (let i = 0; i < limit.length; i += MB) limit[i] = i / MB;
  await upload(limit);
  console.log("100 MiB round trip OK, 13 parts, rejects missing part, wrong owner and one byte over");
  const tag = randomUUID().slice(0, 8);
  const book = new Workbook(),
    sheet = book.addWorksheet("Profiles");
  const fields = [
    "code",
    "fullName",
    "department",
    "startDate",
    "identityNumber",
    "identityFront",
    "identityBack",
    "avatar",
    "passportNumber",
    "passportImage",
    "onboardingFile22",
  ];
  const map = fields.map((field, i) => ({ field, column: "ABCDEFGHIJK"[i] }));
  sheet.addRow(fields);
  for (let i = 1; i <= 2; i++)
    sheet.addRow([
      "HR42-" + tag + i,
      "QA Profile " + i,
      dep.code,
      "12/12/2026",
      "Q" + tag + i,
      null,
      null,
      null,
      "PA" + tag + i,
    ]);
  const image = book.addImage({ buffer: pixel, extension: "png" });
  for (const col of [5, 6, 7, 9, 10]) sheet.addImage(image, { tl: { col, row: 1 }, ext: { width: 16, height: 16 } });
  for (let i = 0; i < 2; i++) sheet.addImage(image, { tl: { col: 5, row: 2 }, ext: { width: 16, height: 16 } });
  const bytes = Buffer.from(await book.xlsx.writeBuffer());
  const file = await upload(bytes);
  const ctx = await context(map);
  const rows = await readMappedSheet(bytes, ctx.options);
  const invalid = await handler.validate(rows, ctx);
  assert.match(invalid[1].errors[0].message, /F3/);
  ctx.options.skipImageConflicts = true;
  const valid = await handler.validate(rows, ctx);
  for (const r of valid) assert.equal(r.errors, undefined, JSON.stringify(r.errors));
  const preview = await handler.previewRows(valid, ctx);
  assert.match(preview[0].data.identityFront, /F2/);
  assert.match(preview[1].data.identityFront, /Bỏ qua/);
  assert.ok(!JSON.stringify(preview).includes("base64"));
  await db.importJob.create({
    data: {
      id: ctx.jobId,
      fileId: file.id,
      type: handler.type,
      scope: ctx.scope,
      createdById: user.account.id,
      options: ctx.options,
      status: "committing",
    },
  });
  const prev = await db.storedFile.count();
  await assert.rejects(handler.commit([...valid, valid[1]], ctx));
  assert.equal(await db.storedFile.count(), prev);
  assert.equal(await db.employee.count({ where: { code: "HR42-" + tag + 1 } }), 0);
  assert.deepEqual(await handler.commit(valid, ctx), { created: 2, updated: 0 });
  const employee = await db.employee.findUniqueOrThrow({
    where: { code: "HR42-" + tag + 1 },
    include: { identityDocuments: true },
  });
  const docs = employee.identityDocuments;
  assert.ok(docs.find((d) => d.kind === "passport").frontFileId);
  const national = docs.find((d) => d.kind === "national_id");
  assert.ok(national.frontFileId && national.backFileId);
  const records = await db.storedFile.findMany({ where: { ownerId: employee.id } });
  assert.equal(records.length, 5);
  assert.ok(records.some((r) => employee.avatarUrl === "/api/files/" + r.id));
  assert.ok(records.some((r) => r.id === employee.profileData.onboardingFile22));
  for (const r of records) assert.ok((await storage.get(r.objectKey)).equals(pixel));
  const second = await db.employee.findUniqueOrThrow({ where: { code: "HR42-" + tag + 2 } });
  assert.equal(await db.storedFile.count({ where: { ownerId: second.id } }), 0);
  const blank = await handler.validate([{ row: 2, values: rows[0].values }], ctx);
  await handler.commit(blank, ctx);
  assert.equal((await db.employee.findUniqueOrThrow({ where: { id: employee.id } })).avatarUrl, employee.avatarUrl);
  assert.equal(
    (await db.employeeIdentityDocument.findUniqueOrThrow({ where: { id: national.id } })).frontFileId,
    national.frontFileId,
  );
  console.log("Image attachment, isolation, collision, rollback, blank update OK");
}
if (require.main === module)
  environment()
    .then(async (e) => {
      try {
        await verify(e);
      } finally {
        await e.db.$disconnect();
      }
    })
    .catch((err) => {
      console.error(err.message, err.stack?.split("\n").slice(-4));
      process.exitCode = 1;
    });
