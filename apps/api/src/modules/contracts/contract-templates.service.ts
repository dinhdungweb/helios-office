import { appendixSummary, appendixPdf } from "./appendix-document";
import type { RenderAppendixDto } from "./contracts.dto";
import { companyDay } from "../approvals/engine/company-day";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { AuditService } from "../../common/audit/audit.service";
import { FilesService } from "../../common/files/files.service";
import { ObjectStorageService } from "../../common/files/object-storage.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { DOCX_MIME, CONTRACT_TEMPLATE_FIELDS, includesSalary, renderContractDocx, validateContractTemplate } from "./contract-docx";
import type { CreateContractTemplateDto, UpdateContractTemplateDto } from "./contract-templates.dto";
import { CONTRACT_MANAGE_KEYS, CONTRACT_VIEW_KEYS, ContractsService } from "./contracts.service";

const templateSelect = {
  id: true, name: true, status: true, fields: true, updatedAt: true,
  contractType: { select: { id: true, name: true } },
  file: { select: { id: true, fileName: true, objectKey: true, status: true } }
} satisfies Prisma.ContractTemplateSelect;


const day = (value: string | null) => value?.split("-").reverse().join("/") ?? "";
const formatAmount = (amount: number | null) => amount === null ? "" : new Intl.NumberFormat("vi-VN").format(amount);

export function hasContractCatalogPermission(user: AuthenticatedUser, manage = false) {
  const keys = manage ? CONTRACT_MANAGE_KEYS : CONTRACT_VIEW_KEYS;
  return user.account?.adminRole === "system_admin" || keys.some((key) => user.account?.effectivePermissionKeys.includes(key));
}

@Injectable()
export class ContractTemplatesService {
  private readonly logger = new Logger(ContractTemplatesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly contracts: ContractsService,
    private readonly files: FilesService,
    private readonly storage: ObjectStorageService,
    private readonly audit: AuditService
  ) {}

  async list(user: AuthenticatedUser, includeArchived: boolean) {
    const canManage = hasContractCatalogPermission(user, true);
    const rows = await this.prisma.contractTemplate.findMany({
      where: { ...(canManage && includeArchived ? {} : { status: "active" }), file: { status: "ready" } },
      orderBy: { name: "asc" },
      select: templateSelect
    });
    return {
      items: rows.map((row) => ({
        id: row.id, name: row.name, status: row.status, contractType: row.contractType, fileId: row.file.id,
        fileName: row.file.fileName, fields: row.fields, requiresSalary: includesSalary(row.fields), updatedAt: row.updatedAt
      })),
      fields: CONTRACT_TEMPLATE_FIELDS,
      canManage
    };
  }

  async create(user: AuthenticatedUser, dto: CreateContractTemplateDto, upload?: Express.Multer.File) {
    const id = randomUUID();
    const contractTypeId = await this.contractType(dto.contractTypeId);
    const source = await this.storeSource(user, id, upload);
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.contractTemplate.create({ data: { id, name: dto.name, status: dto.status, contractTypeId, fileId: source.fileId, fields: source.fields } });
        await this.writeAudit(tx, user, "contract_template.create", id, { name: dto.name, contractTypeId, fileId: source.fileId });
      });
      return { id };
    } catch (error) {
      await this.retireSource(source.fileId);
      this.rethrow(error);
    }
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateContractTemplateDto, upload?: Express.Multer.File) {
    const before = await this.load(id);
    const contractTypeId = dto.contractTypeId === undefined || dto.contractTypeId === before.contractType?.id
      ? undefined : await this.contractType(dto.contractTypeId);
    const source = upload ? await this.storeSource(user, id, upload) : null;
    try {
      await this.prisma.$transaction(async (tx) => {
        const changed = await tx.contractTemplate.updateMany({
          where: { id, updatedAt: before.updatedAt },
          data: { name: dto.name ?? undefined, status: dto.status ?? undefined, contractTypeId, fileId: source?.fileId, fields: source?.fields, updatedAt: new Date() }
        });
        if (!changed.count) throw new ConflictException("Mẫu đã thay đổi. Hãy tải lại rồi thử lại.");
        await this.writeAudit(tx, user, "contract_template.update", id, { name: dto.name, status: dto.status, contractTypeId, fileId: source?.fileId });
      });
    } catch (error) {
      if (source) await this.retireSource(source.fileId);
      this.rethrow(error);
    }
    if (source) await this.retireSource(before.file.id);
    return { id };
  }

  async remove(user: AuthenticatedUser, id: string) {
    const before = await this.load(id);
    await this.prisma.$transaction(async (tx) => {
      const removed = await tx.contractTemplate.deleteMany({ where: { id, updatedAt: before.updatedAt } });
      if (!removed.count) throw new ConflictException("Mẫu đã thay đổi. Hãy tải lại rồi thử lại.");
      await this.writeAudit(tx, user, "contract_template.delete", id, { name: before.name, fileId: before.file.id });
    });
    await this.retireSource(before.file.id);
    return { id, deleted: true };
  }

  async render(user: AuthenticatedUser, id: string, templateId: string) {
    await this.contracts.requireManage(user, id);
    const [contract, template] = await Promise.all([this.contracts.detail(user, id), this.load(templateId)]);
    if (template.status !== "active" || (template.contractType && template.contractType.id !== contract.contractType.id)) {
      throw new BadRequestException("Mẫu không áp dụng cho loại hợp đồng này hoặc đã ngừng dùng.");
    }
    if (!contract.permissions.canViewSalary && includesSalary(template.fields)) {
      throw new ForbiddenException("Cần quyền xem lương để dùng mẫu có trường lương.");
    }
    const source = await this.storage.get(template.file.objectKey);
    const result = renderContractDocx(source, {
      "appendix.parentCode": "", "appendix.terminatedAt": "", "appendix.note": "",
      "employee.fullName": contract.employee.fullName,
      "employee.code": contract.employee.code,
      "employee.department": contract.employee.departmentName ?? "",
      "contract.code": contract.code ?? "",
      "contract.type": contract.contractType.name,
      "contract.startDate": day(contract.startDate),
      "contract.endDate": day(contract.effectiveEnd),
      "contract.signedDate": day(contract.signedDate),
      "contract.signer": contract.signer?.fullName ?? "",
      "contract.department": contract.department?.name ?? "",
      "contract.position": contract.position?.name ?? "",
      "contract.jobTitle": contract.jobTitle?.name ?? "",
      "contract.workplace": contract.workplace?.name ?? "",
      "contract.workMode": contract.workMode ?? "",
      "contract.workingHours": contract.workingHours ?? "",
      "contract.basicSalary": formatAmount(contract.salary?.basicSalary ?? null),
      "contract.insuranceSalary": formatAmount(contract.salary?.insuranceSalary ?? null),
      "contract.allowances": contract.salary?.allowances.map((item) => `${item.name} — ${formatAmount(item.amount)}`).join("\n") ?? ""
    });
    const salary = includesSalary(result.fields);
    if (salary && !contract.permissions.canViewSalary) throw new ForbiddenException("Cần quyền xem lương để dùng mẫu có trường lương.");
    const file = await this.files.saveGenerated({
      ownerId: id, purpose: salary ? "contract_generated_salary" : "contract_generated",
      fileName: `${contract.code ?? "HD"} - ${template.name}.docx`, mimeType: DOCX_MIME,
      body: result.body, createdById: user.account?.id
    });
    await this.writeAudit(this.prisma, user, "contract.render", id, { templateId, fileId: file.id }, "Contract");
    return file;
  }

  async renderAppendix(user: AuthenticatedUser, id: string, dto: RenderAppendixDto) {
    if (!hasContractCatalogPermission(user)) throw new ForbiddenException("Cần quyền xem hợp đồng.");
    const child = await this.prisma.contractAppendix.findUnique({ where: { id }, select: { contractId: true } });
    if (!child) throw new NotFoundException("Không tìm thấy phụ lục.");
    const parent = await this.contracts.detail(user, child.contractId);
    const item = parent.appendices.find((row) => row.id === id);
    if (!item) throw new NotFoundException("Không tìm thấy phụ lục.");
    const template = dto.templateId === "summary" ? null : await this.load(dto.templateId);
    if (
      template &&
      (template.status !== "active" || (template.contractType && template.contractType.id !== parent.contractType.id))
    )
      throw new BadRequestException("Biểu mẫu không áp dụng cho phụ lục này.");
    const canPay = parent.permissions.canViewSalary;
    const today = companyDay().toISOString().slice(0, 10);
    const periods = canPay
      ? parent.salaryProfiles
          .filter(
            (p) =>
              !p.replaced &&
              p.sourceType === "appendix" &&
              p.sourceId === id &&
              (!item.termination || p.effectiveFrom <= item.termination.date)
          )
          .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))
      : [];
    const period = periods.find((p) => p.effectiveFrom <= today) ?? periods.at(-1);
    const lines = period?.lines ?? [];
    const basic = lines.filter((line) => line.kind === "salary");
    const changes = item.changes;
    const amounts = new Intl.NumberFormat("en-US");
    const money = (n: number | null | undefined) => !canPay ? "******" : n == null ? "" : amounts.format(n);
    const salary = basic.length ? basic.reduce((a, b) => a + b.amount, 0) : null;
    const allowances = lines.filter(l => l.kind === "allowance");
    const modes: Record<string, string> = {
      fulltime: "Toàn thời gian", parttime: "Bán thời gian", collaborator: "Cộng tác viên", expert: "Chuyên gia",
      shift: "Theo ca", product: "Khoán sản phẩm", task: "Khoán công việc", remote: "Làm việc từ xa", hybrid: "Kết hợp"
    };
    const fields = {
      "appendix.parentCode": parent.code ?? "",
      "appendix.note": item.note ?? "",
      "appendix.terminatedAt": day(item.termination?.date ?? null),
      "employee.fullName": parent.employee.fullName,
      "employee.code": parent.employee.code,
      "employee.department": parent.employee.departmentName ?? "",
      "contract.code": item.code,
      "contract.type": parent.contractType.name,
      "contract.startDate": day(item.effectiveFrom),
      "contract.endDate": day(item.effectiveTo),
      "contract.signedDate": day(item.signedDate),
      "contract.signer": item.signer?.fullName ?? "",
      "contract.department": changes.department?.name ?? "",
      "contract.position": changes.position?.name ?? "",
      "contract.jobTitle": changes.jobTitle?.name ?? "",
      "contract.workplace": changes.workplace?.name ?? "",
      "contract.workMode": modes[changes.workMode ?? ""] ?? changes.workMode ?? "",
      "contract.workingHours": changes.workingHours ?? "",
      "contract.basicSalary": money(salary),
      "contract.insuranceSalary": money(period?.insuranceSalary),
      "contract.allowances": canPay ? allowances.map(l => l.name + " — " + money(l.amount)).join("\n") : money(null)
    };
    let result: ReturnType<typeof renderContractDocx>;
    if (template) {
      result = renderContractDocx(await this.storage.get(template.file.objectKey), fields);
    } else {
      const employer = await this.prisma.employee.findUnique({
        where: { id: parent.employee.id }, select: { legalEntity: true }
      });
      const [year, month, date] = today.split("-");
      const units: Record<string, string> = { day: "Theo ngày", month: "Theo tháng", year: "Theo năm" };
      const unit = (id: string) => parent.appendixAllowanceUnits?.[id] ?? "";
      // Do not add daily, annual or unconfigured allowances to a monthly amount.
      const total = canPay && salary !== null && allowances.every(l => unit(l.componentId) === "month")
        ? money(allowances.reduce((sum, l) => sum + l.amount, salary)) : "";
      result = {
        fields: Object.keys(fields),
        body: appendixSummary({
          fields, employer: employer?.legalEntity?.trim() ?? "",
          issued: "Ngày " + date + " tháng " + month + " năm " + year,
          allowances: allowances.map(l => ({ name: l.name, amount: money(l.amount), unit: units[unit(l.componentId)] })),
          total
        })
      };
    }
    const word = dto.format === "word";
    const body = word ? result.body : await appendixPdf(result.body);
    await this.writeAudit(
      this.prisma,
      user,
      "contract_appendix.render",
      id,
      { templateId: dto.templateId, format: dto.format, masked: !canPay && includesSalary(result.fields) },
      "ContractAppendix"
    );
    return { body, type: word ? DOCX_MIME : "application/pdf" };
  }

  private async load(id: string) {
    const row = await this.prisma.contractTemplate.findUnique({ where: { id }, select: templateSelect });
    if (!row || row.file.status !== "ready") throw new NotFoundException("Không tìm thấy mẫu hợp đồng.");
    return row;
  }

  private async contractType(id?: string) {
    if (!id) return null;
    const type = await this.prisma.contractType.findFirst({ where: { id, status: "active" }, select: { id: true } });
    if (!type) throw new BadRequestException("Loại hợp đồng không tồn tại hoặc đã ngừng dùng.");
    return type.id;
  }

  private async storeSource(user: AuthenticatedUser, id: string, upload?: Express.Multer.File) {
    if (!upload || !/\.docx$/i.test(upload.originalname)) throw new BadRequestException("Hãy tải lên một tệp Word .docx.");
    const fields = await validateContractTemplate(upload.buffer);
    const file = await this.files.saveGenerated({
      ownerId: id, purpose: "contract_template", fileName: upload.originalname.split(/[\\/]/).pop()!,
      mimeType: DOCX_MIME, body: upload.buffer, createdById: user.account?.id
    });
    return { fileId: file.id, fields };
  }

  private async retireSource(id: string) {
    try {
      const file = await this.prisma.storedFile.update({
        where: { id }, data: { status: "pending" }, select: { objectKey: true }
      });
      await this.storage.delete(file.objectKey);
      await this.prisma.storedFile.updateMany({ where: { id, status: "pending" }, data: { status: "deleted", deletedAt: new Date() } });
    } catch (error) {
      this.logger.warn(`Không dọn được tệp mẫu ${id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async writeAudit(tx: Prisma.TransactionClient, user: AuthenticatedUser, action: string, id: string, after: Prisma.InputJsonObject, entityType = "ContractTemplate") {
    await tx.auditLog.create({ data: {
      ...this.audit.contextFields(), actorId: user.account?.employeeId, actorAccountId: user.account?.id,
      action, entityType, entityId: id, afterValue: after
    } });
  }

  private rethrow(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ConflictException("Tên mẫu hợp đồng đã tồn tại.");
    }
    throw error;
  }
}
