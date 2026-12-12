import {MinimumWageRegionsService,minimumWageRegionInput} from "./minimum-wage-regions.service";
const admin={account:{id:"admin",adminRole:"system_admin"}} as never;
it("preserves money precision and rejects negative, exponential and excessive fractional amounts",()=>{
 expect(minimumWageRegionInput(" QA ","9007199254740993.25").amount.toString()).toBe("9007199254740993.25");
 expect(minimumWageRegionInput("Zero","0").amount.toString()).toBe("0");
 for(const amount of ["-1","1e6","Infinity","NaN","1.001","1,000","1000000000000000000"])expect(()=>minimumWageRegionInput("QA",amount)).toThrow();
 expect(()=>minimumWageRegionInput(" ","1")).toThrow();
});
it("requires company HR management before writing shared region amounts",async()=>{
 const prisma={$transaction:jest.fn()},service=new MinimumWageRegionsService(prisma as never,{grantsFor:jest.fn().mockResolvedValue([{scope:"department"}])} as never,{} as never);
 await expect(service.create({account:{id:"manager"}} as never,[{name:"QA",amount:"1"}])).rejects.toThrow("toàn công ty");expect(prisma.$transaction).not.toHaveBeenCalled();
});
it("rejects duplicate rows in a batch before starting a transaction",async()=>{
 const prisma={$transaction:jest.fn()},service=new MinimumWageRegionsService(prisma as never,{} as never,{} as never);
 await expect(service.create(admin,[{name:" QA ",amount:"1"},{name:"QA",amount:"2"}])).rejects.toThrow("trùng");expect(prisma.$transaction).not.toHaveBeenCalled();
});
it("refuses stale catalog updates without changing an amount or auditing success",async()=>{
 const tx={$queryRaw:jest.fn(),employeeMinimumWageRegion:{findUnique:jest.fn().mockResolvedValue({id:"r",version:2}),update:jest.fn()},auditLog:{create:jest.fn()}},service=new MinimumWageRegionsService({$transaction:jest.fn(fn=>fn(tx))} as never,{} as never,{} as never);
 await expect(service.update(admin,"r",{version:1,amount:"10"})).rejects.toThrow("đã thay đổi");expect(tx.employeeMinimumWageRegion.update).not.toHaveBeenCalled();expect(tx.auditLog.create).not.toHaveBeenCalled();
});
