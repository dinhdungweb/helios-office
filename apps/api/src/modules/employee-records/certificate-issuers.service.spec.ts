import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";
import { GUARDS_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import { Prisma } from "@prisma/client";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CertificateIssuersController, CreateCertificateIssuerDto } from "./certificate-issuers.controller";
import { CertificateIssuersService } from "./certificate-issuers.service";

const hr = { account: { id: "account", employeeId: "editor", adminRole: "user" } } as AuthenticatedUser;
const admin = { account: { id: "admin", employeeId: null, adminRole: "system_admin" } } as AuthenticatedUser;

function setup(scope = "department") {
  const row = { id: "issuer", name: "Đơn vị QA" };
  const grantsFor = jest.fn().mockResolvedValue([{ scope }]);
  const findMany = jest.fn().mockResolvedValue([row]);
  const create = jest.fn().mockResolvedValue(row);
  const audit = jest.fn();
  const tx = { employeeCertificateIssuer: { create }, auditLog: { create: audit } };
  const transaction = jest.fn(async (run: (tx: unknown) => Promise<unknown>) => run(tx));
  const service = new CertificateIssuersService(
    { employeeCertificateIssuer: { findMany }, $transaction: transaction } as never,
    { grantsFor } as never, { contextFields: () => ({ requestId: "request" }) } as never
  );
  return { controller: new CertificateIssuersController(service), row, create, grantsFor, findMany, audit, transaction };
}

describe("HR-04 certificate issuer catalog", () => {
  it("requires authentication, lists only ids and names and denies department-only quick creation", async () => {
    expect(Reflect.getMetadata(PATH_METADATA, CertificateIssuersController)).toBe("employee-certificate-issuers");
    expect(Reflect.getMetadata(GUARDS_METADATA, CertificateIssuersController)).toContain(JwtAuthGuard);
    const { controller, row, findMany, grantsFor, transaction } = setup();
    await expect(controller.list(hr)).resolves.toEqual({ items: [row], canManage: false });
    expect(findMany).toHaveBeenCalledWith({ select: { id: true, name: true }, orderBy: [{ name: "asc" }, { id: "asc" }] });
    expect(grantsFor).toHaveBeenCalledWith("account", ["employees.department.manage"]);
    await expect(controller.create(hr, { name: row.name })).rejects.toThrow(ForbiddenException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("allows company-wide HR to create a normalized name and audit it inside the transaction", async () => {
    const { controller, row, create, audit } = setup("company");
    await expect(controller.list(hr)).resolves.toMatchObject({ canManage: true });
    await expect(controller.create(hr, { name: "  Đơn   vị QA  ".normalize("NFD") })).resolves.toEqual(row);
    expect(create).toHaveBeenCalledWith({
      data: { name: row.name, nameKey: "đơn vị qa", createdById: "account" }, select: { id: true, name: true }
    });
    expect(audit).toHaveBeenCalledWith({ data: {
      actorId: "editor", requestId: "request", entityId: row.id, entityType: "EmployeeCertificateIssuer",
      action: "employee_certificate_issuer.create", afterValue: { name: row.name }
    } });
  });

  it("maps a competing insert to conflict and propagates an audit failure to roll back the transaction", async () => {
    const { controller, row, create, audit, grantsFor } = setup();
    create.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("duplicate", { code: "P2002", clientVersion: "test" }));
    await expect(controller.create(admin, { name: row.name.toUpperCase() })).rejects.toThrow(ConflictException);
    expect(create.mock.calls[0][0].data.nameKey).toBe("đơn vị qa");
    expect(audit).not.toHaveBeenCalled();
    audit.mockRejectedValueOnce(new Error("audit failed"));
    await expect(controller.create(admin, { name: row.name })).rejects.toThrow("audit failed");
    expect(grantsFor).not.toHaveBeenCalled();
  });

  it("validates the name before any write", async () => {
    const { controller, transaction } = setup();
    for (const name of [null, 42, [], " ", "x".repeat(201)]) {
      expect(validateSync(plainToInstance(CreateCertificateIssuerDto, { name }))).not.toHaveLength(0);
      await expect(controller.create(admin, { name: name as string })).rejects.toThrow(BadRequestException);
    }
    await expect(controller.create(admin, { name: "QA\0" })).rejects.toThrow(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
  });
});
