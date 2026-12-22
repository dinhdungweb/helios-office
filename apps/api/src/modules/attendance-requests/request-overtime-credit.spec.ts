import { hasRequiredOvertimePunches, overtimeCreditWindows, overtimeLeaveMinutes, syncRequestOvertimeCredits } from "./request-overtime-credit";

const request={id:"request",requesterId:"qa",type:"overtime",status:"approved",code:"QA-OT",payload:{ranges:[{date:"2026-12-11",fromTime:"18:00",toTime:"20:00",compensationMode:"leave",attendanceCloseRequested:true}],compensatory:{leaveTypeId:"bank",minutesPerDay:480}}};

describe("AT-27 compensatory credit provenance",()=>{
  it("keeps mixed paid rows out of leave credit and retains extension breaks",()=>{
    const mixed={...request,payload:{...request.payload,ranges:[...request.payload.ranges,{date:"2026-12-11",fromTime:"20:00",toTime:"22:00",compensationMode:"work",attendanceCloseRequested:false}]}};
    expect(overtimeCreditWindows(mixed as never,"Asia/Ho_Chi_Minh")).toHaveLength(1);
    expect(hasRequiredOvertimePunches(mixed.payload)).toBe(true);
    const extension={...request,type:"shift_extension",payload:{...request.payload,attendanceCloseRequested:true,windows:[{date:"2026-12-11",start:1080,end:1200},{date:"2026-12-11",start:1260,end:1380}]}};
    expect(overtimeCreditWindows(extension as never,"Asia/Ho_Chi_Minh").map(row=>(row.checkOut.getTime()-row.checkIn.getTime())/60000)).toEqual([120,120]);
  });
  it.each([undefined,[],[{requestId:"another",minutes:60}]])("does not reconstruct missing historical sources: %p",async sources=>{
    const create=jest.fn(),tx={$executeRaw:jest.fn(),request:{findUnique:jest.fn().mockResolvedValue(request)},attendanceDay:{findMany:jest.fn().mockResolvedValue([{workDate:new Date("2026-12-11"),policySnapshot:{requestCompensatoryCredits:sources}}])},leaveBalanceTransaction:{findMany:jest.fn(),create}};
    await syncRequestOvertimeCredits(tx as never,request.id);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.leaveBalanceTransaction.findMany).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });
  it("rechecks approved status after serialization, so cancellation cannot resurrect credit",async()=>{
    const tx={requestOvertimeCreditSource:{findUnique:jest.fn(),upsert:jest.fn()},$executeRaw:jest.fn(),request:{findUnique:jest.fn().mockResolvedValue({...request,status:"cancelled"})},attendanceDay:{findMany:jest.fn()}};
    await syncRequestOvertimeCredits(tx as never,request.id);
    expect(tx.attendanceDay.findMany).not.toHaveBeenCalled();
  });
  it("reconciles from saved minutes with the captured conversion, posts one delta and audits it",async()=>{
    const entries=[{amount:0.25,balance:{year:2026}}];
    const tx={requestOvertimeCreditSource:{findUnique:jest.fn(),upsert:jest.fn()},$executeRaw:jest.fn(),request:{findUnique:jest.fn().mockResolvedValue(request)},attendanceDay:{findMany:jest.fn().mockResolvedValue([{workDate:new Date("2026-12-11"),policySnapshot:{requestCompensatoryCredits:[{requestId:"request",minutes:60}]}}])},leaveBalanceTransaction:{findMany:jest.fn(async()=>entries),create:jest.fn(async({data}:{data:{amount:number}})=>{entries.push({amount:data.amount,balance:{year:2026}});})},leaveBalance:{upsert:jest.fn().mockResolvedValue({id:"balance"}),update:jest.fn()},auditLog:{create:jest.fn()}};
    await syncRequestOvertimeCredits(tx as never,request.id);
    expect(tx.leaveBalanceTransaction.create).toHaveBeenCalledWith({data:expect.objectContaining({amount:-0.13,requestId:"request",sourceKey:"overtime-credit:request:sync:2026:2"})});
    expect(tx.auditLog.create).toHaveBeenCalledWith({data:expect.objectContaining({beforeValue:{year:2026,units:0.25},afterValue:{year:2026,units:0.12,minutes:60,minutesPerDay:480}})});
    await syncRequestOvertimeCredits(tx as never,request.id);
    expect(tx.leaveBalanceTransaction.create).toHaveBeenCalledTimes(1);
  });
  it("sums all saved work dates before rounding the annual credit",async()=>{
    const second={...request.payload.ranges[0],date:"2026-12-12"};
    const current={...request,payload:{...request.payload,ranges:[...request.payload.ranges,second]}};
    const tx={requestOvertimeCreditSource:{findUnique:jest.fn(),upsert:jest.fn()},$executeRaw:jest.fn(),request:{findUnique:jest.fn().mockResolvedValue(current)},attendanceDay:{findMany:jest.fn().mockResolvedValue(["2026-12-11","2026-12-12"].map(date=>({workDate:new Date(date),policySnapshot:{requestCompensatoryCredits:[{requestId:"request",minutes:3}]}})))},leaveBalanceTransaction:{findMany:jest.fn().mockResolvedValue([]),create:jest.fn()},leaveBalance:{upsert:jest.fn().mockResolvedValue({id:"balance"}),update:jest.fn()},auditLog:{create:jest.fn()}};
    await syncRequestOvertimeCredits(tx as never,request.id);
    expect(tx.leaveBalanceTransaction.create).toHaveBeenCalledWith({data:expect.objectContaining({amount:0.01})});
  });
});

it("LV-39 keeps rounding of punch-required overnight leave separate from other sources", () => {
  const day = request.payload.ranges[0];
  const night = {...day, fromTime: "23:00", toTime: "01:30"};
  const credit = (ranges: typeof night[], type = "overtime") =>
    overtimeLeaveMinutes({ type, payload: { ranges } } as never, night.date, 75);
  expect(credit([night])).toBe(78);
  expect(credit([night, {...day, compensationMode: "work"}])).toBe(78);
  expect(credit([day])).toBe(75);
  expect(credit([day, night])).toBe(75);
  expect(credit([{...night, attendanceCloseRequested: false}])).toBe(75);
  expect(credit([night], "shift_extension")).toBe(75);
});
