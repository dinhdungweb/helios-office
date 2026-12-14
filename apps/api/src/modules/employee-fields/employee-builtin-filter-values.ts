import {rosterSalaryLines} from "./position-salary";
import {Prisma} from "@prisma/client";
import {attendanceBank} from "./attendance-banks";
import {employeeEmploymentFacts} from "../employees/employee-employment-facts";
import type {PrismaService} from "../../common/prisma/prisma.service";
import type {PiiCipherService} from "../../common/pii/pii-cipher.service";
import {RECORD_PII_FIELDS} from "../employee-records/employee-records.service";
import {employeeBuiltinCatalog,type EmployeeBuiltinFilterKey} from "./employee-builtin-filters";
import {employeePlannedDepartureDates} from "./employee-planned-departure-dates";
import {employeeProbationExpiries} from "./employee-probation-expiry";
import {employeeSalaryEffectiveDates} from "./employee-salary-effective-dates";
import {companyDay} from "../approvals/engine/company-day";
import {employeeProfileAuthors} from "./employee-profile-authors";

export type EmployeeBuiltinValues=Map<string,Partial<Record<EmployeeBuiltinFilterKey,string[]>>>;
const date=(value:Date|null)=>value?.toISOString().slice(0,10)??null;

// This is an internal facts reader. Attendance visibility checks are mandatory
// at its callers; a personal projection always supplies its single employee ID.
// Select encrypted numbers only when that particular predicate requests them.
export async function loadEmployeeBuiltinValues(prisma:PrismaService,pii:PiiCipherService,requested:EmployeeBuiltinFilterKey[],candidateIds?:string[],today=companyDay().toISOString().slice(0,10)):Promise<EmployeeBuiltinValues>{
 const keys=new Set(requested),has=(key:EmployeeBuiltinFilterKey)=>keys.has(key);
 const people=await prisma.employee.findMany({where:candidateIds?{id:{in:candidateIds}}:{},select:{id:true,taxCode:has("taxCode"),userAccountId:has("linkedAccount"),
  ...(has("legalEntity")?{legalEntity:true}:{}),
  ...(has("signatureActive")||has("signatureCreated")||has("signatureIssuedOn")?{signatureState:true,signatureIssuedOn:has("signatureIssuedOn")}:{})}});
 const ids=people.map(person=>person.id),result:EmployeeBuiltinValues=new Map(ids.map(id=>[id,{}]));
 const add=(id:string,key:EmployeeBuiltinFilterKey,value:string|null|undefined)=>{
  if(!has(key)||value==null||!value.trim()||!result.has(id))return;
  const entry=result.get(id)!,values=entry[key]??[];if(!values.includes(value))values.push(value);entry[key]=values;
 };
 for(const person of people){
  if(has("legalEntity"))add(person.id,"legalEntity",person.legalEntity?.trim());
  const created=person.signatureState==="created"||person.signatureState==="active";
  add(person.id,"signatureCreated",created?"1":"0");
  add(person.id,"signatureActive",person.signatureState==="active"?"1":"0");
  if(has("signatureIssuedOn")&&created)add(person.id,"signatureIssuedOn",date(person.signatureIssuedOn));
  if(has("taxCode")&&person.taxCode)add(person.id,"taxCode",pii.decrypt(person.taxCode,RECORD_PII_FIELDS.taxCode));
  if(has("linkedAccount"))add(person.id,"linkedAccount",person.userAccountId);
 }
 if(!ids.length)return result;
 const national=["nationalId","nationalIdIssuedOn","nationalIdIssuedPlace","nationalIdFrontImage","nationalIdBackImage"].some(key=>keys.has(key as EmployeeBuiltinFilterKey));
 const passport=["passportNumber","passportIssuedOn","passportExpiresOn","passportIssuedPlace","passportType"].some(key=>keys.has(key as EmployeeBuiltinFilterKey));
 const bank=["bankNumber","bankAccountName","bankName"].some(key=>keys.has(key as EmployeeBuiltinFilterKey));
 const imageFields=[...(has("nationalIdFrontImage")?["identityFrontImage"]:[]),...(has("nationalIdBackImage")?["identityBackImage"]:[])];
 const [documents,banks,education,attachments,images,authors,salaries,certificates,probations,departures,labels,employment]=await Promise.all([
  national||passport?prisma.employeeIdentityDocument.findMany({where:{employeeId:{in:ids},kind:{in:[...(national?["national_id"]:[]),...(passport?["passport"]:[])]}},select:{employeeId:true,kind:true,number:has("nationalId")||has("passportNumber"),issuedDate:has("nationalIdIssuedOn")||has("passportIssuedOn"),issuedPlace:has("nationalIdIssuedPlace")||has("passportIssuedPlace"),expiryDate:has("passportExpiresOn"),subType:has("passportType"),frontFileId:has("nationalIdFrontImage"),backFileId:has("nationalIdBackImage")},orderBy:[{createdAt:"asc"},{id:"asc"}]}):[],
  bank?prisma.employeeBankAccount.findMany({where:{employeeId:{in:ids}},select:{employeeId:true,accountNumber:has("bankNumber"),accountName:has("bankAccountName"),bankName:has("bankName")},orderBy:[{isPrimary:"desc"},{createdAt:"asc"},{id:"asc"}]}):[],
  has("educationInstitution")?prisma.employeeQualification.findMany({where:{employeeId:{in:ids},kind:"education"},select:{employeeId:true,institution:true}}):[],
  has("attachmentCount")?prisma.employeeDocument.groupBy({by:["employeeId"],where:{employeeId:{in:ids}},_count:{_all:true}}):[],
  imageFields.length?prisma.employeeDocument.findMany({where:{employeeId:{in:ids},fieldName:{in:imageFields}},select:{employeeId:true,fieldName:true}}):[],
  employeeProfileAuthors(prisma,ids,has("profileCreatedBy"),has("profileUpdatedBy")),
  has("salaryEffectiveDate")||has("positionSalary")?employeeSalaryEffectiveDates(prisma,ids,today,has("positionSalary")):[],
  has("certificateType")?prisma.employeeQualificationCertificateType.findMany({where:{qualification:{employeeId:{in:ids},kind:"certificate"}},select:{typeId:true,qualification:{select:{employeeId:true}}}}):[],
  has("probationExpiresOn")?employeeProbationExpiries(prisma,ids):[],
  has("plannedDepartureOn")?employeePlannedDepartureDates(prisma,ids,today):[],
  has("labels")?prisma.employeeLabelAssignment.findMany({where:{employeeId:{in:ids}},select:{employeeId:true,labelId:true}}):[],
  ["temporaryLeaveFrom","temporaryLeaveTo","returnedToWorkOn","employmentLeaveReason"].some(key=>keys.has(key as EmployeeBuiltinFilterKey))?employeeEmploymentFacts(prisma,ids,today):new Map()
 ]);
 // Identity forms list every stored document of each kind; the corresponding
 // scalar filter matches any document, with negative operators excluding all.
 for(const row of documents){
  if(row.kind==="national_id"){
   if(has("nationalId"))add(row.employeeId,"nationalId",pii.decrypt(row.number,RECORD_PII_FIELDS.document));
   if(has("nationalIdIssuedOn"))add(row.employeeId,"nationalIdIssuedOn",date(row.issuedDate));
   if(has("nationalIdIssuedPlace"))add(row.employeeId,"nationalIdIssuedPlace",row.issuedPlace);
  }else{
   if(has("passportNumber"))add(row.employeeId,"passportNumber",pii.decrypt(row.number,RECORD_PII_FIELDS.document));
   if(has("passportIssuedOn"))add(row.employeeId,"passportIssuedOn",date(row.issuedDate));
   if(has("passportExpiresOn"))add(row.employeeId,"passportExpiresOn",date(row.expiryDate));
   if(has("passportIssuedPlace"))add(row.employeeId,"passportIssuedPlace",row.issuedPlace);
   if(has("passportType"))add(row.employeeId,"passportType",row.subType);
  }
 }
 // The primary account (or first account if none is marked primary) is the
 // account displayed by the profile's scalar bank fields.
 const bankSeen=new Set<string>();
 for(const row of banks){
  if(bankSeen.has(row.employeeId))continue;bankSeen.add(row.employeeId);
  if(has("bankNumber"))add(row.employeeId,"bankNumber",pii.decrypt(row.accountNumber,RECORD_PII_FIELDS.bank));
  if(has("bankAccountName"))add(row.employeeId,"bankAccountName",row.accountName);
  if(has("bankName")){
   // Keep legacy condition hashes valid alongside the directory option.
   add(row.employeeId,"bankName",row.bankName);
   add(row.employeeId,"bankName",attendanceBank(row.bankName)?.stored);
  }
 }
 for(const [id,row] of employment){add(id,"temporaryLeaveFrom",row.leaveFrom);add(id,"temporaryLeaveTo",row.leaveTo);add(id,"returnedToWorkOn",row.returnedOn);add(id,"employmentLeaveReason",row.reasonId);}
 for(const row of labels)add(row.employeeId,"labels",row.labelId);
 for(const row of certificates)add(row.qualification.employeeId,"certificateType",row.typeId);
 for(const row of departures)add(row.employeeId,"plannedDepartureOn",date(row.date));
 for(const row of probations)add(row.employeeId,"probationExpiresOn",date(row.endDate));
 for(const row of salaries){
  add(row.employeeId,"salaryEffectiveDate",date(row.effectiveFrom));
  // Only the explicit position component of this revision is selected.
  // Preserve the distinction between a missing value and an explicit zero.
  if(has("positionSalary")&&row.lines?.length){
   const total=rosterSalaryLines(row.lines).reduce((sum,line)=>sum+BigInt(pii.decryptAmount(line.amount,{table:"SalaryProfileLine",column:"amount"})),0n);
   add(row.employeeId,"positionSalary",String(total));
  }
 }
 // Trial 575/576: an import stays blank through import overwrites, until
 // a manual save. Aggregate in the DB so no profile payload leaves it.
 if(has("positionSalary")){
  const missing=ids.filter(id=>!result.get(id)?.positionSalary);
  if(missing.length){
   const imported=await prisma.$queryRaw<{entityId:string}[]>(Prisma.sql`
    SELECT "entityId" FROM "AuditLog"
    WHERE "source" = 'domain' AND "entityType" = 'Employee'
      AND "entityId" IN (${Prisma.join(missing)})
      AND "action" IN ('employee.create','employee.update','employee_bank.replace')
    GROUP BY "entityId"
    HAVING bool_or("action" = 'employee.create' AND "afterValue"->>'source' = 'import')
       AND NOT bool_or("action" = 'employee_bank.replace'
         OR ("action" = 'employee.update' AND ("afterValue"->>'source') IS DISTINCT FROM 'import'))
   `);
   for(const {entityId} of imported){
    const facts=entityId&&result.get(entityId);
    if(facts&&!facts.positionSalary)facts.positionSalary=[""];
   }
  }
 }
 for(const row of education)add(row.employeeId,"educationInstitution",row.institution);
 for(const row of authors.creators)add(row.entityId,"profileCreatedBy",row.actorAccountId);
 for(const row of authors.updaters)add(row.entityId,"profileUpdatedBy",row.actorAccountId);
 if(imageFields.length){
  const front=new Set([...documents.filter(row=>row.kind==="national_id"&&row.frontFileId).map(row=>row.employeeId),...images.filter(row=>row.fieldName==="identityFrontImage").map(row=>row.employeeId)]);
  const back=new Set([...documents.filter(row=>row.kind==="national_id"&&row.backFileId).map(row=>row.employeeId),...images.filter(row=>row.fieldName==="identityBackImage").map(row=>row.employeeId)]);
  for(const id of ids){add(id,"nationalIdFrontImage",front.has(id)?"1":"0");add(id,"nationalIdBackImage",back.has(id)?"1":"0");}
 }
 if(has("attachmentCount")){
  const counts=new Map(attachments.map(row=>[row.employeeId,row._count._all]));
  for(const id of ids)add(id,"attachmentCount",String(counts.get(id)??0));
 }
 return result;
}

export function employeeBuiltinCatalogValues(facts:EmployeeBuiltinValues,keys:EmployeeBuiltinFilterKey[]){
 return Object.fromEntries(keys.filter(employeeBuiltinCatalog).map(key=>[key,[...new Set([...facts.values()].flatMap(values=>values[key]??[]))].sort((a,b)=>a.localeCompare(b,"vi"))])) as Partial<Record<EmployeeBuiltinFilterKey,string[]>>;
}
