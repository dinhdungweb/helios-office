import { fillAutoDepartmentFields, isAutoDepartmentField } from "../employee-fields/auto-department-fields";
import {receiptConfig,receiptMappings,receiptKey,type ReceiptConfig} from "./receipt-config";
import { ProfileImageImport, imageFields, selectProfileImages } from "./profile-import-images";
import type { SheetImage } from "../../common/import-export/sheet-images";
import { isDeepStrictEqual } from "node:util";
import { standardFields,otherFields,contractKeys,salaryKeys } from "./profile-import-fields";
import { parseCells,type Cells } from "./profile-import-cells";
import { displayImportValue,planProfile,type ProfilePlan } from "./profile-import-plan";
import { ProfileImportWriter,checkRights,importRights } from "./profile-import-writer";
import { CONTRACT_MANAGE_KEYS } from "../contracts/contracts.service";
import { SALARY_MANAGE_PERMISSIONS } from "../salary-profiles/salary-profiles.service";
import { applyCatalogPlan, autoCatalogFields, resolveImportCatalog, type CatalogEntry, type CatalogStep } from "./employee-import-catalog";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, OnModuleInit } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { AuthenticatedUser } from "../auth/auth.types";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { ResolvedScope } from "../../common/data-scope/data-scope.types";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type { CellValue, ImportHandler, MappingField, MappingOptions, RowValidation, SheetRow, TransferContext } from "../../common/import-export/import-export.types";
import { dateCell, textCell, writeSheet } from "../../common/import-export/spreadsheet";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { EmployeeFieldsService, type EmployeeFieldView } from "../employee-fields/employee-fields.service";
import type { EmployeeCustomValuesDto } from "../employee-fields/employee-fields.dto";
import { normalizeEmployeeFieldValue } from "../employee-fields/employee-field-values";
import { displayCustomValue, employeeFieldImportable, importCustomCell, referenceTypesOf, type ImportReferences } from "./employee-import-custom-cells";
import { SENSITIVE_MANAGE_PERMISSIONS } from "../employee-records/employee-records.service";
import { EMPLOYEE_MANAGE_KEYS } from "./employee-permissions";
import { companyDay } from "../approvals/engine/company-day";
import { recordTermsChange, termsOf, writeWorkHistory } from "../work-history/work-history";

export const EMPLOYEE_MAPPED_IMPORT_TYPE = "employee_mapped";
const baseFields: MappingField[] = [
  { key: "code", label: "Mã NS", required: true }, { key: "fullName", label: "Họ và tên", required: true },
  { key: "department", label: "Phòng ban" }, { key: "jobTitle", label: "Chức vụ" },
  { key: "position", label: "Vị trí" }, { key: "startDate", label: "Ngày vào" },
  { key: "attendanceCode", label: "Mã chấm công" }
];
// HR-35: every type Trial exports is importable except file links (see employee-import-custom-cells).
const writable = (field: EmployeeFieldView) => field.active && !isAutoDepartmentField(field);
const importable = (field: EmployeeFieldView) => writable(field) && employeeFieldImportable(field);
const aad = (context: TransferContext, row: number) => ({ table: "ImportJob", column: `${context.jobId}/${context.accountId}/${row}/employee_mapped` });
type SealedRow = { sealed: string };
type Payload = {
  pictures?:SheetImage[];
  employeeId: string | null; employeeUpdatedAt: string | null;
  profile: { code: string; fullName: string; departmentId: string; positionId: string | null; jobTitleId: string | null; startDate: string; attendanceCode: string | null; title: string };
  extra?: { cells: Cells; plan: ProfilePlan };
  plan?: CatalogStep[];
  custom: EmployeeCustomValuesDto;
  preview: Record<string, unknown>; before: Record<string, unknown>; changed: string[];
};

// A separate mapped type preserves the older seven-header import contract.
// The whole staged row is encrypted, including old/new custom values. AAD binds
// it to its job, account and Excel row; the generic preview never returns it.
@Injectable()
export class EmployeeMappedImportHandler implements ImportHandler<SealedRow>, OnModuleInit {
  readonly type = EMPLOYEE_MAPPED_IMPORT_TYPE;
  readonly title = "Hồ sơ nhân sự";
  readonly permissionKeys = EMPLOYEE_MANAGE_KEYS;
  readonly columns = [];
  readonly mappingFields = baseFields;
  readonly retainRowsOnCommit = true;
  constructor(private readonly prisma: PrismaService, private readonly registry: ImportExportRegistry, private readonly scopes: DataScopeService, private readonly fields: EmployeeFieldsService, private readonly pii: PiiCipherService, private readonly writer?: ProfileImportWriter, private readonly images?:ProfileImageImport) {}
  onModuleInit() { this.registry.registerImport(this); }

  private async receiptSettings(db:Prisma.TransactionClient,context?:TransferContext){
    const config=await receiptConfig(db);
    if(context?.options?.receiptConfig && !isDeepStrictEqual(context.options.receiptConfig,config))
      throw new ConflictException("Cấu hình tiếp nhận đã thay đổi. Kiểm tra lại file.");
    return config;
  }
  private receiptImages(config:ReceiptConfig){
    return [...imageFields.filter(k=>!k.startsWith("onboardingFile")),...config.items.filter(i=>i.attachment).map(i=>"onboardingFile"+i.code)];
  }
  async mappingFieldsFor(user: AuthenticatedUser) {
    const catalog = await this.fields.list(user);
    if (!catalog.canWriteValues) throw new ForbiddenException("Cần quyền sửa hồ sơ nhạy cảm để import trường tùy chỉnh.");
    const admin = user.account?.adminRole === "system_admin";
    const grants = admin ? [] : await this.scopes.grantsFor(user.account!.id, [...CONTRACT_MANAGE_KEYS,...SALARY_MANAGE_PERMISSIONS]);
    const can = (keys: readonly string[]) => admin || grants.some(g => keys.includes(g.key));
    const config=await this.receiptSettings(this.prisma);
    const standard = [...standardFields.filter(f=>!receiptKey.test(f.key)),...receiptMappings(config)].filter(f => (!contractKeys.includes(f.key)||can(CONTRACT_MANAGE_KEYS)) && (!salaryKeys.includes(f.key)||can(SALARY_MANAGE_PERMISSIONS)));
    const custom = catalog.items.filter(importable).map(field => ({key:"custom:"+field.id,label:field.name,initial:field.required}));
    return [...standard,...custom,...otherFields];
  }
  async templateFile(user: AuthenticatedUser) {
    const fields=await this.mappingFieldsFor(user);
    const initial = fields.filter(f=>"initial" in f && f.initial);
    return { fileName: "mau-ho-so-nhan-su.xlsx", body: await writeSheet(this.title, [...baseFields.slice(0, 6),...initial].map(field => ({ key: field.key, header: field.label })), []) };
  }
  async canAutoCreate(user: AuthenticatedUser) {
    const scope = await this.scopes.resolve(user, this.permissionKeys);
    return scope.level === "company" && (await this.scopes.resolve(user, SENSITIVE_MANAGE_PERMISSIONS)).level === "company";
  }
  async prepareOptions(raw: unknown, user: AuthenticatedUser, mapping: MappingOptions | null) {
    const input = raw as { supplementOnly?:boolean;skipImageConflicts?:boolean;mode?: unknown; autoCreate?: unknown };
    if (!mapping || typeof input?.mode !== "string" || !["overwrite", "warning"].includes(input.mode)) throw new BadRequestException("Chọn chế độ import.");
    if (input.supplementOnly === true && (input.mode !== "warning" || !["code", "fullName"].every(key => mapping.mapping.some(pair => pair.field === key))))
      throw new BadRequestException("Khi bổ sung, cần ghép Mã NS, Họ và tên và dùng chế độ Import và cảnh báo.");
    const autoCreate = input.supplementOnly === true ? [] : autoCatalogFields(input.autoCreate, await this.canAutoCreate(user));
    const [catalog, sensitiveScope] = await Promise.all([this.fields.list(user), this.scopes.resolve(user, SENSITIVE_MANAGE_PERMISSIONS)]);
    if (!catalog.canWriteValues) throw new ForbiddenException("Cần quyền sửa hồ sơ nhạy cảm.");
    const profileRights=await importRights(this.scopes,user,mapping.mapping.map(pair=>pair.field));
    const config=await this.receiptSettings(this.prisma);
    return { ...mapping,receiptConfig:config,...(input.supplementOnly===true?{supplementOnly:true}:{}),imageFields:this.receiptImages(config),skipImageConflicts:input.skipImageConflicts===true, profileRights, autoCreate, mode: input.mode, sensitiveScope, fieldVersions: catalog.items.filter(writable).map(field => ({ id: field.id, version: field.version })) };
  }

  async validate(rows: SheetRow[], context: TransferContext): Promise<RowValidation<SealedRow>[]> {
    if (!context.jobId) throw new BadRequestException("Thiếu phiên import.");
    const access = await this.access(context);
    const definitions = (await this.fields.list(access.user)).items.filter(writable);
    this.checkDefinitions(context, definitions);
    const config=await this.receiptSettings(this.prisma,context);
    const acceptedImages=this.receiptImages(config);
    const catalogs = await this.catalogs(this.prisma);
    const mappedFields = new Set((context.options!.mapping as MappingOptions["mapping"]).map(pair => pair.field));
    const references = await this.fields.importReferences(access.user, referenceTypesOf(definitions.filter(field => mappedFields.has(`custom:${field.id}`)))) as ImportReferences;
    const codes = rows.map(row => textCell(row.values.code ?? null) ?? "");
    const existing = await this.prisma.employee.findMany({ where: { code: { in: codes, mode: "insensitive" } }, select: this.profileSelect() });
    const byCode = new Map(existing.map(profile => [profile.code.toLowerCase(), profile]));
    const seen = new Set<string>();
    const numbers = new Set<string>();
    const staged = new Map<string, CatalogEntry>();
    const results: RowValidation<SealedRow>[] = [];
    for (const row of rows) {
      try {
        const code = textCell(row.values.code ?? null) ?? "";
        if (code.length < 2 || code.length > 100) throw new BadRequestException("Mã NS phải có từ 2 đến 100 ký tự.");
        if (seen.has(code.toLowerCase())) throw new BadRequestException("Mã NS bị lặp trong file.");
        seen.add(code.toLowerCase());
        const current = byCode.get(code.toLowerCase()) ?? null;
        if (current) this.assertScope(context, access.scope, current.departmentId);
        const suppliedName = textCell(row.values.fullName ?? null);
        const fullName = suppliedName ?? current?.fullName ?? "";
        if(context.options?.supplementOnly===true){
          if(!current||!suppliedName||current.fullName.normalize("NFC")!==fullName.normalize("NFC"))throw new ConflictException("Mã NS và họ tên phải khớp hồ sơ cần bổ sung.");
          const allowed = new Set(["code","fullName","contractCode","salutation","permanentWardCode","permanentWardName","permanentProvince","permanentFullAddress","concurrentHistory","insuranceHistory","allowanceHistory","leftOn","returnedOn","resignationSubmittedOn","contractName"]);
          if([...mappedFields].some(k=>!allowed.has(k)))throw new BadRequestException("Bỏ chế độ bổ sung để nhập thêm trường ngoài bảy nhóm.");
        }
        if (fullName.length < 2 || fullName.length > 200) throw new BadRequestException("Họ và tên phải có từ 2 đến 200 ký tự.");
        const plan: CatalogStep[] = [];
        const department = resolveImportCatalog(catalogs.departments, "department", textCell(row.values.department ?? null), current?.departmentId, access.auto, staged, plan);
        if (!department) throw new BadRequestException("Chọn phòng ban cho hồ sơ tạo mới.");
        this.assertScope(context, access.scope, department.id);
        const position = resolveImportCatalog(catalogs.positions, "position", textCell(row.values.position ?? null), current?.positionId, access.auto, staged, plan);
        const jobTitle = resolveImportCatalog(catalogs.titles, "jobTitle", textCell(row.values.jobTitle ?? null), current?.jobTitleId, access.auto, staged, plan);
        const start = row.values.startDate == null ? current?.startDate : dateCell(row.values.startDate);
        if (!(start instanceof Date)) throw new BadRequestException("Nhập Ngày vào theo định dạng dd/mm/yyyy cho hồ sơ tạo mới.");
        const attendanceCode = textCell(row.values.attendanceCode ?? null) ?? current?.attendanceCode ?? null;
        if (attendanceCode && await this.prisma.employee.count({ where: { attendanceCode: { equals: attendanceCode, mode: "insensitive" }, ...(current ? { id: { not: current.id } } : {}) } })) throw new ConflictException("Mã chấm công đã được sử dụng.");
        checkRights(this.scopes,access.rights,context,department.id);
        if(current)checkRights(this.scopes,access.rights,context,current.departmentId);
        const {accepted:pictures,skipped}=selectProfileImages(row,context.options?.skipImageConflicts===true,this.images?.limit??10485760,acceptedImages);
        const keys=pictures.map(p=>p.field);
        if(keys.some(k=>!mappedFields.has(k)))throw new BadRequestException("Chưa ghép cột ảnh.");
        const cells=parseCells(Object.fromEntries(Object.entries(row.values).filter(([k])=>!skipped.includes(k))),config);
        // In supplement mode the code is a lookup key only. Blank names leave contracts untouched.
        if (context.options?.supplementOnly === true && !cells.contractName) delete cells.contractCode;
        for(const key of keys){
          if(key.startsWith("other:family:")&&!cells["other:family:fullName"])throw new BadRequestException("Cần ghép họ tên người thân với ảnh.");
          if(key.startsWith("onboardingFile")){
            const item=key.replace("File","Item");
            if(cells[item]==="Không")throw new BadRequestException("Không thể ghi ảnh cho mục chưa tiếp nhận.");
            cells[item]="Có";
          }
        }
        if([...salaryKeys,...contractKeys].some(k=>cells[k]&&!mappedFields.has(k)))throw new ForbiddenException("Trường lương hoặc hợp đồng chưa được cấp quyền.");
        const extra = keys.length||Object.keys(cells).length ? {cells,plan:await planProfile(this.prisma,this.pii,access,{id:current?.id,fullName,startDate:start.toISOString(),positionId:position?.id??null},cells,keys,context.options?.supplementOnly === true)} : undefined;
        if(context.options?.supplementOnly===true&&extra?.plan.contract)throw new ConflictException("Không tạo hợp đồng mới khi bổ sung hồ sơ.");
        const unique=[...(extra?.plan.fingerprints??[]),...(attendanceCode?["attendance:"+attendanceCode.toLowerCase()]:[]),...(cells.contractCode?["contract:"+cells.contractCode.toLowerCase()]:[])];
        if(unique.some(v=>numbers.has(v)))throw new BadRequestException("Trùng mã chấm công, hợp đồng, giấy tờ hoặc mã số thuế trong file.");
        const oldValues = current ? (await this.fields.values(access.user, current.id)).values : [];
        const custom: EmployeeCustomValuesDto = { values: definitions.map(field => {
          const old = oldValues.find(value => value.fieldId === field.id);
          const cell = row.values[`custom:${field.id}`];
          // Trial 3986: a mapped blank cell keeps QA-A, rather than clearing it.
          const value = cell == null ? old?.value ?? field.defaultValue ?? null : this.customCell(field, cell, references);
          return { fieldId: field.id, fieldVersion: field.version, version: old?.version ?? 0, value: normalizeEmployeeFieldValue(field, value) };
        }) };
        await this.fields.prepareCreation(access.user, department.id, { values: custom.values.map(value => ({ ...value, version: 0 })) });
        const jobChanged = !current || current.positionId !== (position?.id ?? null) || current.jobTitleId !== (jobTitle?.id ?? null);
        const profile: Payload["profile"] = { code: current?.code ?? code, fullName, departmentId: department.id, positionId: position?.id ?? null, jobTitleId: jobTitle?.id ?? null, startDate: start.toISOString(), attendanceCode, title: jobChanged ? [position?.name, jobTitle?.name].filter(Boolean).join(" - ") : current.title };
        const preview: Record<string, unknown> = { code: profile.code, fullName, department: department.name, position: position?.name ?? null, jobTitle: jobTitle?.name ?? null, startDate: profile.startDate.slice(0, 10), attendanceCode };
        const before: Record<string, unknown> = current ? { code: current.code, fullName: current.fullName, department: catalogs.departments.find(item => item.id === current.departmentId)?.name ?? null, position: catalogs.positions.find(item => item.id === current.positionId)?.name ?? null, jobTitle: catalogs.titles.find(item => item.id === current.jobTitleId)?.name ?? null, startDate: current.startDate.toISOString().slice(0, 10), attendanceCode: current.attendanceCode } : {};
        for (const field of definitions) { const key = `custom:${field.id}`; preview[key] = custom.values.find(value => value.fieldId === field.id)!.value; before[key] = oldValues.find(value => value.fieldId === field.id)?.value ?? field.defaultValue ?? null; }
        if(extra) {
          Object.assign(before,extra.plan.prior);
          Object.assign(preview,extra.plan.values);
        }
        for(const p of pictures)preview[p.field]="Ảnh nhúng ("+p.cell+")";
        for(const k of skipped)preview[k]="Bỏ qua ô chồng ảnh";
        const mapped = (context.options!.mapping as MappingOptions["mapping"]).map(pair => pair.field);
        // Also track inferred ticks when a date, attachment or complete status was mapped alone.
        for (const key of Object.keys(cells)) {
          if (key.startsWith("onboardingItem") && !mapped.includes(key)) mapped.push(key);
        }
        const changed = current ? mapped.filter(key => {
          if(skipped.includes(key))return false;
          if(keys.includes(key)){before[key]=before[key]?"Đã có ảnh":null;return true;}
          if(acceptedImages.includes(key)&&!extra?.cells[key])return false;
          if(extra && Object.hasOwn(extra.cells,key))return extra.plan.changed.includes(key);
          if (key === "department") return current.departmentId !== department.id;
          if (key === "position") return current.positionId !== profile.positionId;
          if (key === "jobTitle") return current.jobTitleId !== profile.jobTitleId;
          return JSON.stringify(preview[key] ?? null) !== JSON.stringify(before[key] ?? null);
        }) : [];
        const path = plan.filter(step => step.field === "department");
        if (path.length > 1) preview.department = path.map(step => step.name).join("||");
        unique.forEach(v=>numbers.add(v));
        const payload: Payload = {pictures, extra, plan, employeeId: current?.id ?? null, employeeUpdatedAt: current?.updatedAt.toISOString() ?? null, profile, custom, preview: Object.fromEntries(mapped.map(key => [key, preview[key] ?? null])), before: Object.fromEntries(changed.map(key => [key, before[key]])), changed };
        results.push({ row: row.row, data: { sealed: this.pii.encrypt(JSON.stringify(payload), aad(context, row.row)) } });
      } catch (error) {
        if (!(error instanceof BadRequestException || error instanceof ConflictException || error instanceof ForbiddenException)) throw error;
        results.push({ row: row.row, errors: [{ message: error.message }] });
      }
    }
    return results;
  }

  async previewRows(rows: Array<{ row: number; data: SealedRow }>, context: TransferContext) {
    const access = await this.access(context);
    // Recheck view rights on every poll and after permission revocation. No
    // ciphertext, unmapped custom values or other employees are returned.
    const definitions = (await this.fields.list(access.user)).items.filter(writable);
    const payloads = rows.map(row => ({ row: row.row, payload: this.open(row, context) }));
    const shown = definitions.filter(field => payloads.some(({ payload }) => Object.hasOwn(payload.preview, `custom:${field.id}`)));
    const references = await this.fields.importReferences(access.user, referenceTypesOf(shown)) as ImportReferences;
    const display = (values: Record<string, unknown>) => Object.fromEntries(Object.entries(values).map(([key, value]) => {
      const field = key.startsWith("custom:") ? shown.find(item => `custom:${item.id}` === key) : undefined;
      return [key, field ? displayCustomValue(field, value, references) : displayImportValue(key,value)];
    }));
    const ids = payloads.flatMap(({ payload }) => payload.employeeId ? [payload.employeeId] : []);
    const current = ids.length ? await this.prisma.employee.findMany({ where: { id: { in: ids } }, select: { id: true, departmentId: true } }) : [];
    const summary = { rows: payloads.filter(({ payload }) => payload.changed.length).length, fields: payloads.reduce((sum, { payload }) => sum + payload.changed.length, 0) };
    return payloads.map(({ row, payload }) => {
      checkRights(this.scopes,access.rights,context,payload.profile.departmentId);
      this.assertScope(context, access.scope, payload.profile.departmentId);
      if (payload.employeeId) { const person = current.find(person => person.id === payload.employeeId); if (!person) throw new ForbiddenException("Hồ sơ không còn khả dụng."); this.assertScope(context, access.scope, person.departmentId); checkRights(this.scopes,access.rights,context,person.departmentId); }
      return { row, data: { ...display(payload.preview), _before: display(payload.before), _changed: payload.changed, _action: payload.employeeId ? "updated" : "created", _summary: summary, _mode: context.options?.mode, _performer: access.user.account!.displayName } };
    });
  }

  async commit(rows: Array<{ row: number; data: SealedRow }>, context: TransferContext) {
    const access = await this.access(context);
    const payloads = rows.map(row => ({ row: row.row, payload: this.open(row, context) }));
    if(payloads.some(r=>r.payload.pictures?.length)&&!this.images)throw new ConflictException("Thiếu dịch vụ import ảnh.");
    const stagedImages=await this.images?.stage(context,payloads);
    try {
      return await this.prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock_shared(35352026)::text`;
        await tx.$queryRaw`SELECT "id" FROM "EmployeeField" ORDER BY "id" FOR SHARE`;
        await tx.$queryRaw`SELECT pg_advisory_xact_lock_shared(46281226)::text`;
        await this.receiptSettings(tx,context);
        this.checkDefinitions(context, (await tx.employeeField.findMany({ where: { active: true } })).map(field => this.fields.decode(field)).filter(writable));
        const ids = payloads.flatMap(({ payload }) => payload.employeeId ? [payload.employeeId] : []).sort();
        if (ids.length) await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Employee" WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`);
        const catalogs = await this.catalogs(tx);
        await applyCatalogPlan(tx, context, access.user.account!.employeeId, catalogs,
          payloads.flatMap(({ payload }) => payload.plan ?? []), access.auto);
        let created = 0, updated = 0;
        for (const { row, payload } of payloads) {
          const current = payload.employeeId ? await tx.employee.findUnique({ where: { id: payload.employeeId }, select: this.profileSelect() }) : null;
          if (payload.employeeId && (!current || current.updatedAt.toISOString() !== payload.employeeUpdatedAt)) throw new ConflictException(`Dòng ${row}: hồ sơ đã thay đổi. Kiểm tra lại file.`);
          if (!payload.employeeId && await tx.employee.count({ where: { code: { equals: payload.profile.code, mode: "insensitive" } } })) throw new ConflictException(`Dòng ${row}: mã NS vừa được sử dụng. Kiểm tra lại file.`);
          if (current) this.assertScope(context, access.scope, current.departmentId);
          this.assertScope(context, access.scope, payload.profile.departmentId);
          for (const [id, oldId, entries] of [[payload.profile.departmentId, current?.departmentId, catalogs.departments], [payload.profile.positionId, current?.positionId, catalogs.positions], [payload.profile.jobTitleId, current?.jobTitleId, catalogs.titles]] as const) if (id && !entries.some(entry => entry.id === id && (id === oldId || entry.status === "active"))) throw new ConflictException(`Dòng ${row}: danh mục đã thay đổi.`);
          checkRights(this.scopes,access.rights,context,payload.profile.departmentId);
          if(current)checkRights(this.scopes,access.rights,context,current.departmentId);
          const extra=payload.extra;
          const verified=extra ? await planProfile(tx,this.pii,access,{...payload.profile,id:current?.id},extra.cells,payload.pictures?.map(p=>p.field),context.options?.supplementOnly === true) : null;
          if(verified&&!isDeepStrictEqual(JSON.parse(JSON.stringify(verified)),extra!.plan))throw new ConflictException("Thông tin hồ sơ đã thay đổi. Kiểm tra lại file.");
          const supplement = context.options?.supplementOnly === true;
          if (supplement && !payload.changed.length) continue;
          const writes=stagedImages?.get(row);
          if(verified&&writes)for(const item of writes){
            if(item.field==="avatar")verified.patch.avatarUrl="/api/files/"+item.id;
            if(item.field.startsWith("onboardingFile"))verified.next[item.field]=item.id;
          }
          const existing=current?.profileData;
          const profileData=verified&&Object.keys(verified.next).length ? {...(existing&&typeof existing==="object"&&!Array.isArray(existing)?existing:{}),...verified.next} as Prisma.InputJsonObject : undefined;
          const data = { ...payload.profile, startDate: new Date(payload.profile.startDate), ...verified?.patch, ...(profileData?{profileData}:{}) };
          const employee = current ? await tx.employee.update({ where: { id: current.id }, data: supplement ? { profileData, updatedAt: new Date() } : data }) : await tx.employee.create({ data });
          if(verified&&extra){
            if(!this.writer)throw new ConflictException("Chưa khởi tạo dịch vụ ghi hồ sơ.");
            if(this.images&&writes)await this.images.bind(tx,writes,employee.id,context.accountId,extra.cells,verified);
            await this.writer.write(tx,access.user,employee,extra.cells,verified);
          }
          if (!supplement) await this.fields.applyImportedValues(tx, access.user, employee.id, employee.departmentId, payload.custom, !current);
          if (current?.departmentId !== employee.departmentId) await fillAutoDepartmentFields(tx, this.pii, [employee.id]);
          const historyContext = { sourceType: "profile" as const, sourceId: employee.id, createdById: access.user.account!.employeeId };
          if (current) await recordTermsChange(tx, employee.id, current, employee, { ...historyContext, effectiveDate: companyDay().toISOString().slice(0, 10) });
          else await writeWorkHistory(tx, { ...historyContext, employeeId: employee.id, kind: "hire", title: "Tiếp nhận nhân sự", effectiveDate: employee.startDate.toISOString().slice(0, 10), after: { ...await termsOf(tx, employee) } });
          await tx.auditLog.create({ data: { actorId: access.user.account!.employeeId, actorAccountId: context.accountId, action: current ? "employee.update" : "employee.create", entityType: "Employee", entityId: employee.id, afterValue: { source: "import", jobId: context.jobId!, importFields: Object.keys(payload.preview), fieldIds: supplement ? [] : payload.custom.values.map(value => value.fieldId) } } });
          if (current) updated++; else created++;
        }
        return { created, updated };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 60_000 });
    } catch (error) {
      if(stagedImages)await this.images?.discard(stagedImages);
      if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) throw new ConflictException("Dữ liệu vừa thay đổi. Kiểm tra lại file trước khi import.");
      throw error;
    }
  }

  private async access(context: TransferContext) {
    const account = await this.prisma.userAccount.findUnique({ where: { id: context.accountId }, select: { id: true, email: true, displayName: true, adminRole: true, accountStatus: true, employee: { select: { id: true } } } });
    if (!account || account.accountStatus !== "active") throw new ForbiddenException("Tài khoản không còn hoạt động.");
    const grants = await this.scopes.grantsFor(account.id, this.permissionKeys);
    if (account.adminRole !== "system_admin" && !grants.length) throw new ForbiddenException("Tài khoản không còn quyền import nhân sự.");
    const user: AuthenticatedUser = { sub: account.id, claims: {}, roles: [], account: { ...account, employeeId: account.employee?.id ?? null, effectivePermissionKeys: grants.map(grant => grant.key) } };
    const scope = await this.scopes.resolve(user, this.permissionKeys);
    const sensitive = context.options?.sensitiveScope as ResolvedScope | undefined;
    const allowed = context.scope.level === "company" && scope.level === "company" && sensitive?.level === "company"
      && (await this.scopes.resolve(user, SENSITIVE_MANAGE_PERMISSIONS)).level === "company";
    const rights=await importRights(this.scopes,user,((context.options?.mapping??[]) as MappingOptions["mapping"]).map(pair=>pair.field));
    return { user, scope, rights, auto: autoCatalogFields(context.options?.autoCreate, allowed) };
  }
  private assertScope(context: TransferContext, scope: ResolvedScope, departmentId: string) {
    const sensitive = context.options?.sensitiveScope as ResolvedScope | undefined;
    if (!this.scopes.departmentInScope(context.scope, departmentId) || !this.scopes.departmentInScope(scope, departmentId) || !sensitive || !this.scopes.departmentInScope(sensitive, departmentId)) throw new ForbiddenException("Phòng ban không khả dụng trong phạm vi import.");
  }
  private checkDefinitions(context: TransferContext, fields: EmployeeFieldView[]) {
    const expected = context.options?.fieldVersions as Array<{ id: string; version: number }> | undefined;
    if (!expected || expected.length !== fields.length || fields.some(field => !expected.some(item => item.id === field.id && item.version === field.version))) throw new ConflictException("Cấu hình trường đã thay đổi. Kiểm tra lại file.");
  }
  private open(row: { row: number; data: SealedRow }, context: TransferContext): Payload { return JSON.parse(this.pii.decrypt(row.data.sealed, aad(context, row.row))) as Payload; }
  private customCell(field: EmployeeFieldView, value: CellValue, references: ImportReferences) {
    if (!importable(field)) throw new BadRequestException("Trường không hỗ trợ import bằng một ô dữ liệu.");
    return importCustomCell(field, value, references);
  }
  private async catalogs(db: Prisma.TransactionClient) {
    const select = { id: true, code: true, name: true, status: true };
    const [departments, positions, titles] = await Promise.all([db.department.findMany({ select: { ...select, parentId: true } }), db.jobPosition.findMany({ select }), db.jobTitle.findMany({ select })]);
    return { departments, positions, titles };
  }
  private profileSelect() { return { id: true, profileData:true, code: true, fullName: true, title: true, departmentId: true, positionId: true, jobTitleId: true, managerId: true, startDate: true, attendanceCode: true, updatedAt: true } as const; }
}
