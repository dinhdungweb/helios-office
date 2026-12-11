import {employeeProbationExpiries} from "./employee-probation-expiry";
it("uses the latest declaration, including backdated/future/closed probation, without reading ordinary contracts or money",async()=>{
 const rows=[{employeeId:"a",endDate:new Date("2026-11-30")},{employeeId:"a",endDate:new Date("2027-03-01")},{employeeId:"b",endDate:new Date("2027-02-09")}],prisma={contract:{findMany:jest.fn().mockResolvedValue(rows)}};
 expect(await employeeProbationExpiries(prisma as never,["a","b"])).toEqual([rows[0],rows[2]]);
 expect(prisma.contract.findMany).toHaveBeenCalledWith({where:{employeeId:{in:["a","b"]},contractType:{isProbation:true}},select:{employeeId:true,endDate:true},orderBy:[{createdAt:"desc"},{id:"desc"}]});
});
it("keeps an explicitly empty latest end instead of falling back to an older date, and avoids querying an empty scope",async()=>{
 const prisma={contract:{findMany:jest.fn().mockResolvedValue([{employeeId:"a",endDate:null},{employeeId:"a",endDate:new Date("2026-12-11")}])}};
 expect(await employeeProbationExpiries(prisma as never,["a"])).toEqual([{employeeId:"a",endDate:null}]);
 prisma.contract.findMany.mockClear();expect(await employeeProbationExpiries(prisma as never,[])).toEqual([]);expect(prisma.contract.findMany).not.toHaveBeenCalled();
});
