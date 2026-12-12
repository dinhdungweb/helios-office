import {templateFilterWhere,validTemplateFilter,templateFilterDateRange,templateFilterNumberMatches,TEMPLATE_FILTER_FIELDS,type TemplateFilterCondition} from "./attendance-template-filters";
import {templateGroupWhere} from "./attendance-template-rules";

describe("expanded attendance template filters",()=>{
  it("exposes backed personnel conditions and rejects unimplemented or mismatched fields",()=>{
    expect(TEMPLATE_FILTER_FIELDS.contractName).toBe("catalog");
    expect(validTemplateFilter({field:"contractName",operator:"in",ids:["contract-type-id"]})).toBe(true);
    expect(templateFilterWhere({field:"contractName",operator:"in",ids:["contract-type-id"]})).toEqual({id:{in:[]}});
    expect(validTemplateFilter({field:"taxCode",operator:"contains",ids:["123"]})).toBe(false);
    expect(validTemplateFilter({field:"status",operator:"contains",ids:["active"]})).toBe(false);
    expect(validTemplateFilter({field:"status",operator:"in",ids:["fake"]})).toBe(false);
    expect(validTemplateFilter({field:"status",operator:"in",ids:["resigned"]})).toBe(true);
    expect(templateGroupWhere({conditions:[]})).toEqual({id:{in:[]}});
    expect(validTemplateFilter({field:"fullName",operator:"in",ids:["a"]})).toBe(false);
    expect(templateGroupWhere([{conditions:[{field:"endDate",operator:"between",ids:["2026-12-01"]}]}])).toEqual({id:{in:[]}});
  });
  it("matches literal text including wildcards and nullable attendance codes",()=>{
    expect(templateFilterWhere({field:"fullName",operator:"contains",ids:["%_\\"]})).toEqual({fullName:{contains:"\\%\\_\\\\",mode:"insensitive"}});
    expect(templateFilterWhere({field:"attendanceCode",operator:"notContains",ids:["ABC"]})).toEqual({OR:[{attendanceCode:null},{NOT:{attendanceCode:{contains:"ABC",mode:"insensitive"}}}]});
  });
  it("filters real HR catalog relationships and retains nullable values in negative filters",()=>{
    expect(templateFilterWhere({field:"businessUnit",operator:"in",ids:["Sales"]})).toEqual({department:{businessUnit:{in:["Sales"]}}});
    expect(templateFilterWhere({field:"manager",operator:"notIn",ids:["m"]})).toEqual({OR:[{managerId:null},{NOT:{managerId:{in:["m"]}}}]});
    expect(templateFilterWhere({field:"jobLevel",operator:"notIn",ids:["l"]})).toEqual({OR:[{OR:[{jobTitleId:null},{jobTitle:{levelId:null}}]},{NOT:{jobTitle:{levelId:{in:["l"]}}}}]});
  });
  it("validates date inputs and uses inclusive days without losing same-day ranges",()=>{
    expect(validTemplateFilter({field:"startDate",operator:"eq",ids:["2026-02-30"]})).toBe(false);
    expect(validTemplateFilter({field:"startDate",operator:"between",ids:["2026-12-31","2026-12-01"]})).toBe(false);
    expect(validTemplateFilter({field:"startDate",operator:"between",ids:["2026-12-01","2026-12-01"]})).toBe(true);
    expect(templateFilterWhere({field:"startDate",operator:"between",ids:["2026-12-01","2026-12-01"]})).toEqual({startDate:{gte:new Date("2026-12-01"),lt:new Date("2026-12-02")}});
    expect(templateFilterWhere({field:"createdAt",operator:"eq",ids:["2026-12-01"]})).toEqual({createdAt:{gte:new Date("2026-11-30T17:00:00Z"),lt:new Date("2026-12-01T17:00:00Z")}});
  });
  it("supports relative calendar periods across months, weeks and years",()=>{
    const c=(operator:TemplateFilterCondition["operator"]):TemplateFilterCondition=>({field:"startDate",operator,ids:[]});
    expect(validTemplateFilter(c("next_year"))).toBe(true);
    expect(templateFilterDateRange(c("previous_week"),"2026-12-10")).toEqual({from:"2026-11-30",to:"2026-12-06"});
    expect(templateFilterDateRange(c("next_month"),"2026-12-10")).toEqual({from:"2027-01-01",to:"2027-01-31"});
    expect(templateFilterDateRange(c("previous_year"),"2026-12-10")).toEqual({from:"2025-01-01",to:"2025-12-31"});
  });
  it("mixes safe scoped catalog, literal text and relative dates in OR groups",()=>{
    jest.useFakeTimers().setSystemTime(new Date("2026-12-10T01:00:00+07:00"));
    try{expect(templateGroupWhere([{conditions:[{field:"status",operator:"in",ids:["active"]},{field:"startDate",operator:"current_month",ids:[]}]},{conditions:[{field:"code",operator:"eq",ids:["HL002"]}]}])).toEqual({OR:[{AND:[{status:{in:["active"]}},{startDate:{gte:new Date("2026-12-01"),lt:new Date("2027-01-01")}}]},{AND:[{code:{equals:"HL002",mode:"insensitive"}}]}]});}finally{jest.useRealTimers();}
  });
});

describe("AT-26 Trial empty predicates",()=>{
 it("matches missing dates and catalogs without generating illegal null filters for required fields",()=>{
  expect(templateFilterWhere({field:"officialStartDate",operator:"empty",ids:[]})).toEqual({officialStartDate:null});
  expect(templateFilterWhere({field:"department",operator:"empty",ids:[]})).toEqual({id:{in:[]}});
  expect(templateFilterWhere({field:"department",operator:"notEmpty",ids:[]})).toEqual({NOT:{id:{in:[]}}});
  expect(templateFilterWhere({field:"position",operator:"empty",ids:[]})).toEqual({OR:[{positionId:null},{positionId:""}]});
  expect(validTemplateFilter({field:"fullName",operator:"empty",ids:[]})).toBe(true);
  expect(validTemplateFilter({field:"fullName",operator:"empty",ids:["x"]})).toBe(false);
 });
});


describe("AT-26 numeric personnel predicates",()=>{
 it("does not throw when a valid empty or relative-date predicate reaches the number matcher",()=>{
  expect(templateFilterNumberMatches("8",{field:"tenureYears",operator:"empty",ids:[]})).toBe(false);
  expect(templateFilterNumberMatches("8",{field:"tenureYears",operator:"notEmpty",ids:[]})).toBe(false);
  expect(templateFilterNumberMatches("8",{field:"startDate",operator:"current_month",ids:[]})).toBe(false);
  expect(templateFilterNumberMatches("9007199254740993.25",{field:"tenureYears",operator:"eq",ids:["9007199254740993.24"]})).toBe(false);
  expect(templateFilterNumberMatches(".1",{field:"tenureYears",operator:"eq",ids:["0.10"]})).toBe(true);
 });
 it("compares numeric ranges and rejects incomplete, nonfinite and reversed values",()=>{
  const condition=(operator:TemplateFilterCondition["operator"],ids:string[])=>({field:"tenureYears",operator,ids}) as TemplateFilterCondition;
  expect(validTemplateFilter(condition("between",["2","10"]))).toBe(true);
  expect(validTemplateFilter(condition("between",["10","2"]))).toBe(false);
  for(const ids of [[""],["Infinity"],["NaN"],["1e999"],["0x10"],["1,5"]])expect(validTemplateFilter(condition("eq",ids))).toBe(false);
  expect(validTemplateFilter(condition("gte",["0"]))).toBe(true);
  expect(validTemplateFilter(condition("empty",[]))).toBe(true);
  expect(validTemplateFilter(condition("contains",["1"]))).toBe(false);
  expect(templateFilterWhere(condition("gte",["2"]))).toEqual({id:{in:[]}});
 });
});

it("uses the original employment date for Trial's work-start alias, including empty predicates and relative comparisons",()=>{
 const condition:TemplateFilterCondition={field:"workStartDate",operator:"eq",ids:["2026-01-01"]};
 expect(validTemplateFilter(condition)).toBe(true);
 expect(templateFilterWhere(condition)).toEqual({startDate:{gte:new Date("2026-01-01"),lt:new Date("2026-01-02")}});
 expect(templateFilterWhere({...condition,operator:"empty",ids:[]})).toEqual({id:{in:[]}});
 expect(validTemplateFilter({field:"currentDate",operator:"eq",ids:["workStartDate","+","11"]})).toBe(true);
});
