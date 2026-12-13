import {validateEmployeeMinimumWageRegion,lockEmployeeMinimumWageRegion} from "./employee-minimum-wage-region";
it("does not query for an optional missing region or an explicit clear",async()=>{
 const prisma={employeeMinimumWageRegion:{findUnique:jest.fn()}};
 await validateEmployeeMinimumWageRegion(prisma as never,undefined);await validateEmployeeMinimumWageRegion(prisma as never,null);expect(prisma.employeeMinimumWageRegion.findUnique).not.toHaveBeenCalled();
});
it("allows a retained inactive region while rejecting new inactive and missing identities",async()=>{
 const prisma={employeeMinimumWageRegion:{findUnique:jest.fn().mockResolvedValue({id:"r",active:false})}};
 await expect(validateEmployeeMinimumWageRegion(prisma as never,"r","r")).resolves.toBeUndefined();
 await expect(validateEmployeeMinimumWageRegion(prisma as never,"r","other")).rejects.toThrow("không còn hoạt động");
 prisma.employeeMinimumWageRegion.findUnique.mockResolvedValue(null);await expect(validateEmployeeMinimumWageRegion(prisma as never,"r")).rejects.toThrow("không tồn tại");
});
it("checks the catalog under a shared row lock so an in-flight archive cannot race a selection",async()=>{
 const tx={$queryRaw:jest.fn(),employeeMinimumWageRegion:{findUnique:jest.fn().mockResolvedValue({id:"r",active:true})}};
 await lockEmployeeMinimumWageRegion(tx as never,"r");expect(tx.$queryRaw).toHaveBeenCalledTimes(1);expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(tx.employeeMinimumWageRegion.findUnique.mock.invocationCallOrder[0]);
});
it("rejects reassigning an inactive region when another editor has already moved the employee away",async()=>{
 const tx={$queryRaw:jest.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{minimumWageRegionId:"new-region"}]).mockResolvedValue([]),employeeMinimumWageRegion:{findUnique:jest.fn().mockResolvedValue({id:"old-region",active:false})}};
 await expect(lockEmployeeMinimumWageRegion(tx as never,"old-region","old-region","employee")).rejects.toThrow("không còn hoạt động");
 expect(tx.$queryRaw).toHaveBeenCalledTimes(3);
 expect(tx.$queryRaw.mock.calls[0][0].join("?")).toContain('FROM "Employee" WHERE "id"=? FOR UPDATE');
});
it("allows retaining an inactive region only when the locked employee row still references it",async()=>{
 const tx={$queryRaw:jest.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{minimumWageRegionId:"r"}]).mockResolvedValue([]),employeeMinimumWageRegion:{findUnique:jest.fn().mockResolvedValue({id:"r",active:false})}};
 await expect(lockEmployeeMinimumWageRegion(tx as never,"r","stale-previous","employee")).resolves.toBeUndefined();
 expect(tx.$queryRaw).toHaveBeenCalledTimes(3);
});
