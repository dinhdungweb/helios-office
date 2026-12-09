import {attendanceTemplateBounds,attendanceTemplateSubjects} from "./attendance-template-rules";
describe("attendance template cycles",()=>{
  const effectiveFrom=new Date("2026-01-01"),effectiveTo=null;
  it("uses end of month safely in February",()=>{
    expect(attendanceTemplateBounds("2026-02",{fromDay:1,toDay:31,endNextMonth:false,effectiveFrom,effectiveTo})).toEqual({from:"2026-02-01",to:"2026-02-28"});
  });
  it("resolves cross-year cycles and clips the effective interval",()=>{
    expect(attendanceTemplateBounds("2026-12",{fromDay:26,toDay:25,endNextMonth:true,effectiveFrom:new Date("2026-12-28"),effectiveTo:new Date("2027-01-20")})).toEqual({from:"2026-12-28",to:"2027-01-20"});
  });
  it("refuses a month outside the effective interval",()=>{
    expect(()=>attendanceTemplateBounds("2025-12",{fromDay:1,toDay:31,endNextMonth:false,effectiveFrom,effectiveTo})).toThrow("không áp dụng");
  });
});
describe("attendance template subjects",()=>{
  const base={subjectMode:"list",matchMode:"and",employeeIds:["a"],departmentIds:["d"],positionIds:["p"],jobTitleIds:[]};
  it("uses fixed membership, not changed departments",()=>expect(attendanceTemplateSubjects(base)).toEqual({id:{in:["a"]}}));
  it("combines actual criteria using AND or OR",()=>{
    expect(attendanceTemplateSubjects({...base,subjectMode:"criteria"})).toEqual({AND:[{departmentId:{in:["d"]}},{positionId:{in:["p"]}}]});
    expect(attendanceTemplateSubjects({...base,subjectMode:"criteria",matchMode:"or"})).toEqual({OR:[{departmentId:{in:["d"]}},{positionId:{in:["p"]}}]});
  });
});
