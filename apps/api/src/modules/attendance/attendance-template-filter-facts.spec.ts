import {loadTemplateFilterFacts,loadTemplateSubjects,templateFactMatches} from "./attendance-template-filter-facts";
import type {TemplateFilterCondition} from "./attendance-template-filters";

it("derives age and current-year anniversaries from the candidate's own profile and primary join date",async()=>{
 const prisma=fixture();
 prisma.employee.findMany.mockResolvedValue([{...person,startDate:new Date("2026-01-01"),profileData:{birthDate:"11/10/1990",startDate:"1980-01-02",hrAgeYears:"999"}}] as never);
 const facts=(await loadTemplateFilterFacts(prisma as never,["e"],"2026-12-12",true)).get("e")!;
 expect(facts.values).toMatchObject({hrAgeYears:"36",hrAgeFractionYears:"36.2",hrCurrentBirthday:"2026-10-11",hrJoiningAnniversary:"2026-01-01"});
 expect(templateFactMatches(facts,{field:"hrJoiningAnniversary",operator:"eq",ids:["2026-01-01"]})).toBe(true);
 expect(prisma.employee.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{id:{in:["e"]}}}));
 const publicFacts=(await loadTemplateFilterFacts(prisma as never,["e"],"2026-12-12",false)).get("e")!;
 expect(publicFacts.values.hrAgeYears).toBeUndefined();
 expect(prisma.employee.findMany).toHaveBeenLastCalledWith(expect.objectContaining({select:expect.objectContaining({profileData:false})}));
});
const person={id:"e",startDate:new Date("2026-10-20"),userAccount:{id:"u",createdAt:new Date("2026-12-10T17:00:00Z")},payrollSecondaryAssignments:[{department:{id:"d1",name:"Ban A"}},{department:{id:"d2",name:"Ban B"}}],roleSalaries:[{position:{id:"p1",name:"Vị trí A"}}],contracts:[{type:"fixed",contractTypeId:"ct",contractType:{name:"Có thời hạn"},workMode:"onsite",workplaceId:"w1",appendices:[{changes:{workMode:"remote",workplaceId:"w2"}}]}]};
it("uses the profile flag independently of accounts/contracts or forged JSON and omits it without HR access",async()=>{
 const prisma=fixture();prisma.employee.findMany.mockResolvedValue([
  {...person,id:"yes",isDigitalContract:true,userAccount:null,contracts:[],profileData:{isDigitalContract:false}},
  {...person,id:"no",isDigitalContract:false,profileData:{isDigitalContract:true}}
 ] as never);
 const facts=await loadTemplateFilterFacts(prisma as never,["yes","no"],"2026-12-12",true);
 expect(facts.get("yes")?.values.hrDigitalContract).toBe("1");expect(facts.get("no")?.values.hrDigitalContract).toBe("0");
 expect(facts.get("no")?.labels.hrDigitalContract).toEqual({"0":"Không","1":"Có"});
 expect(templateFactMatches(facts.get("yes")!,{field:"hrDigitalContract",operator:"in",ids:["1"]})).toBe(true);
 expect(templateFactMatches(facts.get("no")!,{field:"hrDigitalContract",operator:"in",ids:["0"]})).toBe(true);
 expect(templateFactMatches(facts.get("no")!,{field:"hrDigitalContract",operator:"empty",ids:[]})).toBe(false);
 const hidden=await loadTemplateFilterFacts(prisma as never,["yes"],"2026-12-12",false);
 expect(hidden.get("yes")?.values.hrDigitalContract).toBeUndefined();
 expect(prisma.employee.findMany).toHaveBeenLastCalledWith(expect.objectContaining({select:expect.objectContaining({isDigitalContract:false,profileData:false})}));
});
function fixture(){
 return {employee:{findMany:jest.fn().mockResolvedValue([person])},workplace:{findMany:jest.fn().mockResolvedValue([{id:"w2",name:"Chi nhánh"}])}};
}
describe("AT-26 backed filter facts",()=>{
 it("provides the observed contract name and contract type selectors from the same effective contract catalog",async()=>{
  const facts=(await loadTemplateFilterFacts(fixture() as never,["e"],"2026-12-11")).get("e")!;
  expect(facts.values.contractName).toBe(facts.values.contractType);expect(facts.values.contractName).toBe("ct");
  expect(facts.labels.contractName).toBe("Có thời hạn");
  expect(templateFactMatches(facts,{field:"contractName",operator:"in",ids:["ct"]})).toBe(true);
  expect(templateFactMatches(facts,{field:"contractName",operator:"notIn",ids:["ct"]})).toBe(false);
 });
 it("uses active effective contract/appendix and all current concurrent roles, reading no amounts or secrets",async()=>{
  const prisma=fixture(),facts=(await loadTemplateFilterFacts(prisma as never,["e"],"2026-12-11")).get("e")!;
  expect(facts.values).toMatchObject({contractType:"ct",workMode:"remote",workplace:"w2",secondaryDepartment:["d1","d2"],secondaryPosition:["p1"],accountId:"u",accountCreatedAt:"2026-12-11"});
  expect(facts.labels).toMatchObject({secondaryDepartment:{d1:"Ban A",d2:"Ban B"},contractType:"Có thời hạn",workplace:"Chi nhánh"});
  const query=prisma.employee.findMany.mock.calls[0][0];expect(query.where).toEqual({id:{in:["e"]}});
  expect(query.select.contracts.where).toMatchObject({status:"active",startDate:{lte:new Date("2026-12-11")}});
  expect(query.select.contracts.select.appendices.where).toMatchObject({effectiveFrom:{lte:new Date("2026-12-11")}});
  expect(query.select.roleSalaries.select).toEqual({position:{select:{id:true,name:true}}});
  expect(query.select.userAccount.select).toEqual({id:true,createdAt:true});
 });
 it("does not interpret an excluded secondary department as 'has any other department'",async()=>{
  const facts=(await loadTemplateFilterFacts(fixture() as never,["e"],"2026-12-11")).get("e")!;
  const condition=(operator:TemplateFilterCondition["operator"],ids:string[])=>({field:"secondaryDepartment",operator,ids}) as TemplateFilterCondition;
  expect(templateFactMatches(facts,condition("in",["d2"]))).toBe(true);
  expect(templateFactMatches(facts,condition("notIn",["d1"]))).toBe(false);
  expect(templateFactMatches(facts,condition("notIn",["other"]))).toBe(true);
  expect(templateFactMatches(facts,condition("empty",[]))).toBe(false);
  expect(templateFactMatches({values:{secondaryDepartment:[]},labels:{}},condition("empty",[]))).toBe(true);
 });
 it("compiles derived AND/OR membership and leaves standard fields in the DB predicate",async()=>{
  const prisma=fixture();
  const where=await loadTemplateSubjects(prisma as never,{subjectMode:"criteria",matchMode:"and",employeeIds:[],departmentIds:[],positionIds:[],jobTitleIds:[],criteriaGroups:[{conditions:[{field:"workMode",operator:"in",ids:["remote"]},{field:"code",operator:"contains",ids:["HL-"]}]},{conditions:[{field:"secondaryDepartment",operator:"notIn",ids:["d1"]}]}]},"2026-12-01","2026-12-31");
  expect(where).toEqual({OR:[{AND:[{id:{in:["e"]}},{code:{contains:"HL-",mode:"insensitive"}}]},{AND:[{id:{in:[]}}]}]});
 });
 it("does not read contract/account sources for ordinary fixed membership",async()=>{
  const prisma=fixture();expect(await loadTemplateSubjects(prisma as never,{subjectMode:"list",employeeIds:["e"],matchMode:"and",departmentIds:[],positionIds:[],jobTitleIds:[]},"2026-12-01","2026-12-31")).toEqual({id:{in:["e"]}});
  expect(prisma.employee.findMany).not.toHaveBeenCalled();
 });
});


describe("AT-26 fractional tenure from HR joining date",()=>{
 it("matches the controlled Trial case: 22 days is zero completed months rather than 0.1 elapsed years",async()=>{
  const prisma=fixture();prisma.employee.findMany.mockResolvedValueOnce([{...person,startDate:new Date("2026-11-20")}]);
  const facts=(await loadTemplateFilterFacts(prisma as never,["e"],"2026-12-12")).get("e")!;
  expect(facts.values.tenureYears).toBe("0");
  expect(templateFactMatches(facts,{field:"tenureYears",operator:"eq",ids:["0"]})).toBe(true);
  expect(templateFactMatches(facts,{field:"tenureYears",operator:"eq",ids:["0.1"]})).toBe(false);
 });
 it("matches the two observed Trial examples and treats zero as a value",async()=>{
  const prisma=fixture();
  prisma.employee.findMany.mockResolvedValueOnce([person,{...person,id:"e2",startDate:new Date("2026-09-14")},{...person,id:"e3",startDate:new Date("2026-12-11")}]);
  const facts=await loadTemplateFilterFacts(prisma as never,undefined,"2026-12-11");
  expect(facts.get("e")?.values.tenureYears).toBe("0.1");
  expect(facts.get("e2")?.values.tenureYears).toBe("0.2");
  const condition=(operator:TemplateFilterCondition["operator"],ids:string[])=>({field:"tenureYears",operator,ids}) as TemplateFilterCondition;
  expect(templateFactMatches(facts.get("e3")!,condition("eq",["0"]))).toBe(true);
  expect(templateFactMatches(facts.get("e3")!,condition("empty",[]))).toBe(false);
  expect(templateFactMatches(facts.get("e")!,condition("between",["0","0.2"]))).toBe(true);
  expect(templateFactMatches(facts.get("e")!,condition("gt",["0.1"]))).toBe(false);
  expect(templateFactMatches(facts.get("e2")!,condition("lte",["0.1"]))).toBe(false);
 });
 it("uses numeric AND/OR membership through the same facts as options",async()=>{
  const prisma=fixture();
  const where=await loadTemplateSubjects(prisma as never,{subjectMode:"criteria",matchMode:"and",employeeIds:[],departmentIds:[],positionIds:[],jobTitleIds:[],criteriaGroups:[{conditions:[{field:"tenureYears",operator:"gte",ids:["0"]},{field:"code",operator:"contains",ids:["HL-"]}]}]},"2026-12-01","2026-12-31");
  expect(where).toEqual({OR:[{AND:[{id:{in:["e"]}},{code:{contains:"HL-",mode:"insensitive"}}]}]});
 });
});

it("uses whitelisted HR facts and limits self-service fact queries to the candidate account",async()=>{
 const prisma=fixture();
 prisma.employee.findMany.mockResolvedValue([{...person,profileData:{birthDate:"01/12/2000",gender:"female",height:"170 cm",skillCoefficient:"1.5",taxCode:"SECRET"}}] as never);
 const facts=(await loadTemplateFilterFacts(prisma as never,["e"],"2026-12-11",true)).get("e")!;
 expect(templateFactMatches(facts,{field:"hrBirthDate",operator:"eq",ids:["2000-12-01"]})).toBe(true);
 expect(templateFactMatches(facts,{field:"hrGender",operator:"in",ids:["female"]})).toBe(true);
 expect(templateFactMatches(facts,{field:"hrHeight",operator:"contains",ids:["cm"]})).toBe(true);
 expect(templateFactMatches(facts,{field:"hrSkillCoefficient",operator:"gte",ids:["1.2"]})).toBe(true);
 expect(templateFactMatches(facts,{field:"currentDate",operator:"eq",ids:["startDate","+","52"]})).toBe(true);
 expect(JSON.stringify(facts)).not.toContain("SECRET");
 prisma.employee.findMany.mockClear();
 const where=await loadTemplateSubjects(prisma as never,{subjectMode:"criteria",matchMode:"and",employeeIds:[],departmentIds:[],positionIds:[],jobTitleIds:[],criteriaGroups:[{conditions:[{field:"hrGender",operator:"in",ids:["female"]}]}]},"2026-12-01","2026-12-31",["e"]);
 expect(where).toEqual({OR:[{AND:[{id:{in:["e"]}}]}]});
 expect(prisma.employee.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{id:{in:["e"]}},select:expect.objectContaining({profileData:true})}));
});

it("resolves the configured minimum amount from the typed region rather than an ID or legacy JSON",async()=>{
 const prisma=fixture();prisma.employee.findMany.mockResolvedValue([{...person,wageAssignment:{region:{id:"region-id",name:"QA Region",amount:{toString:()=>"9007199254740993.25"}}},profileData:{minimumWageRegion:"forged-id",minimumWageAmount:"1"}}] as never);
 const facts=(await loadTemplateFilterFacts(prisma as never,["e"],"2026-12-12",true)).get("e")!;
 expect(facts.values.hrMinimumWageRegion).toEqual(["region-id"]);expect(facts.values.hrMinimumWageAmount).toBe("9007199254740993.25");expect(facts.labels.hrMinimumWageRegion).toEqual({"region-id":"QA Region"});
 prisma.employee.findMany.mockResolvedValue([{...person,wageAssignment:null,profileData:{minimumWageRegion:"region-4",minimumWageAmount:"3700000"}}] as never);
 expect((await loadTemplateFilterFacts(prisma as never,["e"],"2026-12-12",true)).get("e")!.values.hrMinimumWageAmount).toBeNull();
 expect((await loadTemplateFilterFacts(prisma as never,["e"],"2026-12-12",false)).get("e")!.values.hrMinimumWageAmount).toBeUndefined();
 expect(prisma.employee.findMany.mock.calls.at(-1)?.[0].select).not.toHaveProperty("wageAssignment");
});

it("respects legacy boolean contract flags only for rows without an explicit override",async()=>{
 const prisma=fixture();
 prisma.employee.findMany.mockResolvedValue([true,"true",1,false].map((flag,i)=>({...person,id:String(i),isDigitalContract:null,profileData:{isDigitalContract:flag}})) as never);
 const facts=await loadTemplateFilterFacts(prisma as never,undefined,"2026-12-13",true);
 expect([...facts.values()].map(row=>row.values.hrDigitalContract)).toEqual(["1","0","0","0"]);
});

describe("AT-26 Trial 560 — official contract date",()=>{
 const active={...person.contracts[0],startDate:new Date("2026-10-01"),signedDate:null,contractType:{name:"Chính thức",isProbation:false}};
 const rows=[
  {...person,id:"effective",contracts:[active]},
  {...person,id:"signed",contracts:[{...active,signedDate:new Date("2026-09-28")}]},
  {...person,id:"profile",officialStartDate:new Date("2025-03-04"),contracts:[active]},
  {...person,id:"probation",contracts:[{...active,contractType:{name:"Thử việc",isProbation:true}}]},
  {...person,id:"none",contracts:[]}
 ];
 it("uses the effective day only for an unsigned official contract without a profile date",async()=>{
  const prisma=fixture();
  prisma.employee.findMany.mockResolvedValue(rows as never);
  const facts=await loadTemplateFilterFacts(prisma as never,rows.map(row=>row.id),"2026-12-13");
  expect([...facts.values()].map(row=>row.values.officialStartDate)).toEqual(["2026-10-01","2026-09-28","2025-03-04",null,null]);
  expect(prisma.employee.findMany.mock.calls[0][0].select.contracts.select).toMatchObject({
   startDate:true,signedDate:true,contractType:{select:{isProbation:true}}
  });
 });
 it("keeps the viewer's candidate scope when matching the same dates as the picker",async()=>{
  const prisma=fixture();
  prisma.employee.findMany.mockResolvedValue(rows.slice(0,1) as never);
  for(const [date,ids] of [["2026-10-01",["effective"]],["2026-10-02",[]],["2026-10-01",["effective"]]] as const){
   const where=await loadTemplateSubjects(prisma as never,{subjectMode:"criteria",matchMode:"and",employeeIds:[],departmentIds:[],positionIds:[],jobTitleIds:[],
    criteriaGroups:[{conditions:[{field:"officialStartDate",operator:"eq",ids:[date]}]}]},"2026-12-01","2026-12-31",["effective"]);
   expect(where).toEqual({OR:[{AND:[{id:{in:ids}}]}]});
   expect(prisma.employee.findMany).toHaveBeenLastCalledWith(expect.objectContaining({where:{id:{in:["effective"]}}}));
  }
 });
});
