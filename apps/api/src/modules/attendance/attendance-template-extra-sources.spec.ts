import {compileTemplateFormulas,evaluateTemplateFormulas} from "./attendance-template-formulas";
import {loadTemplateExtraSources} from "./attendance-template-extra-sources";
describe("template extra source rows",()=>{
 it("keeps a trip's actual credit carried into this cycle, without inventing a new booked window",async()=>{
  const request={findMany:jest.fn().mockResolvedValue([{id:"trip",requesterId:"e",type:"business_trip",code:"CT",payload:{days:[{date:"2026-11-30",fromTime:"22:00",toTime:null}],ranges:[{fromDate:"2026-11-30",toDate:"2026-11-30"}]}}])};
  const data=await loadTemplateExtraSources({request} as never,["e"],"2026-12-01","2026-12-31","2026-12-05","Asia/Ho_Chi_Minh",new Set(["MISSIONS"]),undefined,new Map([["e:2026-12-01",new Map([["trip",6]])]]));
  expect(data.get("e")?.get("2026-12-01")?.MISSIONS).toEqual([expect.objectContaining({MISSION_ID:"trip",HOUR:0,REAL_HOUR:6})]);
  expect(request.findMany).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({requesterId:{in:["e"]},status:"approved",OR:expect.arrayContaining([{type:"business_trip",id:{in:["trip"]}}])})}));
 });
 it("reads scoped approved requests and logs without publishing private payload fields",async()=>{
  const request={findMany:jest.fn().mockResolvedValue([
   {requesterId:"e",type:"absence",code:"VM",payload:{kind:"company",reason:"PRIVATE",ranges:[{date:"2026-12-01",minutes:30,fromTime:"08:30",toTime:"09:00"}]}},
   {id:"trip",requesterId:"e",type:"business_trip",code:"CT",payload:{days:[{date:"2026-12-02",fromTime:null,toTime:null}],ranges:[{fromDate:"2026-12-02",toDate:"2026-12-02"}],destination:"PRIVATE",estimatedCost:500000}},
   {requesterId:"e",type:"checkin_out",code:"GC",payload:{date:"2026-12-02",checkIn:"08:30",checkOut:"18:00",reason:"PRIVATE"}}
  ])};
  const attendanceRawLog={findMany:jest.fn().mockResolvedValue([{employeeId:"e",punchTime:new Date("2026-12-01T01:00:00Z"),deviceId:"M1",source:"machine",direction:null}])};
  const data=await loadTemplateExtraSources({request,attendanceRawLog} as never,["e"],"2026-12-01","2026-12-31","2026-12-05","Asia/Ho_Chi_Minh",new Set(["MEETINGS","MISSIONS","CHECKINOUTS"]));
  const day=data.get("e");
  expect(day?.get("2026-12-01")?.MEETINGS).toEqual([{DATE:"2026-12-01",ROW_COUNT:1,START:"08:30",END:"09:00",TIME_START:"2026-12-01 08:30:00",TIME_END:"2026-12-01 09:00:00",APPROVED_MINUTE:30,APPROVED_HOUR:0.5,OFF_HOUR:null,HAS_PENALTY:0,REASON:"Việc công ty",HAS_SALARY:1}]);
  expect(day?.get("2026-12-01")?.CHECKINOUTS?.[0]).toMatchObject({TIME:"08:00:00",TYPE:"MACHINE",MACHINE_CODE:"M1"});
  expect(day?.get("2026-12-02")?.MISSIONS?.[0]).toMatchObject({MISSION_ID:"trip",DATE_START:"2026-12-02",HOUR:null,REAL_HOUR:null});
  expect(day?.get("2026-12-02")?.CHECKINOUTS).toHaveLength(2);
  expect(JSON.stringify([...day!.entries()])).not.toContain("PRIVATE");
  expect(request.findMany).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({requesterId:{in:["e"]},status:"approved"})}));
  expect(attendanceRawLog.findMany).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({employeeId:{in:["e"]}})}));
 });
});

it("uses the Trial MACHINE/APP/GPS enum without guessing that browser or unknown punches are mobile GPS",async()=>{
 const request={findMany:jest.fn().mockResolvedValue([{requesterId:"e",type:"checkin_out",payload:{date:"2026-12-02",checkIn:"08:30",checkOut:"18:00"}}])};
 const attendanceRawLog={findMany:jest.fn().mockResolvedValue(["machine","app","web","unknown"].map((source,index)=>({employeeId:"e",punchTime:new Date(`2026-12-02T0${index}:00:00Z`),source,deviceId:source==="machine"?"M1":null,direction:null})))};
 const data=await loadTemplateExtraSources({request,attendanceRawLog} as never,["e"],"2026-12-01","2026-12-31","2026-12-05","Asia/Ho_Chi_Minh",new Set(["CHECKINOUTS"]));
 const rows=data.get("e")?.get("2026-12-02")?.CHECKINOUTS??[];
 expect(rows.map(row=>row.TYPE)).toEqual(["APP","APP","MACHINE","GPS",null,null]);expect(rows[2].MACHINE_CODE).toBe("M1");
 const formulas=compileTemplateFormulas([{scope:"MONTH",kind:"constant",key:"TYPE_COUNTS",label:"Loại chốt",expression:'=COUNTIF(CHECKINOUTS!TYPE,"MACHINE")*100+COUNTIF(CHECKINOUTS!TYPE,"APP")*10+COUNTIF(CHECKINOUTS!TYPE,"GPS")',result:"number",personal:false,company:true,description:""}]);
 const result=evaluateTemplateFormulas(formulas,[{date:"2026-12-02",source:null}],["2026-12-02"],undefined,{},new Map([["2026-12-02",{CHECKINOUTS:rows.slice(0,4)}]]));expect(result.month.TYPE_COUNTS).toBe(121);expect(result.issues).toEqual([]);
 const uncertain=evaluateTemplateFormulas(formulas,[{date:"2026-12-02",source:null}],["2026-12-02"],undefined,{},data.get("e"));expect(uncertain.month.TYPE_COUNTS).toBeNull();expect(uncertain.issues.join(" ")).toContain("TYPE");
});

it("counts approved non-penalty ranges as zero and sums recorded flags independently of pay",async()=>{
 const date="2026-12-01";
 const payloads=[{kind:"personal"},{kind:"company"},{kind:"company",hasPenalty:true},{kind:"personal",hasPenalty:false}];
 const request={findMany:jest.fn().mockResolvedValue(payloads.map(payload=>({requesterId:"e",type:"absence",payload:{...payload,ranges:[{date,minutes:30}]}})))};
 const data=await loadTemplateExtraSources({request} as never,["e"],date,date,date,"Asia/Ho_Chi_Minh",new Set(["MEETINGS"]));
 const rows=compileTemplateFormulas([{scope:"MONTH",kind:"column",key:"TEST_FLAGS",label:"QA",expression:"SUM(MEETINGS!HAS_PENALTY)*10000+COUNT(MEETINGS!HAS_PENALTY)*100",result:"number",personal:false,company:true,description:""}]);
 const report=evaluateTemplateFormulas(rows,[{date,source:null}],[date],undefined,{},data.get("e"));
 expect(report.issues).toEqual([]);
 expect(report.month.TEST_FLAGS).toEqual(10400);
});

it("matches MEETINGS!REASON by approved category, never by a private note or supplied label",async()=>{
 const date="2026-12-01";
 const requests=["company","personal","company","personal","unknown"].map(kind=>({
   requesterId:"e", type:"absence",
   payload:{kind,kindLabel:"PRIVATE LABEL",reason:"PRIVATE NOTE",ranges:[{date,minutes:30}]}
 }));
 const request={findMany:jest.fn().mockResolvedValue(requests)};
 const data=await loadTemplateExtraSources({request} as never,["e"],date,date,date,"Asia/Ho_Chi_Minh",new Set(["MEETINGS"]));
 const records=data.get("e")?.get(date)?.MEETINGS;
 expect(records?.map(row=>row.REASON)).toEqual(["Việc công ty","Việc riêng","Việc công ty","Việc riêng",null]);
 expect(JSON.stringify(records)).not.toContain("PRIVATE");
 const expression='COUNT(MEETINGS!HAS_PENALTY)*10000+SUM(MEETINGS!HAS_PENALTY)*1000+COUNTIF(MEETINGS!REASON,"Việc công ty")*100+COUNTIF(MEETINGS!REASON,"Việc riêng")';
 const rows=compileTemplateFormulas([{scope:"MONTH",kind:"column",key:"QA_REASONS",label:"QA",expression,result:"number",personal:false,company:true,description:""}]);
 const report=evaluateTemplateFormulas(rows,[{date,source:null}],[date],undefined,{},new Map([[date,{MEETINGS:records!.slice(0,4)}]]));
 expect(report.issues).toEqual([]);
 expect(report.month.QA_REASONS).toEqual(40202);
});

it("uses the approved penalty on each range, then the legacy request flag, independently of pay",async()=>{
 const date="2026-12-13";
 const request={findMany:jest.fn().mockResolvedValue([
   {requesterId:"e",type:"absence",payload:{hasPenalty:true,ranges:[
     {date,kind:"personal",hasPenalty:false},{date,kind:"company",hasPenalty:1},{date,kind:"company"}]}},
   {requesterId:"e",type:"absence",payload:{ranges:[{date,kind:"personal"},{date,kind:"company",hasPenalty:"yes"}]}}
 ])};
 const data=await loadTemplateExtraSources({request} as never,["e"],date,date,date,"Asia/Ho_Chi_Minh",new Set(["MEETINGS"]));
 expect(data.get("e")?.get(date)?.MEETINGS?.map(r=>[r.HAS_PENALTY,r.HAS_SALARY])).toEqual([[0,0],[1,1],[1,1],[0,0],[null,1]]);
 const rows=compileTemplateFormulas([{scope:"MONTH",kind:"constant",key:"QA",label:"QA",expression:"=SUM(MEETINGS!HAS_PENALTY)*10+COUNT(MEETINGS!HAS_PENALTY)",result:"number",personal:false,company:true,description:""}]);
 const invalid=evaluateTemplateFormulas(rows,[{date,source:null}],[date],undefined,{},data.get("e"));
 expect(invalid.month.QA).toBeNull();
 expect(invalid.issues.join()).toContain("HAS_PENALTY");
 const valid=new Map([[date,{MEETINGS:data.get("e")!.get(date)!.MEETINGS!.slice(0,4)}]]);
 const result=evaluateTemplateFormulas(rows,[{date,source:null}],[date],undefined,{},valid);
 expect(result.issues).toEqual([]);
 expect(result.month.QA).toBe(24);
});

it("drops a trip's days without a shift when its reason says so and reads the catalogue's checkin code (LV-40)",async()=>{
 const trip=(id:string,skipUnassigned?:boolean)=>({id,requesterId:"e",type:"business_trip",code:id,payload:{skipUnassigned,days:[{date:"2026-12-02",fromTime:null,toTime:null},{date:"2026-12-06",fromTime:null,toTime:null,templateOnly:true}],ranges:[{fromDate:"2026-12-02",toDate:"2026-12-06"}]}});
 const request={findMany:jest.fn().mockResolvedValue([trip("skip",true),trip("keep"),
  {requesterId:"e",type:"checkin_out",payload:{date:"2026-12-03",checkIn:"08:30",reason:"Máy chấm công lỗi",reasonCode:"FAIL_MACHINE"}},
  {requesterId:"e",type:"checkin_out",payload:{date:"2026-12-04",checkIn:"08:30",reason:"Lý do riêng của đơn vị"}}])};
 const attendanceRawLog={findMany:jest.fn().mockResolvedValue([])};
 const data=await loadTemplateExtraSources({request,attendanceRawLog} as never,["e"],"2026-12-01","2026-12-31","2026-12-31","Asia/Ho_Chi_Minh",new Set(["MISSIONS","CHECKINOUTS"]));
 const day=(date:string)=>data.get("e")?.get(date);
 expect(day("2026-12-02")?.MISSIONS?.map(row=>row.MISSION_ID)).toEqual(["skip","keep"]);
 expect(day("2026-12-06")?.MISSIONS?.map(row=>row.MISSION_ID)).toEqual(["keep"]);
 expect([day("2026-12-03"),day("2026-12-04")].map(value=>value?.CHECKINOUTS?.[0].REASON)).toEqual(["FAIL_MACHINE",""]);
});
