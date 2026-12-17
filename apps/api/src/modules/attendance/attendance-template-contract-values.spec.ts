import {templateContractValues} from "./attendance-template-contract-values";
const contract={code:"HĐ2026",type:"fixed_term",contractTypeId:"type",contractType:{name:"Có thời hạn"},startDate:new Date("2026-01-01"),endDate:new Date("2026-12-31"),terminatedAt:null,workMode:"full_time",workplaceId:"hq",appendices:[{effectiveFrom:new Date("2026-12-10"),effectiveTo:new Date("2026-12-20"),changes:{workMode:"remote",workplaceId:"branch"}}]};
describe("AT-27 effective contract formula values",()=>{
 it("uses contract terms and inclusive appendix dates without exposing compensation fields",()=>{
  const places=new Map([["hq","Trụ sở"],["branch","Chi nhánh"]]);
  expect(templateContractValues([contract],"2026-12-09",places)).toMatchObject({CONTRACT_CODE:"HĐ2026",CONTRACT_TYPE_ID:"type",CONTRACT_TYPE:"Có thời hạn",CONTRACT_WORK_TYPE:"full_time",WORK_PLACE:"Trụ sở"});
  for(const day of ["2026-12-10","2026-12-20"])expect(templateContractValues([contract],day,places)).toMatchObject({CONTRACT_WORK_TYPE:"Làm việc từ xa",WORK_PLACE:"Chi nhánh",WORK_PLACE_ID:expect.any(String)});
  expect(templateContractValues([contract],"2026-12-21",places).CONTRACT_WORK_TYPE).toBe("full_time");
  expect(Object.keys(templateContractValues([contract],"2026-12-21",places))).toHaveLength(12);
 });
 it("selects the latest effective contract and does not extend one past termination",()=>{
  const successor={...contract,code:"HĐ2027",startDate:new Date("2027-01-01"),endDate:null,terminatedAt:new Date("2027-02-15")};
  expect(templateContractValues([contract,successor],"2027-01-01",new Map()).CONTRACT_CODE).toBe("HĐ2027");
  expect(templateContractValues([contract,successor],"2027-02-16",new Map()).CONTRACT_CODE).toBe("");
 });
});

it("AT-27 uses the signed permanent contract, effective working hours and duration",()=>{
 const row={...contract,signedDate:new Date("2025-12-29"),contractType:{name:"QA 12",durationMonths:12,isProbation:false},
   workingHours:"8",appendices:[{...contract.appendices[0],changes:{workingHours:"7.5"}}]};
 expect(templateContractValues([row],"2026-12-12",new Map())).toMatchObject({
   CONTRACT_TITLE:"QA 12",CONTRACT_DURATION:"1 năm",CONTRACT_HOUR:"7.5",RELDATE_JOIN:"2025-12-29"
 });
 expect(templateContractValues([{...row,contractType:{...row.contractType,isProbation:true,durationMonths:2}}],"2026-12-25",new Map()))
   .toMatchObject({CONTRACT_DURATION:"2 tháng",CONTRACT_HOUR:"8",RELDATE_JOIN:""});
});
it("Trial 7312 returns the effective date without a signing date and the display name of the work mode",()=>{
 const row={...contract,signedDate:null,workMode:"fulltime",startDate:new Date("2026-10-01"),endDate:null,
   contractType:{name:"Không xác định thời hạn",durationMonths:null,isProbation:false},workingHours:"40",appendices:[]};
 expect(templateContractValues([row],"2026-12-31",new Map())).toMatchObject({
   CONTRACT_TITLE:"Không xác định thời hạn",CONTRACT_DURATION:"Vô thời hạn",CONTRACT_HOUR:"40",
   RELDATE_JOIN:"2026-10-01",CONTRACT_DATE_START:"2026-10-01",CONTRACT_WORK_TYPE:"Toàn thời gian"
 });
});

it("AT-61 Trial 583 uses the work-form appendix on the split row and preserves its actual dates",()=>{
 const source={...contract,workMode:"fulltime",endDate:null,appendices:[{code:"QA_PL01",
   effectiveFrom:new Date("2026-12-04"),effectiveTo:new Date("2026-12-06"),changes:{workMode:"parttime"}}]};
 const value=(date:string,from?:string)=>templateContractValues([source],date,new Map(),from);
 expect(value("2026-12-03","2026-12-01")).toMatchObject({CONTRACT_CODE:"HĐ2026",CONTRACT_WORK_TYPE:"Toàn thời gian"});
 expect(value("2026-12-31","2026-12-01")).toMatchObject({CONTRACT_CODE:"QA_PL01",CONTRACT_WORK_TYPE:"Bán thời gian",
   CONTRACT_DATE_START:"2026-12-04",CONTRACT_DATE_FINISH:"2026-12-06"});
 expect(value("2026-12-07").CONTRACT_WORK_TYPE).toBe("Toàn thời gian");
 expect(value("2027-01-01","2027-01-01").CONTRACT_WORK_TYPE).toBe("Toàn thời gian");
});
