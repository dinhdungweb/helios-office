import { LeaveReportService } from "./leave-report.service";
describe("AT-34 recalculate through today", () => {
  it("replays legacy entitlements from the requested month without rewriting earlier months", async () => {
    const year = new Date().getUTCFullYear() - 1;
    const rows = [{amount:1,sourceKey:"accrual:"+year+"-10",effectiveDate:null as Date|null,createdAt:new Date()}];
    const tx = {
      $executeRaw: jest.fn(),
      leaveBalance: { findUnique: async () => ({ id:"annual",entitled:rows.reduce((sum,row)=>sum+row.amount,0) }) },
      leaveBalanceTransaction: {
        findMany: async () => rows,
        updateMany: async ({data}:{data:{effectiveDate:Date}}) => {rows[rows.length-1].effectiveDate=data.effectiveDate;},
      },
      auditLog:{create:jest.fn()},
    };
    const service = new LeaveReportService({
      employee:{findUnique:async()=>({startDate:new Date(year+"-10-01")})},
      leaveType:{findUnique:async()=>({id:"annual"})},
      $transaction: async (run:(db:typeof tx)=>Promise<void>)=>run(tx),
    } as never,{resolve:jest.fn(),assertEmployeeInScope:jest.fn()} as never,{
      post: async (_db:unknown,row:typeof rows[number] & {field:string})=>{
        if (row.field==="entitled") rows.push({...row,createdAt:new Date()});
        return false;
      },
    } as never,{contextFields:()=>({})} as never,{recalculate:async (_id:string,y:number)=>y!==year} as never);
    for (let i=0;i<2;i++) await service.recalculate({account:{id:"qa"}} as never,"emp",year,11);
    expect(rows.map(r=>[r.amount,r.effectiveDate?.toISOString().slice(0,10)])).toEqual([
      [1,undefined],[1,year+"-11-01"],[1,year+"-12-01"],
    ]);
  });
  it("replays in chronological order, including current year, skipping years before employment", async () => {
    const year = Number(
      new Intl.DateTimeFormat("en", {
        timeZone: "Asia/Ho_Chi_Minh",
        year: "numeric",
      }).format(new Date()),
    );
    const recalculate = jest.fn().mockResolvedValue(true),
      assertEmployeeInScope = jest.fn();
    const service = new LeaveReportService(
      {
        employee: {
          findUnique: async () => ({
            startDate: new Date(year - 2 + "-06-01Z"),
          }),
        },
        leaveType: { findUnique: async () => ({ id: "annual" }) },
      } as never,
      { resolve: jest.fn(), assertEmployeeInScope } as never,
      {} as never,
      {} as never,
      { recalculate } as never,
    );
    const actor = { account: { id: "qa" } } as never;
    await service.recalculate(actor, "emp", year - 3);
    expect(recalculate.mock.calls.map((c) => c[1])).toEqual([
      year - 2,
      year - 1,
      year,
    ]);
    expect(assertEmployeeInScope).toHaveBeenCalledTimes(1);
    await expect(
      service.recalculate(actor, "emp", year + 1),
    ).rejects.toMatchObject({ status: 400 });
    expect(recalculate).toHaveBeenCalledTimes(3);
    recalculate.mockClear();
    await service.recalculate(actor, "emp", year - 1, 11);
    expect(recalculate.mock.calls.map(c => [c[1],c[5]])).toEqual([[year - 1,11],[year,undefined]]);
  });
});
