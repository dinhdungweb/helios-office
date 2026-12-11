import {employeePlannedDepartureDates} from "./employee-planned-departure-dates";

it("reads only pending future departures in the requested scope, without reasons or account data",async()=>{
 const findMany=jest.fn().mockResolvedValue([
  {employeeId:"a",lastWorkingDate:new Date("2026-12-19T00:00:00Z")},
  {employeeId:"a",lastWorkingDate:new Date("2026-12-22T00:00:00Z")},
  {employeeId:"b",lastWorkingDate:new Date("2026-12-12T00:00:00Z")}
 ]);
 const result=await employeePlannedDepartureDates({employeeTermination:{findMany}} as never,["a","b"],"2026-12-12");
 expect(findMany).toHaveBeenCalledWith({where:{employeeId:{in:["a","b"]},cancelledAt:null,completedAt:null,lastWorkingDate:{gte:new Date("2026-12-12T00:00:00Z")}},select:{employeeId:true,lastWorkingDate:true},orderBy:[{lastWorkingDate:"asc"},{createdAt:"desc"},{id:"desc"}]});
 expect(result).toEqual([{employeeId:"a",date:new Date("2026-12-20T00:00:00Z")},{employeeId:"b",date:new Date("2026-12-13T00:00:00Z")}]);
});
it("rolls the final working day across month/leap/year boundaries without changing stored dates",async()=>{
 const dates=["2026-12-31","2028-02-28","2028-02-29","2027-02-28"].map(value=>new Date(value+"T00:00:00Z"));
 const findMany=jest.fn().mockResolvedValue(dates.map((lastWorkingDate,index)=>({employeeId:String(index),lastWorkingDate})));
 expect((await employeePlannedDepartureDates({employeeTermination:{findMany}} as never,["0","1","2","3"],"2026-12-12")).map(row=>row.date.toISOString().slice(0,10))).toEqual(["2027-01-01","2028-02-29","2028-03-01","2027-03-01"]);
 expect(dates.map(date=>date.toISOString().slice(0,10))).toEqual(["2026-12-31","2028-02-28","2028-02-29","2027-02-28"]);
});
it("does not read termination records for an empty candidate scope",async()=>{
 const findMany=jest.fn();
 expect(await employeePlannedDepartureDates({employeeTermination:{findMany}} as never,[],"2026-12-12")).toEqual([]);
 expect(findMany).not.toHaveBeenCalled();
});
