import {ConfigService} from "@nestjs/config";
import type {Prisma} from "@prisma/client";
import {PiiCipherService} from "./pii-cipher.service";
import {protectAttendanceFilterStorage} from "./attendance-filter-storage";
import {readEmployeeFilterCriteria} from "../../modules/employee-fields/employee-filter-criteria";

const groups=[{conditions:[{field:"customField",operator:"eq",ids:["builtin:nationalId","PRIVATE_FIXTURE"]}]}];
it("treats PostgreSQL JSON key ordering as unchanged after audit redaction",async()=>{
 const {pii,prisma,query,execute}=fixture();
 query.mockImplementation(async(sql:Prisma.Sql)=>{
  if(sql.sql.includes('FROM "AuditLog"')&&!sql.sql.includes('"id" >'))return [{id:"a",value:{afterValue:{criteriaGroups:[{conditions:[{ref:"builtin:nationalId",field:"customField",valueCount:2,operator:"eq"}]}],id:"t"},beforeValue:null}}] as never;
  return [];
 });
 expect(await protectAttendanceFilterStorage(prisma as never,pii,true)).toEqual({checked:1,changed:0,concurrent:0});expect(execute).not.toHaveBeenCalled();
});
function fixture(){
 const pii=new PiiCipherService(new ConfigService({PII_ENCRYPTION_KEY:"storage migration test key",PII_INDEX_KEY:"index"}));
 const snapshot={template:{id:"t",criteriaGroups:groups},items:[{employee:{id:"e"},total:8}],progress:100};
 const query=jest.fn(async(sql:Prisma.Sql)=>{
  if(sql.sql.includes('"id" >')||sql.sql.includes('("templateId", "month") >'))return [];
  if(sql.sql.includes('FROM "AttendanceTemplate"'))return [{id:"t",value:groups}];
  if(sql.sql.includes('FROM "AuditLog"'))return [{id:"a",value:{beforeValue:null,afterValue:{id:"t",criteriaGroups:groups}}}];
  if(sql.sql.includes('FROM "AttendanceTemplatePeriod"'))return [{templateId:"t",month:"2026-12",value:snapshot}];
  return [];
 });
 const execute=jest.fn().mockResolvedValue(1),prisma={$queryRaw:query,$executeRaw:execute};
 return {pii,prisma,query,execute,snapshot};
}
it("previews without writes and protects legacy criteria, audits and snapshot metadata without changing results",async()=>{
 const {pii,prisma,execute,snapshot}=fixture();
 expect(await protectAttendanceFilterStorage(prisma as never,pii,false)).toEqual({checked:3,changed:3,concurrent:0});expect(execute).not.toHaveBeenCalled();
 expect(await protectAttendanceFilterStorage(prisma as never,pii,true)).toEqual({checked:3,changed:3,concurrent:0});
 const sqls=execute.mock.calls.map(([sql])=>sql as Prisma.Sql);
 expect(readEmployeeFilterCriteria(JSON.parse(String(sqls[0].values[0])),pii)).toEqual(groups);
 expect(String(sqls[1].values[1])).not.toContain("PRIVATE_FIXTURE");
 const next=JSON.parse(String(sqls[2].values[0]));expect(next.items).toEqual(snapshot.items);expect(next.progress).toBe(100);expect(next.template.criteriaGroups).toEqual([]);
 for(const sql of sqls){expect(sql.sql).not.toContain('"updatedAt"');expect(sql.sql).toContain("WHERE");}
});
it("reports concurrent writes rather than overwriting edits",async()=>{
 const {pii,prisma,execute}=fixture();execute.mockResolvedValue(0);
 expect(await protectAttendanceFilterStorage(prisma as never,pii,true)).toEqual({checked:3,changed:0,concurrent:3});
});
it("does not migrate public criteria or already protected and scrubbed records",async()=>{
 const {pii,prisma,query,execute}=fixture();
 query.mockImplementation(async(sql:Prisma.Sql)=>{
  if(sql.sql.includes('"id" >'))return [];
  if(sql.sql.includes('FROM "AttendanceTemplate"'))return [{id:"public",value:[{conditions:[{field:"code",operator:"eq",ids:["QA"]}]}]}];return [];
 });
 expect(await protectAttendanceFilterStorage(prisma as never,pii,true)).toEqual({checked:1,changed:0,concurrent:0});expect(execute).not.toHaveBeenCalled();
});
