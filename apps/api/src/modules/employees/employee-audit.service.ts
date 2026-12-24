import { Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { ResolvedScope } from "../../common/data-scope/data-scope.types";
import { pageArgs, paginated, type ListQueryDto } from "../../common/pagination/list-query";
import { PrismaService } from "../../common/prisma/prisma.service";

const profileActions: Record<string, string> = {
  "employee.create": "Tạo hồ sơ",
  "employee.update": "Cập nhật hồ sơ",
  "employee.account.update": "Thay đổi tài khoản liên kết",
  "employee.contact.update": "Cập nhật thông tin liên hệ",
  "employee.profile_change.apply": "Áp dụng đề nghị cập nhật hồ sơ",
  "employee.document.attach": "Thêm tài liệu hồ sơ",
  "employee.document.remove": "Gỡ tài liệu hồ sơ",
  "work_history.create": "Thêm quá trình công tác",
  "employee.termination_scheduled": "Lên lịch nghỉ việc",
  "employee.termination_cancelled": "Hủy lịch nghỉ việc",
  "employee.termination_completed": "Hoàn tất nghỉ việc",
  "employee.termination_account_locked": "Khóa tài khoản khi nghỉ việc",
  "employee.reward.create": "Thêm khen thưởng",
  "employee.discipline.create": "Thêm kỷ luật",
  "employee.welfare.assign": "Gán chế độ phúc lợi",
  "employee_tax_insurance.update": "Cập nhật thuế và bảo hiểm",
  "employee_bank.replace": "Cập nhật tài khoản ngân hàng"
};

const relatedActions: Record<string, string> = {
  "payroll_secondary_assignment.create": "Thêm kiêm nhiệm",
  "payroll_secondary_assignment.delete": "Xóa kiêm nhiệm",
  "insurance.movement.create": "Khai báo bảo hiểm",
  "insurance.movement.delete": "Xóa khai báo bảo hiểm",
  "employee_identity.create": "Thêm giấy tờ tùy thân",
  "employee_identity.update": "Cập nhật giấy tờ tùy thân",
  "employee_identity.delete": "Xóa giấy tờ tùy thân",
  "employee_relative.create": "Thêm người thân",
  "employee_relative.update": "Cập nhật người thân",
  "employee_relative.delete": "Xóa người thân",
  "employee_qualification.create": "Thêm bằng cấp",
  "employee_qualification.update": "Cập nhật bằng cấp",
  "employee_qualification.delete": "Xóa bằng cấp",
  "employee_experience.create": "Thêm kinh nghiệm",
  "employee_experience.update": "Cập nhật kinh nghiệm",
  "employee_experience.delete": "Xóa kinh nghiệm"
};

const snapshotFields = [
  { label: "Mã nhân sự", path: ["code"] },
  { label: "Họ và tên", path: ["fullName"] },
  { label: "Phòng ban", path: ["department", "name"] },
  { label: "Vị trí", path: ["position", "name"] },
  { label: "Chức vụ", path: ["jobTitle", "name"] },
  { label: "Chức danh hiển thị", path: ["title"] },
  { label: "Quản lý trực tiếp", path: ["manager", "fullName"] },
  { label: "Trạng thái", path: ["status"] },
  { label: "Ngày vào làm", path: ["startDate"] },
  { label: "Ngày chính thức", path: ["officialStartDate"] },
  { label: "Ngày nghỉ việc", path: ["endDate"] },
  { label: "Email công việc", path: ["workEmail"] },
  { label: "Điện thoại nội bộ", path: ["workPhone"] },
  { label: "Mã chấm công", path: ["attendanceCode"] }
];

const privateFieldLabels = new Map([
  ["phone", "Điện thoại cá nhân"],
  ["personalEmail", "Email cá nhân"],
  ["currentAddress", "Địa chỉ hiện tại"],
  ["birthDate", "Ngày sinh"],
  ["gender", "Giới tính"],
  ["maritalStatus", "Tình trạng hôn nhân"],
  ["taxCode", "Mã số thuế"],
  ["socialInsuranceNumber", "Số bảo hiểm xã hội"],
  ["identityDocument", "Giấy tờ tùy thân"],
  ["bankAccount", "Tài khoản ngân hàng"]
]);

const statusLabels = new Map([
  ["active", "Đang làm việc"],
  ["onboarding", "Đang tiếp nhận"],
  ["offboarding", "Đang bàn giao"],
  ["resigned", "Nghỉ việc"]
]);

const auditSelect = {
  id: true, action: true, createdAt: true, beforeValue: true, afterValue: true,
  actorAccount: { select: { displayName: true } },
  employee: { select: { fullName: true } }
} satisfies Prisma.AuditLogSelect;

type AuditRow = Prisma.AuditLogGetPayload<{ select: typeof auditSelect }>;

function asObject(value: Prisma.JsonValue | undefined): Prisma.JsonObject | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : undefined;
}

function displayValue(snapshot: Prisma.JsonObject, path: string[]) {
  const value = path.reduce<Prisma.JsonValue | undefined>((object, field) => asObject(object)?.[field], snapshot);
  if (typeof value !== "string" || !value.trim() || value.startsWith("pii:")) return null;
  if (path[0] === "status") return statusLabels.get(value) ?? null;
  if (path[0].endsWith("Date")) return /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
  return value;
}

function projectAuditRow(row: AuditRow) {
  const before = asObject(row.beforeValue);
  const after = asObject(row.afterValue);
  const changes = row.action === "employee.update" && before && after
    ? snapshotFields.flatMap(({ label, path }) => {
      const previous = displayValue(before, path);
      const next = displayValue(after, path);
      return previous === next ? [] : [{ label, before: previous, after: next }];
    })
    : [];
  const fields = row.action === "employee.contact.update" && Array.isArray(after?.fields)
    ? after.fields
    : row.action === "employee.profile_change.apply" ? [after?.field] : [];
  const updatedFields = [...new Set(fields.flatMap((field) => {
    const label = typeof field === "string" ? privateFieldLabels.get(field) : undefined;
    return label ? [label] : [];
  }))];
  if (row.action === "employee.update" && before && after && JSON.stringify(before.profileData) !== JSON.stringify(after.profileData)) {
    updatedFields.push("Thông tin cá nhân");
  }

  return {
    id: row.id,
    action: row.action,
    label: profileActions[row.action] ?? relatedActions[row.action],
    createdAt: row.createdAt,
    actorName: row.actorAccount?.displayName ?? row.employee?.fullName ??
      (row.action === "employee.termination_completed" ? "Hệ thống" : null),
    changes,
    updatedFields
  };
}

@Injectable()
export class EmployeeAuditService {
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService) {}

  list(employeeId: string, scope: ResolvedScope, query: Pick<ListQueryDto, "page" | "limit">) {
    const { skip, take } = pageArgs(query);
    const where: Prisma.AuditLogWhereInput = {
      OR: [
        { entityType: "Employee", entityId: employeeId, action: { in: Object.keys(profileActions) } },
        {
          entityType: { in: ["EmployeeIdentityDocument", "EmployeeRelative", "EmployeeQualification", "EmployeeExperience", "PayrollSecondaryAssignment", "InsuranceMovement"] },
          action: { in: Object.keys(relatedActions) },
          OR: [
            { beforeValue: { path: ["employeeId"], equals: employeeId } },
            { afterValue: { path: ["employeeId"], equals: employeeId } }
          ]
        }
      ]
    };

    return this.prisma.$transaction(async (tx) => {
      const employee = await tx.employee.findFirst({
        where: { AND: [{ id: employeeId }, this.scopes.employeeWhere(scope)] },
        select: { id: true }
      });
      if (!employee) throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");

      const [rows, total] = await Promise.all([
        tx.auditLog.findMany({ where, select: auditSelect, skip, take, orderBy: [{ createdAt: "desc" }, { id: "desc" }] }),
        tx.auditLog.count({ where })
      ]);
      return paginated(rows.map(projectAuditRow), total, query);
    }, { isolationLevel: "RepeatableRead" });
  }
}
