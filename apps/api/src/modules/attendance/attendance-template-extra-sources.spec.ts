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
  expect(day?.get("2026-12-01")?.MEETINGS).toEqual([{DATE:"2026-12-01",ROW_COUNT:1,START:"08:30",END:"09:00",TIME_START:"2026-12-01 08:30:00",TIME_END:"2026-12-01 09:00:00",APPROVED_MINUTE:30,APPROVED_HOUR:0.5,OFF_HOUR:null,HAS_SALARY:1}]);
  expect(day?.get("2026-12-01")?.CHECKINOUTS?.[0]).toMatchObject({TIME:"08:00:00",TYPE:"machine",MACHINE_CODE:"M1"});
  expect(day?.get("2026-12-02")?.MISSIONS?.[0]).toMatchObject({MISSION_ID:"trip",DATE_START:"2026-12-02",HOUR:null,REAL_HOUR:null});
  expect(day?.get("2026-12-02")?.CHECKINOUTS).toHaveLength(2);
  expect(JSON.stringify([...day!.entries()])).not.toContain("PRIVATE");
  expect(request.findMany).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({requesterId:{in:["e"]},status:"approved"})}));
  expect(attendanceRawLog.findMany).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({employeeId:{in:["e"]}})}));
 });
});
