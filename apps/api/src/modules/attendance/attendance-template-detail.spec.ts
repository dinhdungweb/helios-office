import {locationKey} from "./attendance-location-code";
import {beforeHire,carriedOvertime,clockDetails,detailSources,gpsKey,leaveDetails,loadDetails,netPunchGaps,overtimeDetails} from "./attendance-template-detail";
import {compileTemplateFormulas,evaluateTemplateFormulas} from "./attendance-template-formulas";
import {requiresProtectedReport} from "./attendance-template-protected";
import {loadTemplateExtraSources} from "./attendance-template-extra-sources";
import {templateSourceDay} from "./attendance-template-sources";
import {addDays,zonedInstant} from "./engine/zoned-time";

const zone="Asia/Ho_Chi_Minh",date="2026-12-01";
const at=(minute:number)=>zonedInstant(date,minute,zone);
const iso=(minute:number)=>new Date(at(minute)).toISOString();
const rows=(...expressions:string[])=>compileTemplateFormulas(expressions.map((expression,i)=>({
  scope:"MONTH",kind:"constant",key:"QA_"+i,label:"QA",expression:"="+expression,result:"number",personal:false,company:true,description:""
})));
const base={shiftId:null,workedMinutes:0,workUnits:0,paidLeaveUnits:0,lateMinutes:0,earlyMinutes:0,status:"on_time",
  overtimeMinutes:0,flags:[],policySnapshot:null};

describe("AT-26 and AT-27 Trial 569",()=>{
  it("keeps hire offset constant across salary segments and preserves direct date displays",()=>{
    const dates=Array.from({length:31},(_,i)=>addDays(date,i));
    expect(beforeHire(dates,new Date("2025-01-01"))).toBe(0);
    const days=beforeHire(dates,new Date("2026-12-13"));
    expect(days).toBe(11);
    const result=evaluateTemplateFormulas(rows("JOB_DATE_WORK","DATE_JOIN","DATE_REAL","NUMBER_DEPENDENT"),[],dates,undefined,
      {DATE_JOIN:"2026-12-13",DATE_REAL:"",JOB_DATE_WORK:days,NUMBER_DEPENDENT:null});
    expect(result.issues).toEqual([]);
    expect(result.month).toMatchObject({QA_0:11,QA_1:"2026-12-13",QA_2:"",QA_3:null});
  });
  it("counts paid intervals, not dates, and excludes trips from in-person attendance",()=>{
    const cells=Array.from({length:11},(_,i)=>{
      const d=addDays(date,i),hours=i===9?5:i===10?1:4;
      const source=templateSourceDay({...base,otNormalDayMinutes:Math.min(4,hours)*60,otNormalNightMinutes:hours===5?60:0,
        overtimeMinutes:hours*60,policySnapshot:{overtimeSpans:[{start:d+"T11:00:00Z",end:d+"T"+(11+hours)+":00:00Z"}]}},
        d,new Map(),[],{MISSION_SHIFT_FREE:1,MISSIONDAY:0.5},zone);
      source.overtimeParts=overtimeDetails(source.overtimeParts,d,zone,[],null);
      return {date:d,source};
    });
    const result=evaluateTemplateFormulas(rows("COUNT(OVERTIMES!OVERTIME_DETAIL_ID)","SUM(OVERTIMES!OUTSIDE_MINUTE)",
      "SUM(DATES!WORKDAY_ON_REAL)","SUM(OVERTIMES!WORKHOUR)"),cells,cells.map(c=>c.date));
    expect(result.issues).toEqual([]);
    expect(result.month).toMatchObject({QA_0:12,QA_1:0,QA_2:0,QA_3:42});
  });
  it("cuts a night interval only at local midnight and protects against an ambiguous historical total",()=>{
    const parts=[{TIME_START:date+" 22:00:00",TIME_END:"2026-12-02 06:00:00",NIGHT:1},
      {TIME_START:"2026-12-02 06:00:00",TIME_END:"2026-12-02 07:30:00",NIGHT:0}];
    expect(carriedOvertime(parts,"2026-12-02",zone)).toEqual({HOUR_OVERTIME_LIGHT:1.5,HOUR_OVERTIME_NIGHT:6});
    expect(carriedOvertime([{NIGHT:1}],"2026-12-02",zone).HOUR_OVERTIME_NIGHT).toBeNull();
    const gaps=netPunchGaps([{start:at(1420),end:at(1460)}],[{start:at(1430),end:at(1445)},{start:at(1440),end:at(1450)}]);
    expect(overtimeDetails(parts,date,zone,[],gaps).map(p=>p.OUTSIDE_MINUTE)).toEqual([20,0]);
  });
  it("limits location names to requested fields and never forwards raw explanations",async()=>{
    const id="ad94f553-81b2-4f9f-93a1-aeffba54214d",key=gpsKey(id);
    const query=rows("SUM(DATES!"+key+")");
    expect(requiresProtectedReport(query)).toBe(true);
    expect(requiresProtectedReport(rows("COUNT(OVERTIMES!OVERTIME_DETAIL_ID)"))).toBe(false);
    for(const ref of ["OVERTIMES!NOTE","OVERTIMES!GPS_LOCATION","CHECKINOUTS!ADDRESS","OVERTIMES!REASON"])
      expect(requiresProtectedReport(rows("COUNTA("+ref+")"))).toBe(true);
    const request={findMany:async()=>[{type:"checkin_out",requesterId:"a",payload:{date,reason:"PRIVATE",checkIn:"07:10"}},
      {type:"checkin_out",requesterId:"a",payload:{date,reason:"NO_FINGER",checkOut:"19:01"}}]};
    const attendanceRawLog={findMany:async()=>[{employeeId:"a",punchTime:new Date(at(480)),source:"app",locationId:id,locationName:"PRIVATE"}]};
    const attendanceLocation={findMany:async()=>[{id,code:"VP Đà Nẵng",number:1}]};
    const extra=await loadTemplateExtraSources({request,attendanceRawLog,attendanceLocation} as never,["a"],date,date,date,zone,new Set(["CHECKINOUTS"]),undefined,undefined,
      {fields:new Set(),gps:detailSources(query).gps,markers:new Set(),employment:new Map()});
    const logs=extra.get("a")!.get(date)!.CHECKINOUTS!;
    expect(JSON.stringify(logs)).not.toContain("PRIVATE");
    const values=clockDetails(logs,date,[key]);
    expect(values).toMatchObject({[key]:1,CHECK_FIRST:date+" 07:10:00",CHECK_END:date+" 19:01:00",CHECKINOUT_REASON:"NO_FINGER"});
    expect(evaluateTemplateFormulas(query,[{date,source:null,values}],[date]).month.QA_0).toBe(1);
  });
  it("counts a place by its code and by the id used in older formulas",async()=>{
    const id="ad94f553-81b2-4f9f-93a1-aeffba54214d",gone="ad94f553-81b2-4f9f-93a1-aeffba54214e";
    expect(locationKey({code:"AHN.Trụ sở",number:1})).toBe("GPS_AHN_TRU_SO");
    expect(locationKey({code:null,number:3})).toBe("GPS_DD03");
    const keys=["GPS_VP_DA_NANG",gpsKey(id),gpsKey(gone)];
    const query=rows(...keys.map(key=>"SUM(DATES!"+key+")"));
    const own=compileTemplateFormulas([{scope:"DATES",kind:"column",key:"GPS_RIENG",label:"x",expression:"1+1",result:"number",personal:true,company:true,description:""},
      ...[{scope:"MONTH" as const,kind:"column" as const,key:"TONG",label:"x",expression:"SUM(DATES!GPS_RIENG)",result:"number" as const,personal:true,company:true,description:""}]]);
    expect(detailSources(own).gps).toEqual([]);
    expect(requiresProtectedReport(own)).toBe(false);
    const gps=detailSources(query).gps;
    expect(gps).toEqual(keys);
    const punch=(locationId:string)=>({employeeId:"a",punchTime:new Date(at(480)),source:"app",locationId});
    const extra=await loadTemplateExtraSources({request:{findMany:async()=>[]},attendanceRawLog:{findMany:async()=>[punch(id),punch(id),punch(gone)]},
      attendanceLocation:{findMany:async()=>[{id,code:"VP Đà Nẵng",number:1}]}} as never,["a"],date,date,date,zone,new Set(["CHECKINOUTS"]),undefined,undefined,
      {fields:new Set(),gps,markers:new Set(),employment:new Map()});
    expect(clockDetails(extra.get("a")!.get(date)!.CHECKINOUTS!,date,gps)).toMatchObject({[keys[0]]:2,[keys[1]]:2,[keys[2]]:1});
  });
  it("loads no private source by default and honors approved windows and effective dates",async()=>{
    await loadDetails({} as never,["a"],date,date,zone,detailSources([]),true);
    const args=detailSources(rows("NUMBER_DEPENDENT","COUNTA(OVERTIMES!NOTE)"));
    const request={findMany:jest.fn().mockResolvedValue([{requesterId:"a",payload:{ranges:[{date,fromTime:"18:00",toTime:"19:00",note:"QA",rowReason:"PRIVATE"}]}}])};
    const employeeRelative={findMany:async()=>[{employeeId:"a",dependentFrom:new Date(date)},{employeeId:"a",dependentTo:new Date("2026-11-30")}]};
    const data=await loadDetails({request,employeeRelative} as never,["a"],date,date,zone,args,false);
    expect(request.findMany).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({requesterId:{in:["a"]},status:"approved"})}));
    expect(data.dependents("a",date)).toBe(1);
    const values=overtimeDetails([{TIME_START:date+" 18:00:00",TIME_END:date+" 19:00:00"}],date,zone,data.ranges.get("a:"+date)!,null);
    expect(values[0]).toMatchObject({NOTE:"QA",REASON:"",GPS_LOCATION:""});
  });
  it("keeps separate paid and unpaid time and uses stored leave boundaries",()=>{
    const paid={code:"annual",name:"Phép",symbol:"P",units:0.5,paid:true,windows:[{start:iso(480),end:iso(720)}]};
    const unpaid={code:"unpaid",name:"KL",symbol:"KL",units:0.25,paid:false,windows:[{start:iso(780),end:iso(900)}]};
    expect(leaveDetails([paid,unpaid],"","",8,zone)).toEqual({LEAVE_TIME:6,LEAVE_TIME_ATT:4,LEAVE_TIME_NOATT:2,
      CHECK_LEAVE_START:date+" 08:00:00",CHECK_LEAVE_END:date+" 15:00:00"});
  });
});
