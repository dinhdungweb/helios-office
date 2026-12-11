import {employeeSalaryEffectiveDates} from "./employee-salary-effective-dates";
it("reads only effective salary dates for candidate employees, selecting the latest current period without money",async()=>{
 const day=new Date("2026-12-12"),rows=[{employeeId:"a",effectiveFrom:new Date("2026-12-01")},{employeeId:"a",effectiveFrom:new Date("2026-11-01")},{employeeId:"b",effectiveFrom:new Date("2026-10-01")}];
 const prisma={salaryProfile:{findMany:jest.fn().mockResolvedValue(rows)}};
 expect(await employeeSalaryEffectiveDates(prisma as never,["a","b"],"2026-12-12")).toEqual([rows[0],rows[2]]);
 expect(prisma.salaryProfile.findMany).toHaveBeenCalledWith({where:{employeeId:{in:["a","b"]},effectiveFrom:{lte:day},OR:[{effectiveTo:null},{effectiveTo:{gte:day}}]},select:{employeeId:true,effectiveFrom:true},orderBy:[{effectiveFrom:"desc"},{createdAt:"desc"},{id:"desc"}]});
});
it("does not read salaries at all for an empty candidate scope",async()=>{
 const prisma={salaryProfile:{findMany:jest.fn()}};expect(await employeeSalaryEffectiveDates(prisma as never,[],"2026-12-12")).toEqual([]);expect(prisma.salaryProfile.findMany).not.toHaveBeenCalled();
});
