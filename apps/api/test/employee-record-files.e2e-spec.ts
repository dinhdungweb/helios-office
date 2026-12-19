import { type INestApplication, UnauthorizedException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { StoredFile } from "@prisma/client";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { ObjectStorageService } from "../src/common/files/object-storage.service";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { AuthService } from "../src/modules/auth/auth.service";

// Exercise the multipart parser, scope checks, record DTOs and registered file
// policies together. No employee data, network storage, or test realm required.
describe("HR-04 direct uploads and private profile images (e2e)", () => {
  let app: INestApplication;
  const files = new Map<string, StoredFile>();
  const relatives = new Map<string, { id: string; employeeId: string; frontFileId?: string | null }>();
  const storage = {
    bucket: "hr04-test",
    put: jest.fn(async () => ({ etag: "etag" })),
    presignDownload: jest.fn(async () => "https://storage.invalid/temporary")
  };
  const audit = jest.fn();
  const prisma = {
    employee: { findUnique: async ({ where }: { where: { id: string } }) => ({ ...where, departmentId: "sales" }) },
    employeeIdentityDocument: { findFirst: async () => null },
    employeeRelative: {
      create: async ({ data }: { data: { employeeId: string } }) => {
        const row = { ...data, id: "relative" };
        relatives.set(row.id, row);
        return row;
      },
      findFirst: async ({ where }: { where: { employeeId: string; OR: { frontFileId?: string }[] } }) =>
        [...relatives.values()].find(row => row.employeeId === where.employeeId && row.frontFileId === where.OR[0].frontFileId),
      findUnique: async ({ where }: { where: { id: string } }) => relatives.get(where.id),
      update: async ({ where, data }: { where: { id: string }; data: { frontFileId?: string | null } }) =>
        Object.assign(relatives.get(where.id)!, { frontFileId: data.frontFileId })
    },
    storedFile: {
      create: async ({ data }: { data: StoredFile }) => {
        files.set(data.id, data);
        return data;
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<StoredFile> }) => Object.assign(files.get(where.id)!, data),
      findUnique: async ({ where }: { where: { id: string } }) => files.get(where.id),
      count: async ({ where }: { where: { id: { in: string[] }; ownerId: string; uploadedById: string; purpose: string } }) =>
        [...files.values()].filter(file => where.id.in.includes(file.id) && file.ownerId === where.ownerId
          && file.uploadedById === where.uploadedById && file.purpose === where.purpose && file.status === "ready").length
    },
    userAccount: { findUnique: async () => null },
    adminSetting: { findUnique: async () => null },
    permissionDefinition: { findMany: async () => [] },
    auditLog: { create: audit }
  };

  beforeAll(async () => {
    process.env.KEYCLOAK_ISSUER = "http://127.0.0.1:9/realms/helios-e2e";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService).useValue(prisma)
      .overrideProvider(ObjectStorageService).useValue(storage)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    jest.spyOn(app.get(AuthService), "verifyAuthorizationHeader").mockImplementation(async header => {
      if (!header) throw new UnauthorizedException();
      const id = String(header).replace(/^Bearer /, "");
      return {
        sub: id, roles: [], claims: {},
        account: {
          id, email: null, displayName: id, employeeId: id, adminRole: id === "admin" ? "system_admin" : "user",
          accountStatus: "active", effectivePermissionKeys: []
        }
      };
    });
  });
  afterAll(async () => { await app?.close(); });

  const upload = (actor: string, bytes: Buffer) => request(app.getHttpServer()).post("/api/v1/files")
    .set("Authorization", "Bearer " + actor).field("purpose", "employee_record_image").field("ownerId", "staff")
    .attach("file", bytes, { filename: "Mặt trước.png", contentType: "image/png" });
  const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");

  it("rejects unauthenticated, self-service, malformed or presigned uploads before object storage", async () => {
    const server = request(app.getHttpServer());
    await server.post("/api/v1/files").expect(401);
    await upload("staff", pixel).expect(403);
    await upload("admin", Buffer.from("text")).expect(400);
    await server.post("/api/v1/files/presign").set("Authorization", "Bearer admin")
      .send({ purpose: "employee_avatar", ownerId: "staff", fileName: "avatar.png", mimeType: "image/png", size: 100 }).expect(400);
    expect(storage.put).not.toHaveBeenCalled();
  });

  it("only signs the current relative image for the owner or scoped editor, until explicitly unlinked", async () => {
    const server = request(app.getHttpServer());
    const { body: file } = await upload("admin", pixel).expect(201);
    expect(file).toMatchObject({ status: "ready", fileName: "Mặt trước.png", ownerId: "staff" });
    const path = "/api/v1/files/" + file.id + "?inline=1";
    const get = (actor: string) => server.get(path).set("Authorization", "Bearer " + actor);
    await get("admin").expect(404);
    const payload = { fullName: "QA", relation: "other", permanentAddress: "QA home", frontFileId: file.id };
    await server.post("/api/v1/employees/other/dependents").set("Authorization", "Bearer admin").send(payload).expect(400);
    await server.post("/api/v1/employees/staff/dependents").set("Authorization", "Bearer admin").send(payload).expect(201);
    await get("outsider").expect(404);
    await get("staff").expect(302).expect("Location", "https://storage.invalid/temporary");
    await get("admin").expect(302);
    expect(storage.presignDownload).toHaveBeenCalledWith(expect.any(String), "Mặt trước.png", "image/png", "inline");
    await server.delete(path).set("Authorization", "Bearer admin").expect(403);
    const change = "/api/v1/employees/staff/dependents/relative";
    await server.patch(change).set("Authorization", "Bearer staff").send({ frontFileId: null }).expect(403);
    await server.patch(change).set("Authorization", "Bearer admin").send({ frontFileId: null }).expect(200);
    await get("staff").expect(404);
    await get("admin").expect(404);
    expect(storage.presignDownload).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(audit.mock.calls)).not.toContain("QA home");
  });
});
