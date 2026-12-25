import { linkedWarningFields } from "./warning-fields";
import { salaryTag } from "./template-keywords";
import PizZip from "pizzip";
import { templateDescriptionHtml, audienceOptions, canApply, configure, keywords, principals, workbook } from "./template-catalog";
import type { DocumentDto } from "./contract-templates.dto";
import { appendixSummary, appendixPdf } from "./appendix-document";
import type { RenderAppendixDto } from "./contracts.dto";
import { companyDay } from "../approvals/engine/company-day";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { AuditService } from "../../common/audit/audit.service";
import { FilesService } from "../../common/files/files.service";
import { ObjectStorageService } from "../../common/files/object-storage.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import {
  DOCX_MIME,
  CONTRACT_TEMPLATE_FIELDS,
  includesSalary,
  renderContractDocx,
  validateContractTemplate,
} from "./contract-docx";
import type { CreateContractTemplateDto, UpdateContractTemplateDto } from "./contract-templates.dto";
import { CONTRACT_MANAGE_KEYS, CONTRACT_VIEW_KEYS, ContractsService } from "./contracts.service";

const templateSelect = {
  target: true,
  description: true,
  audience: true,
  signing: true,
  createdAt: true,
  createdById: true,
  updatedById: true,
  id: true,
  name: true,
  status: true,
  fields: true,
  updatedAt: true,
  contractType: { select: { id: true, name: true } },
  file: { select: { id: true, fileName: true, objectKey: true, status: true } },
} satisfies Prisma.ContractTemplateSelect;

const day = (value: string | null) => value?.split("-").reverse().join("/") ?? "";
const formatAmount = (amount: number | null) =>
  amount === null ? "" : new Intl.NumberFormat("en-US").format(amount);

export function hasContractCatalogPermission(user: AuthenticatedUser, manage = false) {
  const keys = manage ? CONTRACT_MANAGE_KEYS : CONTRACT_VIEW_KEYS;
  return (
    user.account?.adminRole === "system_admin" ||
    keys.some((key) => user.account?.effectivePermissionKeys.includes(key))
  );
}

@Injectable()
export class ContractTemplatesService {
  private readonly logger = new Logger(ContractTemplatesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly contracts: ContractsService,
    private readonly files: FilesService,
    private readonly storage: ObjectStorageService,
    private readonly audit: AuditService,
  ) {}

  async list(user: AuthenticatedUser, includeArchived: boolean) {
    const canManage = hasContractCatalogPermission(user, true);

    if (!hasContractCatalogPermission(user) || (includeArchived && !canManage)) throw new ForbiddenException();
    const rows = await this.prisma.contractTemplate.findMany({
      where: { ...(includeArchived ? {} : { status: "active" }), file: { status: "ready" } },
      orderBy: includeArchived ? [{ updatedAt: "desc" }, { id: "asc" }] : [{ name: "asc" }],
      select: templateSelect,
    });
    const keys =
      !includeArchived && rows.some((r) => r.audience?.length) ? await principals(this.prisma, user) : [];
    const canSetAudience = includeArchived && user.account?.adminRole === "system_admin";
    const [actors, options, tags] = await Promise.all([
      includeArchived
        ? this.prisma.userAccount.findMany({
            where: {
              id: {
                in: [
                  ...new Set(
                    rows.flatMap((r) => [r.createdById, r.updatedById]).filter((id): id is string => !!id),
                  ),
                ],
              },
            },
            select: { id: true, displayName: true },
          })
        : [],
      canSetAudience ? audienceOptions(this.prisma) : [],
      includeArchived ? keywords(this.prisma) : {},
    ]);
    const names = new Map(actors.map((a) => [a.id, a.displayName]));
    return {
      items: rows
        .filter((r) => includeArchived || canApply(r, "contract", keys) || canApply(r, "appendix", keys))
        .map((row) => ({
          id: row.id,
          name: row.name,
          status: row.status,
          target: row.target,
          signing: row.signing,
          contractType: row.contractType,
          fileId: includeArchived ? row.file.id : "",
          fileName: includeArchived ? row.file.fileName : "",
          fields: includeArchived ? row.fields : [],
          requiresSalary: includesSalary(row.fields),
          updatedAt: row.updatedAt,
          createdAt: row.createdAt,
          audience: includeArchived ? row.audience : [],
          description: includeArchived ? row.description : "",
          descriptionHtml: includeArchived && row.description ? templateDescriptionHtml(row.description) : "",
          createdBy: names.get(row.createdById ?? "") ?? "",
          updatedBy: names.get(row.updatedById ?? "") ?? "",
        })),
      fields: { ...tags, ...CONTRACT_TEMPLATE_FIELDS },
      canManage,
      canSetAudience,
      options,
    };
  }

  async history(user: AuthenticatedUser, id: string) {
    if (!hasContractCatalogPermission(user, true)) throw new ForbiddenException();
    await this.load(id);
    const rows = await this.prisma.auditLog.findMany({
      where: { entityType: "ContractTemplate", entityId: id, source: "domain" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        action: true,
        createdAt: true,
        actorAccount: { select: { displayName: true } },
        afterValue: true,
      },
    });
    return rows.map((r) => ({
      id: r.id,
      action: r.action,
      at: r.createdAt,
      actor: r.actorAccount?.displayName ?? "Hệ thống",
      file: !!(r.afterValue as { fileId?: string } | null)?.fileId,
    }));
  }
  async preview(user: AuthenticatedUser, id: string) {
    if (!hasContractCatalogPermission(user, true)) throw new ForbiddenException();
    const row = await this.load(id);
    return appendixPdf(await this.storage.get(row.file.objectKey));
  }
  async exportList(user: AuthenticatedUser, ids: string) {
    const { items, options } = await this.list(user, true);
    const byId = new Map(items.map((r) => [r.id, r]));
    const rows = [...new Set(ids.split(","))].flatMap((id) => byId.get(id) ?? []);
    if (!rows.length) throw new BadRequestException("Không có biểu mẫu.");
    const result = await workbook(rows, options);
    await this.writeAudit(this.prisma, user, "contract_template.export", "catalog", { count: rows.length });
    return result;
  }

  async create(user: AuthenticatedUser, dto: CreateContractTemplateDto, upload?: Express.Multer.File) {
    const id = randomUUID();
    const contractTypeId = await this.contractType(dto.contractTypeId);
    const config = await configure(this.prisma, user, dto);
    const source = await this.storeSource(user, id, upload);
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.contractTemplate.create({
          data: {
            ...config,
            createdById: user.account?.id,
            id,
            name: dto.name,
            status: dto.status,
            contractTypeId,
            fileId: source.fileId,
            fields: source.fields,
          },
        });
        await this.writeAudit(tx, user, "contract_template.create", id, {
          ...config,
          name: dto.name,
          contractTypeId,
          fileId: source.fileId,
        });
      });
      return { id };
    } catch (error) {
      await this.retireSource(source.fileId);
      this.rethrow(error);
    }
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateContractTemplateDto, upload?: Express.Multer.File) {
    const before = await this.load(id);
    const contractTypeId =
      dto.contractTypeId === undefined || dto.contractTypeId === before.contractType?.id
        ? undefined
        : await this.contractType(dto.contractTypeId);
    const config = await configure(this.prisma, user, dto, before.audience);
    if (before.audience?.length && user.account?.adminRole !== "system_admin")
      throw new ForbiddenException("Cần quản trị viên sửa biểu mẫu giới hạn.");
    const source = upload ? await this.storeSource(user, id, upload) : null;
    try {
      await this.prisma.$transaction(async (tx) => {
        const changed = await tx.contractTemplate.updateMany({
          where: { id, updatedAt: before.updatedAt },
          data: {
            ...config,
            name: dto.name ?? undefined,
            status: dto.status ?? undefined,
            contractTypeId,
            fileId: source?.fileId,
            fields: source?.fields,
            updatedAt: new Date(),
          },
        });
        if (!changed.count) throw new ConflictException("Mẫu đã thay đổi. Hãy tải lại rồi thử lại.");
        await this.writeAudit(tx, user, "contract_template.update", id, {
          ...config,
          name: dto.name,
          status: dto.status,
          contractTypeId,
          fileId: source?.fileId,
        });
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
    if (before.audience?.length && user.account?.adminRole !== "system_admin")
      throw new ForbiddenException("Cần quản trị viên xóa biểu mẫu giới hạn.");
    await this.prisma.$transaction(async (tx) => {
      const removed = await tx.contractTemplate.deleteMany({ where: { id, updatedAt: before.updatedAt } });
      if (!removed.count) throw new ConflictException("Mẫu đã thay đổi. Hãy tải lại rồi thử lại.");
      await this.writeAudit(tx, user, "contract_template.delete", id, {
        name: before.name,
        fileId: before.file.id,
      });
    });
    await this.retireSource(before.file.id);
    return { id, deleted: true };
  }

  async render(user: AuthenticatedUser, id: string, templateId: string) {
    await this.contracts.requireManage(user, id);
    const { result, template, contract } = await this.merge(user, id, templateId, true);
    const salary = includesSalary(result.fields);
    if (salary && !contract.permissions.canViewSalary)
      throw new ForbiddenException("Cần quyền xem lương để dùng mẫu có trường lương.");
    const file = await this.files.saveGenerated({
      ownerId: id,
      purpose: salary ? "contract_generated_salary" : "contract_generated",
      fileName: `${contract.code ?? "HD"} - ${template.name}.docx`,
      mimeType: DOCX_MIME,
      body: result.body,
      createdById: user.account?.id,
    });
    await this.writeAudit(this.prisma, user, "contract.render", id, { templateId, fileId: file.id }, "Contract");
    return file;
  }

  // Resolve data as the recipient, including a second contract and salary scope check.
  async warningValues(user: AuthenticatedUser, id: string, tags: string[], today: string) {
    const c = await this.contracts.detail(user, id);
    const permitted = c.permissions.canViewSalary;
    const periods = permitted
      ? c.salaryProfiles
          .filter((p) => !p.replaced && p.sourceType === "contract" && p.sourceId === id)
          .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))
      : [];
    const data = await this.mergeData(c, periods.find((p) => p.effectiveFrom <= today) ?? periods.at(-1), tags.filter(t => t !== "company_name"));
    const salary = permitted ? formatAmount(c.salary?.basicSalary ?? null) : "";
    const values: Record<string, string> = {
      ...data.values,
      "profile.code": c.employee.code,
      "profile.name": c.employee.fullName,
      "profile.fullname": c.employee.fullName,
      "profile.department_id": c.employee.departmentName ?? "",
      "representative.name": c.signer?.fullName ?? "",
      "representative.fullname": c.signer?.fullName ?? "",
      date_reg: day(c.signedDate),
      personnel_id: c.employee.fullName,
      representative_id: c.signer?.fullName ?? "",
      type: c.contractType.name,
      type_contract: c.contractType.name,
      work_type: c.workMode ?? "",
      work_place: c.workplace?.name ?? "",
      hour: c.workingHours ?? "",
      department_id: c.department?.name ?? c.employee.departmentName ?? "",
      position_id: c.position?.name ?? "",
      job_title: c.jobTitle?.name ?? "",
      job_title_name: c.jobTitle?.name ?? "",
      job_status: c.employeeStatus,
      reason_stop_id: c.terminationReason ?? "",
      salary,
      salaries: salary,
    };
    values["parent.code"] = values.appendix_parent_code = c.renewedFrom?.code ?? "";
    values["appendix.code"] = c.appendices.map((a) => a.code).join("\n");
    Object.assign(values, await linkedWarningFields(this.prisma, c, tags));
    if (tags.some((t) => ["manager_person", "person_manager_id", "department_code"].includes(t))) {
      const employee = await this.prisma.employee.findUnique({
        where: { id: c.employee.id },
        select: { manager: { select: { fullName: true } }, department: { select: { code: true } } },
      });
      values.manager_person = values.person_manager_id = employee?.manager?.fullName ?? "";
      values.department_code = employee?.department.code ?? "";
    }
    if (c.workplace && tags.some((t) => t.startsWith("work_place_"))) {
      const place = await this.prisma.workplace.findUnique({
        where: { id: c.workplace.id },
        select: { addressLine: true, administrativeArea: true },
      });
      values.work_place_address = place?.addressLine ?? "";
      values.work_place_location = place?.administrativeArea ?? "";
    }
    for (const tag of tags) {
      if (!permitted && salaryTag(tag)) values[tag] = "******";
      else if (tag.startsWith("allowance.") || tag.startsWith("salaryexport.")) {
        const lines = tag.startsWith("allowance.") ? data.allowance : data.salaryexport;
        values[tag] = lines?.map((line) => (line as Record<string, string>)[tag] ?? "").join("\n") ?? "";
      }
    }
    return Object.fromEntries(tags.map((tag) => [tag, Object.hasOwn(values, tag) ? values[tag] : ""]));
  }

  private async mergeData(
    c: Awaited<ReturnType<ContractsService["detail"]>>,
    period: Awaited<ReturnType<ContractsService["detail"]>>["salaryProfiles"][number] | undefined,
    tags: string[],
  ) {
    const masked = !c.permissions.canViewSalary;
    const values: Record<string, string> = {
      id_personnel: c.employee.id,
      id_department: c.department?.id ?? "",
      level_id: c.jobLevel?.name ?? "",
      status: c.status,
      desc_contract: c.note ?? "",
      num_file: String(c.files?.length ?? 0),
      date_luidation: day(c.terminatedAt),
      reason_luidation: c.terminationReason ?? "",
      date_created: c.createdAt ? c.createdAt.toLocaleDateString("en-GB", { timeZone: "Asia/Ho_Chi_Minh" }) : "",
    };
    if (tags.some((t) => t.includes("company_name")))
      values.company_name =
        (await this.prisma.employee.findUnique({ where: { id: c.employee.id }, select: { legalEntity: true } }))
          ?.legalEntity ?? "";
    if (tags.some((t) => t.includes("created_by_id")))
      values.created_by_id =
        (
          await this.prisma.auditLog.findFirst({
            where: { entityType: "Contract", entityId: c.id, action: "contract.create" },
            select: { actorAccount: { select: { displayName: true } } },
          })
        )?.actorAccount?.displayName ?? "";
    if (masked || !period) return { masked, values };
    const lines = period.lines;
    const fmt = (amount: number) => new Intl.NumberFormat("en-US").format(amount);
    const allowances = lines.filter((l) => l.kind === "allowance"),
      salaries = lines.filter((l) => l.kind === "salary");
    const from = day(period.effectiveFrom);
    const allowance = allowances.map((l, i) => ({
      "allowance.ord": String(i + 1),
      "allowance.allow_id": l.name,
      "allowance.date_from": from,
      "allowance.money": fmt(l.amount),
    }));
    const salaryexport = salaries.map((l, i) => ({
      "salaryexport.ord": String(i + 1),
      "salaryexport.method_id": l.name,
      "salaryexport.date_from": from,
      "salaryexport.money": fmt(l.amount),
      "salaryexport.desc": "",
    }));
    if (tags.some((t) => /(?:allow_|salary_|total_salary|salaryAllowances)/.test(t))) {
      const components = await this.prisma.salaryComponent.findMany({
        where: { id: { in: lines.map((l) => l.componentId) } },
        select: { id: true, catalogNumber: true },
      });
      const catalog = new Map(components.map((c) => [c.id, c]));
      for (const l of lines) {
        const component = catalog.get(l.componentId);
        if (component)
          values[(l.kind === "salary" ? "salary_" : "allow_") + component.catalogNumber] = fmt(l.amount);
      }
      const monthly = await this.prisma.contractComponentSettings.count({
        where: { id: { in: allowances.map((l) => l.componentId) }, unit: "month" },
      });
      if (monthly === allowances.length) {
        values.allow_salary = values.salaryAllowances = fmt(allowances.reduce((sum, l) => sum + l.amount, 0));
        values.total_salary = fmt(lines.reduce((sum, l) => sum + l.amount, 0));
      }
    }
    return { masked, values, allowance, salaryexport };
  }
  private async merge(user: AuthenticatedUser, id: string, templateId: string, persist: boolean) {
    const [contract, template] = await Promise.all([this.contracts.detail(user, id), this.load(templateId)]);
    if (
      !canApply(template, "contract", template.audience?.length ? await principals(this.prisma, user) : []) ||
      (persist && template.signing) ||
      template.status !== "active" ||
      (template.contractType && template.contractType.id !== contract.contractType.id)
    ) {
      throw new BadRequestException("Mẫu không áp dụng cho loại hợp đồng này hoặc đã ngừng dùng.");
    }
    if (persist && !contract.permissions.canViewSalary && includesSalary(template.fields)) {
      throw new ForbiddenException("Cần quyền xem lương để dùng mẫu có trường lương.");
    }
    const source = await this.storage.get(template.file.objectKey);
    const permitted = contract.permissions.canViewSalary;
    const pay = permitted ? contract.salary : null;
    const period = permitted
      ? contract.salaryProfiles
          ?.filter((p) => !p.replaced && p.sourceType === "contract" && p.sourceId === contract.id)
          .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))
      : [];
    const current =
      period?.find((p) => p.effectiveFrom <= companyDay().toISOString().slice(0, 10)) ?? period?.at(-1);
    const data = await this.mergeData(contract, current, template.fields);
    const result = renderContractDocx(
      source,
      {
        "appendix.parentCode": "",
        "appendix.terminatedAt": "",
        "appendix.note": "",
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
        "contract.basicSalary": formatAmount(pay?.basicSalary ?? null),
        "contract.insuranceSalary": formatAmount(pay?.insuranceSalary ?? null),
        "contract.allowances":
          pay?.allowances.map((item) => `${item.name} — ${formatAmount(item.amount)}`).join("\n") ?? "",
      },
      data,
    );
    return { result, template, contract };
  }
  async document(user: AuthenticatedUser, templateId: string, dto: DocumentDto) {
    if (!hasContractCatalogPermission(user)) throw new ForbiddenException();
    const ids = [dto.contractId, ...(dto.additionalIds ?? [])];
    if (new Set(ids).size !== ids.length || ids.length > 50)
      throw new BadRequestException("Chọn tối đa 50 hợp đồng khác nhau.");
    const batch = ids.length > 1;
    const word = dto.format === "word";
    const files: Buffer[] = [];
    let sourceName = "";
    const audit: { id: string; masked: boolean }[] = [];
    let bytes = 0;
    for (const id of ids) {
      // Each detail has its own scope and pay visibility, even in the same selection.
      const { result, contract, template } = await this.merge(user, id, templateId, false);
      if (batch) sourceName = template.file.fileName || template.name || "Hop-dong";
      if ((bytes += result.body.length) > 40 * 1024 * 1024) throw new PayloadTooLargeException();
      files.push(result.body);
      audit.push({ id, masked: !contract.permissions.canViewSalary && includesSalary(result.fields) });
    }
    let body: Buffer;
    let type = word ? DOCX_MIME : "application/pdf";
    if (!batch) body = word ? files[0] : await appendixPdf(files[0]);
    else if (dto.format === "preview") body = await appendixPdf(files);
    else {
      const zip = new PizZip();
      const name = sourceName.replace(/\.docx$/i, "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0,100);
      let size = 0;
      for (const [i, file] of files.entries()) {
        const data = word ? file : await appendixPdf(file);
        if ((size += data.length) > 40 * 1024 * 1024) throw new PayloadTooLargeException();
        zip.file("[" + ids[i].replace(/[^a-zA-Z0-9_-]/g, "_") + "]" + name + (word ? ".docx" : ".pdf"), data);
      }
      body = zip.generate({ type: "nodebuffer" });
      type = "application/zip";
    }
    for (const {id, masked} of audit)
      await this.writeAudit(this.prisma,user,"contract.document",id,{templateId,format:dto.format,masked},"Contract");
    return { body, type };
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
      (!canApply(template, "appendix", template.audience?.length ? await principals(this.prisma, user) : []) ||
        template.status !== "active" ||
        (template.contractType && template.contractType.id !== parent.contractType.id))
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
              (!item.termination || p.effectiveFrom <= item.termination.date),
          )
          .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))
      : [];
    const period = periods.find((p) => p.effectiveFrom <= today) ?? periods.at(-1);
    const lines = period?.lines ?? [];
    const basic = lines.filter((line) => line.kind === "salary");
    const changes = item.changes;
    const amounts = new Intl.NumberFormat("en-US");
    const money = (n: number | null | undefined) => (!canPay ? "******" : n == null ? "" : amounts.format(n));
    const salary = basic.length ? basic.reduce((a, b) => a + b.amount, 0) : null;
    const allowances = lines.filter((l) => l.kind === "allowance");
    const modes: Record<string, string> = {
      fulltime: "Toàn thời gian",
      parttime: "Bán thời gian",
      collaborator: "Cộng tác viên",
      expert: "Chuyên gia",
      shift: "Theo ca",
      product: "Khoán sản phẩm",
      task: "Khoán công việc",
      remote: "Làm việc từ xa",
      hybrid: "Kết hợp",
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
      "contract.allowances": canPay
        ? allowances.map((l) => l.name + " — " + money(l.amount)).join("\n")
        : money(null),
    };
    let result: ReturnType<typeof renderContractDocx>;
    if (template) {
      const data = await this.mergeData(parent, period, template.fields ?? []);
      Object.assign(data.values, {
        desc_contract: item.note ?? "",
        date_luidation: day(item.termination?.date ?? null),
        reason_luidation: item.termination?.reason ?? "",
        id_department: changes.department?.id ?? "",
        num_file: "",
        created_by_id: item.creatorName ?? "",
        level_id: item.jobLevel?.name ?? "",
      });
      result = renderContractDocx(await this.storage.get(template.file.objectKey), fields, data);
    } else {
      const employer = await this.prisma.employee.findUnique({
        where: { id: parent.employee.id },
        select: { legalEntity: true },
      });
      const [year, month, date] = today.split("-");
      const units: Record<string, string> = { day: "Theo ngày", month: "Theo tháng", year: "Theo năm" };
      const unit = (id: string) => parent.appendixAllowanceUnits?.[id] ?? "";
      // Do not add daily, annual or unconfigured allowances to a monthly amount.
      const total =
        canPay && salary !== null && allowances.every((l) => unit(l.componentId) === "month")
          ? money(allowances.reduce((sum, l) => sum + l.amount, salary))
          : "";
      result = {
        fields: Object.keys(fields),
        body: appendixSummary({
          fields,
          employer: employer?.legalEntity?.trim() ?? "",
          issued: "Ngày " + date + " tháng " + month + " năm " + year,
          allowances: allowances.map((l) => ({
            name: l.name,
            amount: money(l.amount),
            unit: units[unit(l.componentId)],
          })),
          total,
        }),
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
      "ContractAppendix",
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
    const type = await this.prisma.contractType.findFirst({
      where: { id, status: "active" },
      select: { id: true },
    });
    if (!type) throw new BadRequestException("Loại hợp đồng không tồn tại hoặc đã ngừng dùng.");
    return type.id;
  }

  private async storeSource(user: AuthenticatedUser, id: string, upload?: Express.Multer.File) {
    if (!upload || !/\.docx$/i.test(upload.originalname))
      throw new BadRequestException("Hãy tải lên một tệp Word .docx.");
    const fields = await validateContractTemplate(upload.buffer);
    const file = await this.files.saveGenerated({
      ownerId: id,
      purpose: "contract_template",
      fileName: upload.originalname.split(/[\\/]/).pop()!,
      mimeType: DOCX_MIME,
      body: upload.buffer,
      createdById: user.account?.id,
    });
    return { fileId: file.id, fields };
  }

  private async retireSource(id: string) {
    try {
      const file = await this.prisma.storedFile.update({
        where: { id },
        data: { status: "pending" },
        select: { objectKey: true },
      });
      await this.storage.delete(file.objectKey);
      await this.prisma.storedFile.updateMany({
        where: { id, status: "pending" },
        data: { status: "deleted", deletedAt: new Date() },
      });
    } catch (error) {
      this.logger.warn(`Không dọn được tệp mẫu ${id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async writeAudit(
    tx: Prisma.TransactionClient,
    user: AuthenticatedUser,
    action: string,
    id: string,
    after: Prisma.InputJsonObject,
    entityType = "ContractTemplate",
  ) {
    await tx.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId: user.account?.employeeId,
        actorAccountId: user.account?.id,
        action,
        entityType,
        entityId: id,
        afterValue: after,
      },
    });
  }

  private rethrow(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ConflictException("Tên mẫu hợp đồng đã tồn tại.");
    }
    throw error;
  }
}
