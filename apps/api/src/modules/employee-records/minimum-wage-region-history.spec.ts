import {minimumWageRegionChangedFields,minimumWageRegionHistoryWhere} from "./minimum-wage-region-history";
import {MinimumWageRegionsService} from "./minimum-wage-regions.service";

it("filters inclusive company-calendar days across UTC midnight and limits actions to this catalog entity",()=>{
 expect(minimumWageRegionHistoryWhere("region",{from:"2026-12-12",to:"2026-12-12",action:"update"})).toEqual({entityType:"EmployeeMinimumWageRegion",entityId:"region",action:{in:["minimum_wage_region.update"]},createdAt:{gte:new Date("2026-12-11T17:00:00Z"),lt:new Date("2026-12-12T17:00:00Z")}});
 expect(()=>minimumWageRegionHistoryWhere("region",{from:"2026-02-31"})).toThrow("không hợp lệ");
 expect(()=>minimumWageRegionHistoryWhere("region",{from:"2026-12-13",to:"2026-12-12"})).toThrow("trước hoặc bằng");
});
it("projects only public changed-field labels and ignores audit payload metadata",()=>{
 expect(minimumWageRegionChangedFields({name:"Old",amount:"1",active:true,ipAddress:"private"},{name:"New",amount:"2",active:false,ipAddress:"another"})).toEqual(["Tiêu đề","Số tiền","Trạng thái"]);
 expect(minimumWageRegionChangedFields(null,{name:"New"})).toEqual([]);
});
it("checks HR access before revealing history and projects paginated safe entries",async()=>{
 const findUnique=jest.fn().mockResolvedValue({id:"r"}),findMany=jest.fn().mockResolvedValue(Array.from({length:51},(_,index)=>({id:String(index),action:"minimum_wage_region.update",createdAt:new Date("2026-12-12T00:00:00Z"),beforeValue:{amount:"1"},afterValue:{amount:"2"},actorAccount:{displayName:"QA Admin"},employee:null,ipAddress:"must-not-leak"})));
 const service=new MinimumWageRegionsService({employeeMinimumWageRegion:{findUnique},auditLog:{findMany}} as never,{grantsFor:jest.fn().mockResolvedValue([])} as never,{} as never);
 await expect(service.history({account:{id:"outsider"}} as never,"r",{})).rejects.toThrow("toàn công ty");expect(findUnique).not.toHaveBeenCalled();
 const page=await service.history({account:{id:"admin",adminRole:"system_admin"}} as never,"r",{page:1});
 expect(page.entries).toHaveLength(50);expect(page.nextPage).toBe(2);expect(page.entries[0]).toEqual({id:"0",action:"update",createdAt:new Date("2026-12-12T00:00:00Z"),actor:"QA Admin",changedFields:["Số tiền"]});
 expect(findMany.mock.calls[0][0].select.ipAddress).toBeUndefined();
});
