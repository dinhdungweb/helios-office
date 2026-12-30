import { historyKeys, historyPlan } from "./profile-import-history";
import { isDeepStrictEqual } from "node:util";
import { BadRequestException, ConflictException } from "@nestjs/common";
import { Prisma, type Employee, type EmployeeStatus } from "@prisma/client";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";
import type { ResolvedScope } from "../../common/data-scope/data-scope.types";
import {
  validateEmployeeAvatar,
  validateIdentityPictures,
  validateRecordFiles,
} from "../employee-records/employee-record-files";
import { RECORD_PII_FIELDS as F } from "../employee-records/employee-records.service";
import { choices, reject, type Cells } from "./profile-import-cells";
import { documents, mask } from "./profile-import-documents";
import { contractInput, one, salaryPeriods } from "./profile-import-terms";
import { contractKeys } from "./profile-import-fields";
import { resolveSalaryGrade } from "../salary-profiles/salary-grade-rules";
import { grossSalaryCodes } from "../employee-fields/position-salary";
import { relatedRecords } from "./profile-import-related";

type DB = Prisma.TransactionClient;
type Actor = { user: AuthenticatedUser; scope: ResolvedScope };
type Target = { id?: string; fullName: string; startDate: string; positionId: string | null };
async function personnel(db: DB, name: string, scope: ResolvedScope) {
  const ref = { equals: name, mode: "insensitive" as const };
  const eligible =
    scope.level === "company"
      ? {}
      : { OR: [{ id: { in: scope.employeeIds } }, { departmentId: { in: scope.departmentIds } }] };
  const matches = await db.employee.findMany({
    where: { AND: [eligible, { status: { not: "resigned" } }, { OR: [{ code: ref }, { fullName: ref }] }] },
    select: { id: true },
    take: 2,
  });
  if (matches.length !== 1) reject("Dùng mã nhân sự hoặc tên duy nhất trong phạm vi quản lý.");
  return matches[0].id;
}
async function noCycle(db: DB, managerId: string, id?: string) {
  if (!id) return;
  const seen = new Set([id]);
  let next: string | null = managerId;
  while (next) {
    if (seen.has(next)) reject("Người quản lý trực tiếp tạo thành vòng lặp.");
    seen.add(next);
    const person: { managerId: string | null } | null = await db.employee.findUnique({
      where: { id: next },
      select: { managerId: true },
    });
    next = person?.managerId ?? null;
  }
}
const native = new Set([
  "status",
  "officialStartDate",
  "endDate",
  "employeeType",
  "avatar",
  "managerId",
  "isDigitalContract",
]);
const special = new Set([
  ...contractKeys,
  ...historyKeys,
  ...native,
  "family",
  "degrees",
  "certificates",
  "salaryAllowances",
  "region",
  "minimumWage",
  "taxCode",
]);
const isProfile = (k: string) => !special.has(k) && !k.startsWith("other:") && !/^(identity|passport)/.test(k);
const iso = (value?: Date | null) => value?.toISOString().slice(0, 10);
const object = (value?: Prisma.JsonValue | null): Prisma.JsonObject =>
  value && typeof value === "object" && !Array.isArray(value) ? value : {};
const confidential =
  /^(identityNumber|passportNumber|taxCode|salaryAllowances|family|certificates|other:.*:(identityNumber|taxCode|accountNumber|number|cardNumber))$/;
export function displayImportValue(key: string, v: unknown) {
  if (typeof v === "boolean" && key.startsWith("onboardingItem")) return v ? "Có" : "Không";
  if (typeof v !== "string") return v;
  if (["insuranceHistory","allowanceHistory","concurrentHistory"].includes(key)) return "Đã có dữ liệu lịch sử";
  if (confidential.test(key)) return ["salaryAllowances", "family", "certificates"].includes(key) ? "••••" : mask(v);
  return choices[key]?.[v] ?? v;
}

export async function planProfile(db: DB, pii: PiiCipherService, actor: Actor, target: Target, c: Cells, pictures: string[] = [], supplementOnly = false) {
  const { id } = target;
  const previous = id
    ? await db.employee.findUniqueOrThrow({
        where: { id },
        select: {
          profileData: true,
          status: true,
          officialStartDate: true,
          endDate: true,
          employeeType: true,
          avatarUrl: true,
          managerId: true,
          isDigitalContract: true,
          wageAssignment: { include: { region: true } },
        },
      })
    : null;
  const profile = object(previous?.profileData);
  const next: Prisma.InputJsonObject & Record<string, Prisma.InputJsonValue> = {};
  const prior: Record<string, unknown> = {};
  const values: Record<string, unknown> = { ...c };
  for (const key of Object.keys(c)) {
    if (isProfile(key)) {
      prior[key] = key === "email" ? (profile.personalEmail ?? profile.email) : profile[key];
      next[key] = key.startsWith("onboardingItem") ? c[key] === "Có" : c[key];
      if (key === "email" && profile.personalEmail) next.personalEmail = c.email;
      if (key.startsWith("onboardingItem") && next[key] === false) {
        const suffix = key.slice("onboardingItem".length);
        if (profile["onboardingDate" + suffix] || profile["onboardingFile" + suffix])
          reject("Mục đã có ngày hoặc tệp tiếp nhận. Kiểm tra hồ sơ trước khi bỏ chọn.");
      }
      values[key] = next[key];
    }
  }
  if (c.contractRankId)
    next.contractRankId = one(
      await db.jobLevel.findMany({ where: { status: "active" } }),
      c.contractRankId,
      "cấp bậc",
    ).id;
  if (c.workplace)
    next.workplace = one(await db.workplace.findMany({ where: { status: "active" } }), c.workplace, "nơi làm việc").id;
  if (c.gpsAttendanceLocation) {
    const places = await db.attendanceLocation.findMany({
      where: { status: "active", type: "gps" },
      select: { id: true, name: true, code: true },
    });
    next.gpsAttendanceLocation = c.gpsAttendanceLocation
      .split(/\s*[;|]\s*/)
      .map((name) => one(places, name, "địa điểm GPS").id)
      .join(",");
  }
  const patch: Partial<
    Pick<
      Employee,
      "status" | "officialStartDate" | "endDate" | "employeeType" | "isDigitalContract" | "managerId" | "avatarUrl"
    >
  > = {};
  if (c.managerId) {
    patch.managerId = await personnel(db, c.managerId, actor.scope);
    await noCycle(db, patch.managerId, id);
  }
  if (c.avatar) {
    await validateEmployeeAvatar(db, actor.user, id, c.avatar);
    patch.avatarUrl = c.avatar;
  }
  if (c.isDigitalContract) patch.isDigitalContract = c.isDigitalContract === "Có";
  if (c.employeeType) patch.employeeType = c.employeeType;
  if (c.status) patch.status = c.status as EmployeeStatus;
  if (c.officialStartDate) patch.officialStartDate = new Date(c.officialStartDate);
  if (c.endDate) patch.endDate = new Date(c.endDate);
  const end = patch.endDate ?? previous?.endDate;
  if (end && end < new Date(target.startDate)) reject("Ngày nghỉ việc trước ngày vào.");
  if (c.status === "resigned" && !end) reject("Cần ngày nghỉ việc cho nhân sự đã nghỉ.");
  if (previous) {
    Object.assign(prior, {
      officialStartDate: iso(previous.officialStartDate),
      endDate: iso(previous.endDate),
      employeeType: previous.employeeType,
      status: previous.status,
      isDigitalContract: previous.isDigitalContract == null ? null : previous.isDigitalContract ? "Có" : "Không",
      managerId: previous.managerId,
      avatar: previous.avatarUrl,
      region: previous.wageAssignment?.region.name,
      minimumWage: previous.wageAssignment?.region.amount.toString(),
    });
  }
  let regionId: string | undefined;
  if (c.region || c.minimumWage) {
    const regions = await db.employeeMinimumWageRegion.findMany({ where: { active: true } });
    const r = c.region ? one(regions, c.region, "vùng lương") : previous?.wageAssignment?.region;
    if (!r || !r.active || (c.minimumWage && !r.amount.equals(c.minimumWage)))
      reject("Vùng lương và mức lương tối thiểu không khớp danh mục.");
    regionId = r.id;
  }
  const { before, fingerprints } = await documents(db, pii, actor.user, id, c,false,pictures);
  Object.assign(prior, before);
  const related = relatedRecords(c, target.fullName);
  if (related.party) {
    const history = Array.isArray(profile.partyHistory) ? profile.partyHistory : [];
    if (!history.some((row) => isDeepStrictEqual(row, related.party))) next.partyHistory = [...history, related.party];
  }
  for (const r of related.family)
    if (r.front || r.back)
      await validateIdentityPictures(
        db,
        actor.user,
        id ?? "",
        { frontFileId: r.front, backFileId: r.back },
        "relative",
      );
  for (const cert of related.certificates)
    if (cert["đính kèm"])
      await validateRecordFiles(db, actor.user, id ?? "", "employee_certificate", [cert["đính kèm"]]);
  for (const key of Object.keys(c).filter(key=>/^onboardingFile[1-9]\d*$/.test(key)))
    if (c[key]) {
      if (
        !id ||
        !(await db.employeeDocument.count({
          where: { employeeId: id, fileId: c[key], file: { status: "ready", purpose: "employee_document" } },
        }))
      )
        reject("Chọn tệp đã đính kèm đúng hồ sơ.");
    }
  const bank = related.input.bankAccounts?.[0];
  if (id && bank) {
    const accounts = await db.employeeBankAccount.findMany({ where: { employeeId: id } });
    if (accounts.some((a) => pii.decrypt(a.accountNumber, F.bank) === bank.accountNumber))
      throw new ConflictException("Tài khoản ngân hàng đã có trong hồ sơ.");
  }
  const history = await historyPlan(db,pii,id,c);
  if (c.contractName && !c.contractCode)
    reject("Ghép Mã hợp đồng đang áp dụng để xác định hợp đồng cần đặt tên.");
  const matches = c.contractName && id ? await db.contract.findMany({
    where: { employeeId: id, code: { equals: c.contractCode, mode: "insensitive" } },
    select: { id: true, displayName: true, status: true },
    take: 2,
  }) : [];
  if (matches.length > 1) reject("Mã hợp đồng trùng nhau trong cùng hồ sơ.");
  const named = matches[0] ?? null;
  if (supplementOnly && c.contractName && !named)
    reject("Không tìm thấy hợp đồng có mã này của nhân sự. Kiểm tra lại mã hợp đồng đang áp dụng.");
  if (named) {
    if (named.status !== "active" || contractKeys.some(k => k !== "contractName" && k !== "contractCode" && c[k]))
      reject("Để bổ sung tên hợp đồng hiện có, chỉ ghép mã và tên hợp đồng đang áp dụng.");
    prior.contractName = named.displayName;
    prior.contractCode = c.contractCode;
  }
  const contract = named ? undefined : await contractInput(
    db,
    c,
    c.signer ? await personnel(db, c.signer, actor.scope) : undefined,
    next.workplace as string | undefined,
  );
  const components = c.salaryAllowances ? await db.salaryComponent.findMany({ where: { status: "active" } }) : [];
  const periods = c.salaryAllowances
    ? salaryPeriods(c.salaryAllowances, components, target.startDate.slice(0, 10))
    : [];
  const salaries = [];
  for (const { step, ...period } of periods) {
    const salaryForm = c.salaryForm || String(profile.salaryForm ?? "fixed");
    if (step) {
      const pair = /^(.+)\/(\d{1,6})$/.exec(step);
      const level = await db.salaryGradeLevel.findFirst({
        where: pair
          ? { grade: { code: { equals: pair[1], mode: "insensitive" } }, level: Number(pair[2]) }
          : { id: step },
        select: { gradeId: true, level: true },
      });
      const gross = period.lines.find((l) =>
        components.some((v) => v.id === l.componentId && grossSalaryCodes.includes(v.code.toLowerCase())),
      );
      if (!level || !gross) reject("Kiểm tra mã ngạch/bậc và khoản lương cơ bản.");
      Object.assign(gross, { gradeId: level.gradeId, gradeLevel: level.level });
    }
    const binding = await resolveSalaryGrade(db, pii, { salaryForm, positionId: target.positionId }, period);
    salaries.push({ ...period, binding });
  }
  if (
    id &&
    salaries.length &&
    (await db.salaryProfile.count({
      where: { employeeId: id, effectiveFrom: { in: salaries.map((s) => new Date(s.effectiveFrom)) } },
    }))
  )
    throw new BadRequestException("Trùng kỳ lương. Kiểm tra hồ sơ lương trước khi nhập.");
  const changed = Object.keys(c).filter(
    (k) => historyKeys.includes(k) ? history.some(group => group.fields.includes(k)) :
      JSON.stringify(prior[k] ?? null) !==
      JSON.stringify(k === "managerId" ? patch.managerId : isProfile(k) ? next[k] : values[k]),
  );
  return { next, patch, regionId, contract, history, named, salaries, related, fingerprints, prior, values, changed };
}
export type ProfilePlan = Awaited<ReturnType<typeof planProfile>>;
