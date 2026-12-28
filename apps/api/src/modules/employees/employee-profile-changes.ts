import {applyReceipts,validReceiptDate} from "./receipt-config";
import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { isEmail, isISO8601 } from "class-validator";
import { isDeepStrictEqual } from "node:util";
import type { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { workflowRunVisibility } from "../workflows/workflow-run-visibility";
import { EMPLOYEE_DIRECTORY_KEYS } from "./employee-permissions";

// Only columns edited by the profile form in HR-04. Identifiers, salary, bank
// accounts, family and HR-35 fields have their own encrypted records and guards.
const textFields = new Set([
  "salutation","permanentWardCode","permanentWardName","permanentProvince","permanentFullAddress",
  "profileCode", "birthDate", "gender", "militaryStatus", "birthPlace", "hometown",
  "nationality", "maritalStatus", "ethnicity", "religion", "syncCode", "generalEducation",
  "previousExperienceYears", "major", "highestEducation", "gpsAttendanceLocation",
  "phone", "email", "personalEmail", "permanentAddress", "permanentWard", "currentAddress",
  "currentWard", "note", "workplace", "workMode", "salaryForm", "skillCoefficient",
  "contractRankId", "birthCount", "dueDate", "bloodPressure", "heartRate", "height",
  "weight", "bloodType", "onboardingStatus"
]);
const partyFields = new Set(["cardNumber", "type", "fromDate", "toDate", "joinPlace", "transferPlace"]);
const relationFields = new Set(["kind", "targetId"]);
const dateFields = new Set(["birthDate", "dueDate", "fromDate", "toDate"]);
const onboardingFlag = /^onboardingItem(?:[1-9]|1\d|2[0-2]|[1-9]\d{2,9})$/;
const receiptDate = /^onboardingDate(?:[1-9]|1\d|2[0-2]|[1-9]\d{2,9})$/;

export function isEditableProfileField(key: string) {
  return textFields.has(key) || onboardingFlag.test(key) || receiptDate.test(key) || key === "partyHistory" || key === "relatedObjects";
}

function visibleText(value: unknown) {
  return typeof value === "string" && !value.trimStart().startsWith("pii:");
}

// A legacy profile may contain extra keys or malformed rows. The editor sees
// only supported fields; saving one field never resubmits the whole projection.
export function projectEditableProfileData(data: unknown): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (!isObject(data)) return result;
  for (const [key, value] of Object.entries(data)) {
    if (!isEditableProfileField(key)) continue;
    if (onboardingFlag.test(key)) {
      if (typeof value === "boolean" || value === "on") result[key] = value === "on" || value;
    } else if (receiptDate.test(key)) {
      if(validReceiptDate(value))result[key]=value;
    } else if (textFields.has(key)) {
      if (visibleText(value) || typeof value === "number") result[key] = String(value);
    } else if (Array.isArray(value)) {
      const fields = key === "partyHistory" ? partyFields : relationFields;
      result[key] = value.filter(isObject).map(row => Object.fromEntries(
        Object.entries(row).filter(([field, item]) => fields.has(field) && visibleText(item))
      )).filter(row => Object.keys(row).length);
    }
  }
  return result;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;
}

function textValue(key: string, value: unknown) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text || text.length > (key === "note" ? 4000 : 512) || text.includes("\0") || text.startsWith("pii:")) {
    throw new BadRequestException("Giá trị trường hồ sơ không hợp lệ.");
  }
  if (dateFields.has(key) && (!/^\d{4}-\d{2}-\d{2}$/.test(text) || !isISO8601(text, { strict: true }))) {
    throw new BadRequestException("Ngày trong hồ sơ không hợp lệ.");
  }
  if ((key === "email" || key === "personalEmail") && !isEmail(text)) {
    throw new BadRequestException("Email cá nhân không hợp lệ.");
  }
  return text;
}

function rows(value: unknown, related: boolean) {
  if (!Array.isArray(value) || value.length > 100) throw new BadRequestException("Danh sách hồ sơ không hợp lệ.");
  const fields = related ? relationFields : partyFields;
  return value.map(item => {
    if (!isObject(item) || !Object.keys(item).length || Object.keys(item).some(key => !fields.has(key))) {
      throw new BadRequestException("Dòng dữ liệu hồ sơ không hợp lệ.");
    }
    const row = Object.fromEntries(Object.entries(item).map(([key, raw]) => [key, textValue(key, raw)]));
    if (related && (!["manager", "mentor", "employee", "task"].includes(row.kind)
      || (row.kind === "task" && !row.targetId)
      || (row.targetId && !/^[\w-]{1,128}$/.test(row.targetId)))) {
      throw new BadRequestException("Đối tượng liên quan không hợp lệ.");
    }
    if (row.fromDate && row.toDate && row.toDate < row.fromDate) {
      throw new BadRequestException("Ngày kết thúc phải từ ngày bắt đầu trở đi.");
    }
    return row;
  });
}

export function parseEmployeeProfileChanges(value: unknown) {
  if (!isObject(value) || !Object.keys(value).length) throw new BadRequestException("Thiếu thay đổi hồ sơ.");
  const changes: Record<string, Prisma.InputJsonValue | null> = {};
  for (const [key, raw] of Object.entries(value)) {
    if (textFields.has(key)) changes[key] = raw === null ? null : textValue(key, raw);
    else if (receiptDate.test(key) && (raw===null || (typeof raw==="string"&&validReceiptDate(raw)))) changes[key]=raw;
    else if (onboardingFlag.test(key) && (typeof raw === "boolean" || raw === null)) changes[key] = raw;
    else if (key === "partyHistory" || key === "relatedObjects") {
      changes[key] = raw === null ? null : rows(raw, key === "relatedObjects");
    } else throw new BadRequestException("Trường hoặc kiểu dữ liệu không được phép sửa trong hồ sơ.");
  }
  return changes;
}

// Recheck new references against the same scope as each picker. An existing
// relation may be kept or removed even if its target has since gone inactive.
async function checkRelatedTargets(
  tx: Prisma.TransactionClient, previous: unknown, next: unknown,
  dataScope: DataScopeService, user?: AuthenticatedUser
) {
  if (!Array.isArray(next)) return;
  const known = new Set(Array.isArray(previous)
    ? previous.filter(isObject).map(row => row.kind + ":" + row.targetId) : []);
  const employees = new Set<string>();
  const tasks = new Set<string>();
  for (const row of next) {
    if (!row.targetId || known.has(row.kind + ":" + row.targetId)) continue;
    (row.kind === "task" ? tasks : employees).add(row.targetId);
  }
  if (!employees.size && !tasks.size) return;
  const invalid = new BadRequestException("Đối tượng liên quan không tồn tại hoặc nằm ngoài phạm vi được xem.");
  if (!user?.account) throw invalid;
  if (employees.size) {
    const scope = await dataScope.resolve(user, EMPLOYEE_DIRECTORY_KEYS);
    const count = await tx.employee.count({
      where: { AND: [dataScope.employeeWhere(scope), { id: { in: [...employees] }, status: "active" }] }
    });
    if (count !== employees.size) throw invalid;
  }
  if (tasks.size) {
    const count = await tx.workflowRunTask.count({
      where: { id: { in: [...tasks] }, run: workflowRunVisibility(user) }
    });
    if (count !== tasks.size) throw invalid;
  }
}

// The GET response has already been redacted and cannot be used as a baseline.
// Lock the current row so simultaneous edits to other keys are not lost.
async function lockProfileData(tx: Prisma.TransactionClient, id: string, departmentId: string) {
  const [current] = await tx.$queryRaw<{ departmentId: string; profileData: Prisma.JsonValue }[]>`
    SELECT "departmentId", "profileData" FROM "Employee" WHERE "id" = ${id} FOR UPDATE
  `;
  if (!current || current.departmentId !== departmentId) {
    throw new ConflictException("Phòng ban đã thay đổi. Tải lại hồ sơ.");
  }
  if (current.profileData !== null && !isObject(current.profileData)) {
    throw new ConflictException("Dữ liệu hồ sơ cũ không đúng định dạng.");
  }
  return { ...current.profileData } as Partial<Record<string, Prisma.InputJsonValue | null>>;
}

// HR managers may submit unrelated edits without any salary grant. Compare
// against the locked value, including an explicit clear, not the GET snapshot.
async function checkSalaryForm(
  previous: unknown, change: Record<string, unknown>, authorize?: () => Promise<void>
) {
  if (!Object.hasOwn(change, "salaryForm") || isDeepStrictEqual(change.salaryForm, previous)) return;
  const value = change.salaryForm;
  if (value == null && previous == null) return;
  if (value !== null && (typeof value !== "string" || !["fixed", "grade", "hourly", "commission"].includes(value))) {
    throw new BadRequestException("Hình thức lương không hợp lệ.");
  }
  if (!authorize) throw new ForbiddenException("Cần quyền quản lý lương để sửa hình thức lương.");
  await authorize();
}

// Legacy callers still replace profileData. Never let that endpoint erase a
// salary setting by omission, replace an encrypted migration value or embed
// unencrypted salary lines. Salary amounts belong to the salary APIs only.
const salaryKey = /salary|salaries|compensation|allowance|bonusAmount/i;

export async function replaceEmployeeProfileData(
  tx: Prisma.TransactionClient, id: string, departmentId: string, replacement: unknown, authorize: () => Promise<void>
) {
  if (!isObject(replacement)) throw new BadRequestException("Dữ liệu hồ sơ không hợp lệ.");
  const current = await lockProfileData(tx, id, departmentId);
  const profile = { ...replacement };
  for (const [key, value] of Object.entries(current)) {
    if (salaryKey.test(key) && !Object.hasOwn(profile, key)) profile[key] = value;
  }
  const pending: object[] = [profile];
  while (pending.length) {
    const row = pending.pop()!;
    for (const [key, value] of Object.entries(row)) {
      if (row === profile && (key === "salaryForm" || isDeepStrictEqual(value, current[key]))) continue;
      if (salaryKey.test(key)) throw new BadRequestException("Hãy cập nhật các khoản lương qua hồ sơ lương.");
      if (value && typeof value === "object") pending.push(value);
    }
  }
  const receiptChanges=Object.fromEntries(Object.entries(profile).filter(([key,value])=>key.startsWith("onboarding")&&current[key]!==value));
  for(const [key,value] of Object.entries(current))if(key.startsWith("onboarding")&&!(key in profile))profile[key]=value;
  await applyReceipts(tx,profile,receiptChanges);
  await checkSalaryForm(current.salaryForm, profile, authorize);
  if (profile.salaryForm === null) delete profile.salaryForm;
  return profile as Prisma.InputJsonObject;
}

export async function mergeEmployeeProfileChanges(
  tx: Prisma.TransactionClient, id: string, departmentId: string,
  changes: ReturnType<typeof parseEmployeeProfileChanges>, dataScope: DataScopeService, user?: AuthenticatedUser,
  authorizeSalary?: () => Promise<void>
) {
  const profile = await lockProfileData(tx, id, departmentId);
  await checkSalaryForm(profile.salaryForm, changes, authorizeSalary);
  for (const [key, value] of Object.entries(changes)) {
    const previous = profile[key];
    // Do not replace a hidden value, or a whole repeated group if its rows
    // contain data the editor did not receive (including encrypted fields).
    if (previous != null) {
      const visible = projectEditableProfileData({ [key]: previous })[key];
      if (visible === undefined || (typeof previous === "object" && !isDeepStrictEqual(previous, visible))) {
        throw new ConflictException("Không thể ghi đè dữ liệu cũ chưa hiển thị đầy đủ trên hồ sơ.");
      }
    }
    if (key === "relatedObjects") await checkRelatedTargets(tx, previous, value, dataScope, user);
    if (value === null) delete profile[key];
    else profile[key] = value;
  }
  await applyReceipts(tx,profile,changes);
  return profile;
}
