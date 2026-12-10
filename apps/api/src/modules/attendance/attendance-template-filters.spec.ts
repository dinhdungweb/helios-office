import {templateFilterWhere,validTemplateFilter,templateFilterDateRange,TEMPLATE_FILTER_FIELDS,type TemplateFilterCondition} from "./attendance-template-filters";
import {templateGroupWhere} from "./attendance-template-rules";

describe("expanded attendance template filters",()=>{
  it("exposes 18 backed personnel conditions and rejects unimplemented or mismatched fields",()=>{
    expect(Object.keys(TEMPLATE_FILTER_FIELDS)).toHaveLength(18);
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
