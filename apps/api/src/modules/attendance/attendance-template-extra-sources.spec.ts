import {loadTemplateExtraSources} from "./attendance-template-extra-sources";
describe("template extra source rows",()=>{
 it("reads scoped approved requests and logs without publishing private payload fields",async()=>{
  const request={findMany:jest.fn().mockResolvedValue([
   {requesterId:"e",type:"absence",code:"VM",payload:{kind:"company",reason:"PRIVATE",ranges:[{date:"2026-12-01",minutes:30,fromTime:"08:30",toTime:"09:00"}]}},
   {requesterId:"e",type:"business_trip",code:"CT",payload:{days:[{date:"2026-12-02",fromTime:null,toTime:null}],ranges:[{fromDate:"2026-12-02",toDate:"2026-12-02"}],destination:"PRIVATE",estimatedCost:500000}},
   {requesterId:"e",type:"checkin_out",code:"GC",payload:{date:"2026-12-02",checkIn:"08:30",checkOut:"18:00",reason:"PRIVATE"}}
  ])};
  const attendanceRawLog={findMany:jest.fn().mockResolvedValue([{employeeId:"e",punchTime:new Date("2026-12-01T01:00:00Z"),deviceId:"M1",source:"machine",direction:null}])};
  const data=await loadTemplateExtraSources({request,attendanceRawLog} as never,["e"],"2026-12-01","2026-12-31","2026-12-05","Asia/Ho_Chi_Minh",new Set(["MEETINGS","MISSIONS","CHECKINOUTS"]));
  const day=data.get("e");
  expect(day?.get("2026-12-01")?.MEETINGS).toEqual([{DATE:"2026-12-01",ROW_COUNT:1,START:"08:30",END:"09:00",APPROVED_MINUTE:30,APPROVED_HOUR:0.5,HAS_SALARY:1}]);
  expect(day?.get("2026-12-01")?.CHECKINOUTS?.[0]).toMatchObject({TIME:"08:00:00",TYPE:"machine",MACHINE_CODE:"M1"});
  expect(day?.get("2026-12-02")?.MISSIONS?.[0]).toMatchObject({MISSION_ID:"CT",DATE_START:"2026-12-02"});
  expect(day?.get("2026-12-02")?.CHECKINOUTS).toHaveLength(2);
  expect(JSON.stringify([...day!.entries()])).not.toContain("PRIVATE");
  expect(request.findMany).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({requesterId:{in:["e"]},status:"approved"})}));
  expect(attendanceRawLog.findMany).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({employeeId:{in:["e"]}})}));
 });
});
