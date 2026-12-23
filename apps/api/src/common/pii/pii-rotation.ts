import { Prisma, type PrismaClient } from "@prisma/client";
import { RECORD_PII_FIELDS } from "../../modules/employee-records/employee-records.service";
import { COMPENSATION_PII_FIELD } from "../../modules/employee-records/profile-data-import.service";
import { COMPENSATION_AMOUNT_KEY, COMPENSATION_UNREADABLE_KEY } from "../../modules/employee-records/profile-data-split";
import { PROFILE_CHANGE_CIPHER } from "../../modules/employees/profile-change.handler";
import { DECISION_AMOUNT } from "../../modules/personnel-decisions/personnel-decision.handler";
import { gradeAmountFields, gradeBaseField, positionSalaryFields } from "../../modules/salary-profiles/salary-grade-rules";
import { SALARY_PII } from "../../modules/salary-profiles/salary-profiles.service";
import type { PiiCipherService, PiiField } from "./pii-cipher.service";

type JsonPath = readonly string[];
type JsonTarget = { path: JsonPath; field: PiiField };
type Target = PiiField & { json?: JsonTarget[]; requestType?: string; envelope?:boolean };

const targets: Target[] = [
  ...Object.values(RECORD_PII_FIELDS),
  { table: "EmployeeImportedHistory", column: "payload" },
  SALARY_PII.insuranceSalary,
  SALARY_PII.lineAmount,
  gradeBaseField,
  ...Object.values(gradeAmountFields),
  ...Object.values(positionSalaryFields),
  { table: "SalaryGradeImport", column: "payload" },
  { table: "ContractComponentSettings", column: "amount" },
  { table: "ContractCatalogImport", column: "payload" },
  { table: "ContractApprovalDraft", column: "dataCipher" },
  SALARY_PII.contractBasic,
  SALARY_PII.contractInsurance,
  { table: "EmployeeReward", column: "amount" },
  { table: "EmployeeDiscipline", column: "compensation" },
  { table: "EmployeeWelfareGrant", column: "amount" },
  { ...SALARY_PII.contractAllowance, json: [{ path: ["*", "amount"], field: SALARY_PII.contractAllowance }] },
  { table: "Employee", column: "profileData", json: [
    { path: [COMPENSATION_AMOUNT_KEY], field: COMPENSATION_PII_FIELD },
    { path: [COMPENSATION_UNREADABLE_KEY], field: COMPENSATION_PII_FIELD }
  ] },
  { table: "Request", column: "payload", requestType: "profile_change", json: [
    { path: ["sealed"], field: PROFILE_CHANGE_CIPHER }
  ] },
  { table: "Request", column: "payload", requestType: "personnel_decision", json: [
    { path: ["items", "*", "salary", "lines", "*", "amount"], field: DECISION_AMOUNT },
    { path: ["items", "*", "salary", "insuranceSalary"], field: DECISION_AMOUNT }
  ] },
  { table: "EmployeeField", column: "definition" },
  {table:"AttendanceTemplate",column:"criteriaGroups",envelope:true,json:[{path:["sealed"],field:{table:"AttendanceTemplate",column:"criteriaGroups"}}]}
];

function mapAt(value: Prisma.JsonValue, path: JsonPath, transform: (value: Prisma.JsonValue) => Prisma.JsonValue): Prisma.JsonValue {
  const [key, ...rest] = path;
  if (key === undefined) return transform(value);
  if (value === null) return value;
  if (key === "*" && Array.isArray(value)) {
    const mapped = value.map((item) => mapAt(item, rest, transform));
    return mapped.every((item, i) => item === value[i]) ? value : mapped;
  }
  if (key !== "*" && typeof value === "object" && !Array.isArray(value)) {
    const child = value[key];
    if (child === undefined) return value;
    const mapped = mapAt(child, rest, transform);
    return mapped === child ? value : { ...value, [key]: mapped };
  }
  throw new Error("Cấu trúc JSON không khớp.");
}

// Use original ciphertext/JSON in the update predicate so concurrent business writes always win.
// SQL keeps updatedAt and the HMAC indexes intact even while IDs and references remain the same.
export async function rotatePii(prisma: Pick<PrismaClient, "$queryRaw" | "$executeRaw">, pii: PiiCipherService, apply: boolean) {
  const report = { checked: 0, changed: 0, concurrent: 0 };
  for (const target of targets) {
    // The identifiers are exclusively the fixed field names above. Cursor, type and values are bound parameters.
    const table = Prisma.raw(`"${target.table}"`);
    const column = Prisma.raw(`"${target.column}"`);
    const restrict = target.requestType ? Prisma.sql`AND "type" = ${target.requestType}` : target.envelope?Prisma.sql`AND jsonb_typeof(${column}) = 'object' AND ${column} ? 'sealed'`:Prisma.empty;
    let cursor: string | null = null;
    for (;;) {
      const after = cursor === null ? Prisma.empty : Prisma.sql`AND "id" > ${cursor}`;
      const entries: { id: string; value: Prisma.JsonValue }[] = await prisma.$queryRaw(Prisma.sql`
        SELECT "id", ${column} AS "value" FROM ${table}
        WHERE ${column} IS NOT NULL ${restrict} ${after} ORDER BY "id" LIMIT 250
      `);
      if (!entries.length) break;
      for (const { id, value } of entries) {
        const convert = (stored: Prisma.JsonValue, field: PiiField) => {
          if (stored === null) return stored;
          if (!pii.isEncrypted(stored)) throw new Error("Ô chưa được mã hóa.");
          const plain = pii.decrypt(stored, field);
          report.checked += 1;
          return pii.needsRotation(stored) ? pii.encrypt(plain, field) : stored;
        };
        let next: Prisma.JsonValue;
        try {
          next = target.json
            ? target.json.reduce((state, { path, field }) => mapAt(state, path, (stored) => convert(stored, field)), value)
            : convert(value, target);
        } catch {
          throw new Error(`Không xác thực được ${target.table}.${target.column}. Kiểm tra khóa cũ, dữ liệu chuyển đổi và định dạng trước khi chạy lại.`);
        }
        if (next === value) continue;
        if (!apply) {
          report.changed += 1;
          continue;
        }
        const replacement = target.json ? Prisma.sql`${JSON.stringify(next)}::jsonb` : Prisma.sql`${next}`;
        const original = target.json ? Prisma.sql`${JSON.stringify(value)}::jsonb` : Prisma.sql`${value}`;
        const count = await prisma.$executeRaw(Prisma.sql`
          UPDATE ${table} SET ${column} = ${replacement}
          WHERE "id" = ${id} AND ${column} = ${original} ${restrict}
        `);
        report.changed += count;
        report.concurrent += Number(count === 0);
      }
      cursor = entries[entries.length - 1].id;
    }
  }
  const custom = await rotateEmployeeCustomFields(prisma, pii, apply);
  report.checked += custom.checked;
  report.changed += custom.changed;
  report.concurrent += custom.concurrent;
  return report;
}

// This table uses a composite key and row-specific authenticated data. Do not
// rotate it as a scalar with a fixed column key or a fictitious surrogate ID.
async function rotateEmployeeCustomFields(prisma: Pick<PrismaClient, "$queryRaw" | "$executeRaw">, pii: PiiCipherService, apply: boolean) {
  const report = { checked: 0, changed: 0, concurrent: 0 };
  let cursor: {employeeId:string;fieldId:string}|null = null;
  for (;;) {
    const after = cursor ? Prisma.sql`WHERE ("employeeId", "fieldId") > (${cursor.employeeId}, ${cursor.fieldId})` : Prisma.empty;
    const entries: {employeeId:string;fieldId:string;value:string}[] = await prisma.$queryRaw(Prisma.sql`
      SELECT "employeeId", "fieldId", "value" FROM "EmployeeCustomFieldValue"
      ${after} ORDER BY "employeeId", "fieldId" LIMIT 250
    `);
    if (!entries.length) break;
    for (const row of entries) {
      const field={table:"EmployeeCustomFieldValue",column:row.employeeId+"/"+row.fieldId};
      let plain:string;
      try {
        if(!pii.isEncrypted(row.value))throw new Error();
        plain=pii.decrypt(row.value,field);
      } catch { throw new Error("Không xác thực được EmployeeCustomFieldValue.value. Kiểm tra khóa cũ và định dạng trước khi chạy lại."); }
      report.checked++;
      if(!pii.needsRotation(row.value))continue;
      if(!apply){report.changed++;continue;}
      const next=pii.encrypt(plain,field);
      const count=await prisma.$executeRaw(Prisma.sql`
        UPDATE "EmployeeCustomFieldValue" SET "value"=${next}
        WHERE "employeeId"=${row.employeeId} AND "fieldId"=${row.fieldId} AND "value"=${row.value}
      `);
      report.changed+=count;report.concurrent+=Number(count===0);
    }
    cursor=entries[entries.length-1];
  }
  return report;
}
