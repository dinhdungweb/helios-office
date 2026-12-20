import { ConfigService } from "@nestjs/config";
import type { Prisma, PrismaClient } from "@prisma/client";
import { DECISION_AMOUNT } from "../../modules/personnel-decisions/personnel-decision.handler";
import { PiiCipherService } from "./pii-cipher.service";
import { rotatePii } from "./pii-rotation";

const old = "test first key";
const current = "test new key";
const taxField = { table: "Employee", column: "taxCode" };

it("rotates protected attendance conditions in their JSON envelope while retaining CAS and query structure",async()=>{
 const {first,next,prisma,query,execute}=setup(),field={table:"AttendanceTemplate",column:"criteriaGroups"};
 const plain='[{"conditions":[{"field":"customField","operator":"eq","ids":["builtin:nationalId","PRIVATE_QA"]}]}]';
 const value={sealed:first.encrypt(plain,field)};
 query.mockImplementation(async(sql:Prisma.Sql)=>sql.sql.includes('FROM "AttendanceTemplate"')&&!sql.sql.includes('"id" >')?[{id:"t",value}] as never:[]);
 expect(await rotatePii(prisma,next,true)).toEqual({checked:1,changed:1,concurrent:0});
 const sql=execute.mock.calls[0][0],replacement=JSON.parse(String(sql.values[0]));
 expect(next.decrypt(replacement.sealed,field)).toBe(plain);expect(next.needsRotation(replacement.sealed)).toBe(false);
 expect(sql.values.slice(1)).toEqual(["t",JSON.stringify(value)]);expect(sql.sql).toContain("jsonb_typeof");expect(sql.sql).not.toContain('"updatedAt"');
});

function setup() {
  const first = new PiiCipherService(new ConfigService({ PII_ENCRYPTION_KEY: old, PII_INDEX_KEY: "index" }));
  const next = new PiiCipherService(new ConfigService({ PII_ENCRYPTION_KEY: current, PII_ENCRYPTION_KEYS_OLD: old, PII_INDEX_KEY: "index" }));
  const tax = first.encrypt("0001234567", taxField);
  const line = first.encryptAmount(1500, DECISION_AMOUNT);
  const decision = { items: [{ salary: { lines: [{ componentId: "a", amount: line }], insuranceSalary: null } }], appliedAt: null };
  const query = jest.fn(async (sql: Prisma.Sql) => {
    if (sql.sql.includes('"id" >')) return [];
    if (sql.sql.includes('"taxCode" AS') && sql.sql.includes('FROM "Employee"')) return [{ id: "emp", value: tax }];
    if (sql.values.includes("personnel_decision")) return [{ id: "doc", value: decision }];
    return [];
  });
  const execute = jest.fn<Promise<number>, [Prisma.Sql]>().mockResolvedValue(1);
  const prisma = { $queryRaw: query, $executeRaw: execute } as unknown as PrismaClient;
  return { first, next, tax, decision, query, execute, prisma };
}

it("rotates both encrypted job position salary bounds under their respective field names", async () => {
  const { next, first, execute, query, prisma } = setup();
  const fields = ["salaryMin", "salaryMax"].map(column => ({ table: "JobPositionSettings", column }));
  const amounts = [0, 2345678];
  const originals = fields.map((field, index) => first.encryptAmount(amounts[index], field));
  query.mockImplementation(async sql => {
    if (sql.sql.includes('"id" >') || !sql.sql.includes('FROM "JobPositionSettings"')) return [];
    const index = fields.findIndex(field => sql.sql.includes('"' + field.column + '" AS'));
    return [{ id: "position", value: originals[index] }];
  });
  expect(await rotatePii(prisma, next, true)).toEqual({ checked: 2, changed: 2, concurrent: 0 });
  for (const [index, [sql]] of execute.mock.calls.entries()) {
    expect(sql.values.slice(1)).toEqual(["position", originals[index]]);
    expect(next.decryptAmount(String(sql.values[0]), fields[index])).toBe(amounts[index]);
  }
});

it("rotates the salary grade import payload without changing the history summary", async () => {
  const { next, first, execute, query, prisma } = setup();
  const field = { table: "SalaryGradeImport", column: "payload" };
  const plain = JSON.stringify([{ row: 2, values: ["test", "1820164"] }]);
  const value = first.encrypt(plain, field);
  query.mockImplementation(async sql => sql.sql.includes('FROM "SalaryGradeImport"') && !sql.sql.includes('"id" >')
    ? [{ id: "history", value }] : []);
  expect(await rotatePii(prisma, next, true)).toEqual({ checked: 1, changed: 1, concurrent: 0 });
  const sql = execute.mock.calls[0][0];
  expect(sql.sql).toContain('UPDATE "SalaryGradeImport" SET "payload"');
  expect(sql.values.slice(1)).toEqual(["history", value]);
  expect(next.decrypt(String(sql.values[0]), field)).toBe(plain);
  expect(next.needsRotation(String(sql.values[0]))).toBe(false);
});

it("previews and rotates scalar and JSON amounts without touching indexes or business fields", async () => {
  const { next, tax, decision, execute, prisma, first } = setup();
  expect(await rotatePii(prisma, next, false)).toEqual({ checked: 2, changed: 2, concurrent: 0 });
  expect(execute).not.toHaveBeenCalled();
  expect(await rotatePii(prisma, next, true)).toEqual({ checked: 2, changed: 2, concurrent: 0 });
  const [employee, request] = execute.mock.calls.map(([sql]) => sql);
  const [replacement, id, original] = employee.values as string[];
  expect([id, original]).toEqual(["emp", tax]);
  expect(employee.sql).not.toContain("taxCodeIndex");
  expect(next.decrypt(replacement, taxField)).toBe("0001234567");
  expect(next.needsRotation(replacement)).toBe(false);
  expect(next.index("0001234567", "tax_code")).toEqual(first.index("0001234567", "tax_code"));
  const rotated = JSON.parse(String(request.values[0]));
  expect(request.values[2]).toBe(JSON.stringify(decision));
  const { amount, componentId } = rotated.items[0].salary.lines[0];
  expect(next.decryptAmount(amount, DECISION_AMOUNT)).toBe(1500);
  expect(componentId).toBe("a");
  expect(rotated.appliedAt).toBeNull();
});

it("reports concurrent writes and refuses to handle a value that cannot be authenticated", async () => {
  const { query, execute, next, prisma } = setup();
  execute.mockResolvedValueOnce(0);
  expect(await rotatePii(prisma, next, true)).toEqual({ checked: 2, changed: 1, concurrent: 1 });
  query.mockResolvedValueOnce([{ id: "emp", value: "fake unencrypted number" }]);
  await expect(rotatePii(prisma, next, false)).rejects.toThrow("Không xác thực được EmployeeIdentityDocument.number");
});

it("rotates custom definitions and composite-key values with their original authenticated context",async()=>{
 const {first,next,prisma,query,execute}=setup();
 const field={table:"EmployeeCustomFieldValue",column:"employee/field"};
 const value=first.encrypt(JSON.stringify("private value"),field),definition=first.encrypt('{"name":"Private default"}',{table:"EmployeeField",column:"definition"});
 query.mockImplementation(async(sql:Prisma.Sql)=>{
  if(sql.sql.includes('"id" >')||sql.sql.includes('("employeeId", "fieldId") >'))return [];
  if(sql.sql.includes('FROM "EmployeeField"'))return [{id:"field",value:definition}];
  if(sql.sql.includes('FROM "EmployeeCustomFieldValue"'))return [{employeeId:"employee",fieldId:"field",value}] as never;
  return [];
 });
 expect(await rotatePii(prisma,next,false)).toEqual({checked:2,changed:2,concurrent:0});
 expect(execute).not.toHaveBeenCalled();
 expect(await rotatePii(prisma,next,true)).toEqual({checked:2,changed:2,concurrent:0});
 const sql=execute.mock.calls[1][0];
 expect(sql.values.slice(1)).toEqual(["employee","field",value]);
 expect(next.decrypt(String(sql.values[0]),field)).toBe(JSON.stringify("private value"));
 expect(sql.sql).not.toContain('"version"');expect(sql.sql).not.toContain('"updatedAt"');
 execute.mockClear();execute.mockResolvedValue(0);
 expect(await rotatePii(prisma,next,true)).toEqual({checked:2,changed:0,concurrent:2});
});
