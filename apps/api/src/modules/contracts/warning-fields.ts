import { extraSelect, extraValues, type contractExportFields } from "./contract-export-fields";
import { Prisma } from "@prisma/client";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { ContractsService } from "./contracts.service";

export const warningFields: Record<string, string> = {
  app_approval_current_node_deadline: "Thời hạn duyệt",
  app_approval_status_step: "Bước duyệt",
  appendix_id: "Phụ lục hợp đồng",
  branch_code: "Mã chi nhánh",
  branch_name: "Chi nhánh",
  certificate_status: "Trạng thái chữ ký số",
  company_code: "Mã công ty",
  department_full_all: "Phòng ban đầy đủ",
  econtract_last_signed: "Ngày hoàn tất ký số (chưa kết nối)",
  econtract_status: "Trạng thái hồ sơ ký (chưa kết nối)",
  is_create_econtract: "Đã tạo ký số (chưa kết nối)",
  is_econtract: "Ký số",
  is_last_contract: "Hợp đồng hiện tại của nhân sự",
  parent_date_start: "Ngày bắt đầu hợp đồng cha",
  parent_id: "Hợp đồng cha",
  personnel_year_join: "Năm kinh nghiệm của nhân sự",
  position_desc: "Mô tả vị trí",
  represen_fax: "Fax",
  represen_name: "Người đại diện pháp luật",
  represen_phone: "Số điện thoại",
  represen_position: "Chức vụ người đại diện pháp luật",
  state_code: "Mã khối",
  state_name: "Khối",
  user_id: "Tài khoản Helios",
  "profile.date_start": "Ngày vào làm",
  "profile.department_code": "Mã phòng ban nhân sự",
  "parent.date_start": "Ngày bắt đầu hợp đồng cha",
  "parent.date_finish": "Ngày hết hạn hợp đồng cha",
  department_code: "Mã phòng ban",
  manager_person: "Người quản lý trực tiếp",
  person_manager_id: "Người quản lý trực tiếp",
  job_status: "Trạng thái nhân sự",
  work_place_address: "[Nơi làm việc] Số nhà",
  work_place_location: "[Nơi làm việc] Xã phường, Quận huyện, Tỉnh",
  reason_stop_id: "Lý do thôi việc"
};

const day = (date?: Date | null) => date?.toISOString().slice(0, 10).split("-").reverse().join("/") ?? "";
type Detail = Awaited<ReturnType<ContractsService["detail"]>>;

// Only the explicitly mapped, non-payroll export fields are eligible here.
const shared = {
  branch_code: "branchCode",
  branch_name: "branch",
  company_code: "companyCode",
  company_name: "company",
  department_full_all: "departmentPath",
  state_code: "divisionCode",
  state_name: "division",
  user_id: "account",
  position_desc: "description",
  personnel_year_join: "experience",
  represen_fax: "fax",
  represen_phone: "phone",
  represen_name: "representative",
  represen_position: "representativeTitle",
  is_econtract: "digital",
  certificate_status: "signatureState",
  is_create_econtract: "digitalStatus",
  econtract_status: "signingProfile",
  econtract_last_signed: "signedAt",
  parent_id: "parent",
  parent_date_start: "parentStart",
  "parent.date_start": "parentStart",
  "parent.code": "parent",
  job_status: "employeeStatus",
  work_type: "workMode",
  reason_stop_id: "resignationReason"
} satisfies Record<string, (typeof contractExportFields)[number]["key"]>;

// Called only after the recipient has passed contract scope checks.
export async function linkedWarningFields(db: PrismaService, c: Detail, tags: string[]) {
  const out: Record<string, string> = { appendix_id: c.appendices.map((a) => a.code).join("\n") };
  const wants = (...fields: string[]) => fields.some((f) => tags.includes(f));
  const entries = Object.entries(shared).filter(([tag]) => tags.includes(tag));
  if (entries.length || wants("profile.date_start", "profile.department_code")) {
    const record = await db.contract.findFirst({
      where: { id: c.id, employeeId: c.employee.id },
      select: { ...extraSelect, id: true, code: true, departmentId: true, terminatedAt: true }
    });
    if (record) {
      out["profile.date_start"] = day(record.employee.startDate);
      out["profile.department_code"] = record.employee.department.code;
      const resolve = await extraValues(
        db,
        [record],
        entries.map(([, key]) => key),
        { id: c.employee.id }
      );
      const data = resolve(record);
      for (const [tag, key] of entries) {
        const value = data[key];
        out[tag] = value instanceof Date ? day(value) : String(value ?? "");
      }
      if (out.department_full_all) out.department_full_all = out.department_full_all.replaceAll(" / ", " › ");
    }
  }
  if (c.renewedFrom && wants("parent.date_finish")) {
    const parent = await db.contract.findFirst({
      where: { id: c.renewedFrom.id, employeeId: c.employee.id },
      select: { endDate: true }
    });
    out["parent.date_finish"] = day(parent?.endDate);
  }
  if (wants("app_approval_current_node_deadline", "app_approval_status_step")) {
    const history = await db.auditLog.findFirst({
      where: {
        entityType: "Contract",
        entityId: c.id,
        action: { in: ["contract.create", "contract.renew", "contract.update"] },
        afterValue: { path: ["requestId"], not: Prisma.AnyNull }
      },
      orderBy: { createdAt: "desc" },
      select: { afterValue: true }
    });
    const id = (history?.afterValue as { requestId?: unknown } | null)?.requestId;
    if (typeof id === "string") {
      const request = await db.request.findFirst({
        where: { id, type: "labor_contract", payload: { path: ["contractId"], equals: c.id }, status: "approved" },
        select: {
          round: true,
          steps: { orderBy: { openedAt: "desc" }, select: { round: true, name: true, dueAt: true, status: true } }
        }
      });
      const step = request?.steps.find((s) => s.round === request.round && s.status === "approved");
      if (step) {
        out.app_approval_status_step = step.name;
        out.app_approval_current_node_deadline =
          step.dueAt?.toLocaleString("en-GB", {
            timeZone: "Asia/Ho_Chi_Minh",
            dateStyle: "short",
            timeStyle: "short"
          }) ?? "";
      }
    }
  }
  return out;
}
