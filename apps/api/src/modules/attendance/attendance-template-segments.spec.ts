import {templateEmploymentDays,templateSegments,templateSalaryFacts,templateContractFacts,templateSplitModes,type TemplateSplitFacts,type TemplateContractPeriod} from "./attendance-template-segments";
import {datesBetween} from "../shifts/shift-resolver";
import type {SplitChange} from "./attendance-timesheet.service";

const dates=datesBetween("2026-12-01","2026-12-31");
const old={department:{id:"old",name:"Old"},position:{id:"p1",name:"P1"},jobTitle:{id:"j1",name:"J1"}};
const current={department:{id:"new",name:"New"},position:{id:"p2",name:"P2"},jobTitle:{id:"j2",name:"J2"}};
const facts:TemplateSplitFacts={standard:"26",salary:"s1",allowance:"a1",contract:"c1",workForm:"onsite",level:"l1"};
const change=(date:string,before:SplitChange["before"],after:SplitChange["after"]):SplitChange=>({date,kind:"transfer",before,after});

describe("template period rows",()=>{
  it("keeps legacy selections and de-duplicates multiple selections",()=>{
    expect(templateSplitModes({splitMode:"organization",splitModes:[]})).toEqual(["organization"]);
    expect(templateSplitModes({splitMode:"none",splitModes:["contract","organization","contract"]})).toEqual(["contract","organization"]);
    expect(templateSplitModes({splitMode:"none"})).toEqual([]);
  });
  it("combines simultaneous changes and covers every day exactly once",()=>{
    const states=templateEmploymentDays(dates,current,[change("2026-12-10",old,current)]);
    const rows=templateSegments(dates,states,["organization","contract","position_salary"],date=>({...facts,contract:date<"2026-12-10"?"c1":"c2",salary:date<"2026-12-20"?"s1":"s2"}));
    expect(rows.map(row=>[row.from,row.to,row.department.id])).toEqual([["2026-12-01","2026-12-09","old"],["2026-12-10","2026-12-19","new"],["2026-12-20","2026-12-31","new"]]);
    expect(rows.flatMap(row=>datesBetween(row.from,row.to))).toEqual(dates);
  });
  it("reconstructs historical terms even when organizational changes are not a selected split",()=>{
    const states=templateEmploymentDays(dates,current,[change("2026-12-10",old,current)]);
    const rows=templateSegments(dates,states,["position_salary"],date=>({...facts,salary:date<"2026-12-15"?"s1":"s2"}));
    expect(rows[0].department.id).toBe("old");
    expect(rows[1].department.id).toBe("new");
    expect(templateSegments(dates,states,[],()=>facts)).toEqual([]);
  });
  it("rewinds future changes without adding a spurious period boundary",()=>{
    const states=templateEmploymentDays(dates,current,[change("2027-01-10",old,current)]);
    expect(states.get("2026-12-31")).toEqual(old);
    expect(templateSegments(dates,states,["organization"],()=>facts)).toEqual([]);
  });
  it("uses actual changes in standard, job title and level independently",()=>{
    const states=templateEmploymentDays(dates,current,[change("2026-12-10",old,current)]);
    expect(templateSegments(dates,states,["standard"],()=>facts)).toEqual([]);
    expect(templateSegments(dates,states,["standard"],(_date,state)=>({...facts,standard:state.department.id==="old"?"26":"24"}))).toHaveLength(2);
    expect(templateSegments(dates,states,["job_standard"],()=>facts)).toHaveLength(2);
    expect(templateSegments(dates,states,["level"],()=>facts)).toEqual([]);
    expect(templateSegments(dates,states,["level"],(_date,state)=>({...facts,level:state.jobTitle?.id??""}))).toHaveLength(2);
  });
  it("separates salary and allowance changes despite fresh ciphertext for an unchanged amount",()=>{
    const line=(id:string,kind:string,amount:string)=>({component:{id,kind},amount});
    const at=templateSalaryFacts([
      {effectiveFrom:new Date("2026-12-01"),effectiveTo:new Date("2026-12-14"),lines:[line("s","salary","cipher1"),line("a","allowance","a1")]},
      {effectiveFrom:new Date("2026-12-15"),effectiveTo:null,lines:[line("s","salary","cipher2"),line("a","allowance","a2")]}
    ],value=>({cipher1:"100",cipher2:"100",a1:"10",a2:"20"})[value]!);
    expect(at("2026-12-14").salary).toBe(at("2026-12-15").salary);
    expect(at("2026-12-14").allowance).not.toBe(at("2026-12-15").allowance);
    const states=templateEmploymentDays(dates,current,[]);
    expect(templateSegments(dates,states,["position_salary"],date=>({...facts,...at(date)}))).toEqual([]);
    expect(templateSegments(dates,states,["allowance"],date=>({...facts,...at(date)}))).toHaveLength(2);
  });
  it("reads contract type and work form by effective date, including appendix expiry",()=>{
    const row:TemplateContractPeriod={id:"c",contractTypeId:"fixed",startDate:new Date("2026-01-01"),endDate:null,terminatedAt:null,workMode:"onsite",appendices:[{effectiveFrom:new Date("2026-12-10"),effectiveTo:new Date("2026-12-20"),changes:{workMode:"remote"}}]};
    expect(templateContractFacts([row],"2026-12-09")).toEqual({contract:"fixed",workForm:"onsite"});
    expect(templateContractFacts([row],"2026-12-10").workForm).toBe("remote");
    expect(templateContractFacts([row],"2026-12-21").workForm).toBe("onsite");
    expect(templateContractFacts([row],"2025-12-31")).toEqual({contract:"",workForm:""});
  });
});

it("Trial 566 inherits company options only when cleared and keeps explicit none and legacy modes",()=>{
  const policy=["department_position","salary","contract","level"];
  expect(templateSplitModes({splitMode:"default",splitModes:[]},policy)).toEqual(["organization","allowance","contract","level"]);
  expect(templateSplitModes({splitMode:"none",splitModes:[]},policy)).toEqual([]);
  expect(templateSplitModes({splitMode:"position_salary"},policy)).toEqual(["position_salary"]);
  expect(templateSplitModes({splitMode:"default",splitModes:["standard"]},policy)).toEqual(["standard"]);
});
