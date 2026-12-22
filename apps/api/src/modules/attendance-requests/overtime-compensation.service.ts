import {rulesFor,type Plan} from "../leave/compensation-rules";
import { BadRequestException, Injectable } from "@nestjs/common";
import type { Prisma, Request } from "@prisma/client";
import type { HandlerContext } from "../approvals/engine/request-types";
import { LeaveBalancesService } from "../leave/leave-balances.service";
import { hasRequiredOvertimePunches, lockOvertimeCredit } from "./request-overtime-credit";

export const overtimePolicyKey = "requests.overtime_compensation";
export type OvertimeCompensationPolicy = { plan?:Plan; leaveTypeId: string; minutesPerDay: number };
export type CompensatoryCredit = { ratio?:number; expiry?:string; leaveTypeId: string; leaveTypeName: string; minutesPerDay: number; credits: Array<{ year: number; units: number }> };

export async function readOvertimePolicy(db: Pick<Prisma.TransactionClient, "adminSetting">) {
  const value = (await db.adminSetting.findUnique({ where: { key: overtimePolicyKey }, select: { payload: true } }))?.payload as (Partial<OvertimeCompensationPolicy>&{enabled?:boolean}) | null;
  return value?.enabled!==false && typeof value?.leaveTypeId === "string" && Number.isInteger(value.minutesPerDay) && (value.minutesPerDay ?? 0) > 0
    ? { leaveTypeId: value.leaveTypeId, minutesPerDay: value.minutesPerDay!, ...(value.plan?{plan:value.plan}:{}) }
    : null;
}

@Injectable()
export class OvertimeCompensationService {
  constructor(private readonly balances: LeaveBalancesService) {}

  async prepare(tx: Prisma.TransactionClient, ranges: Array<{ date: string; minutes: number }>,employeeId?:string): Promise<CompensatoryCredit> {
    const policy = await readOvertimePolicy(tx);
    if (!policy) throw new BadRequestException("Công ty chưa cấu hình quy đổi nghỉ bù.");
    const type = await tx.leaveType.findUnique({ where: { id: policy.leaveTypeId } });
    if (!type?.deductsBalance || type.status !== "active") throw new BadRequestException("Loại nghỉ bù chưa hoạt động hoặc chưa theo dõi quỹ phép.");
    const rule=employeeId?(await rulesFor(tx,[employeeId],policy.plan)).get(employeeId):undefined;
    if(policy.plan&&!rule)throw new BadRequestException("Nhân sự không thuộc nhóm áp dụng nghỉ bù.");
    const totals = new Map<number, number>();
    for (const { date, minutes } of ranges) {
      const year = Number(date.slice(0, 4));
      totals.set(year, (totals.get(year) ?? 0) + minutes);
    }
    const credits = [...totals].map(([year, minutes]) => ({ year, units: Math.floor(minutes * (rule?.ratio??1) * 100 / policy.minutesPerDay) / 100 }));
    if (credits.every(({ units }) => units === 0)) throw new BadRequestException("Thời lượng chưa đủ để cộng 0,01 ngày nghỉ bù.");
    return {leaveTypeId:policy.leaveTypeId,minutesPerDay:policy.minutesPerDay,...(rule?{ratio:rule.ratio,expiry:rule.expiry}:{}),leaveTypeName:type.name,credits};
  }

  async grant(request: Request, context: HandlerContext, credit: CompensatoryCredit) {
    const leaveType = await context.tx.leaveType.findUnique({ where: { id: credit.leaveTypeId } });
    if (!leaveType?.deductsBalance || leaveType.status !== "active") throw new BadRequestException("Loại nghỉ bù đã thay đổi. Hãy kiểm tra cấu hình trước khi duyệt.");
    for (const { year, units } of credit.credits) {
      await this.balances.post(context.tx, {
        employeeId: request.requesterId, leaveTypeId: credit.leaveTypeId, year, amount: units,
        field: "adjusted", kind: "adjust", requestId: request.id, sourceKey: `overtime-credit:${request.id}`,
        reason: `Cộng nghỉ bù từ đơn ${request.code}`, actorId: context.actorId
      });
    }
  }

  async refund(request: Request, context: HandlerContext) {
    if (hasRequiredOvertimePunches(request.payload)) await lockOvertimeCredit(context.tx,request.id);
    const credits = await this.balances.heldBy(context.tx, request.id, "adjusted");
    for (const credit of credits) {
      if (credit.amount <= 0) continue;
      const available = await this.balances.available(context.tx, credit.employeeId, credit.leaveTypeId, credit.year);
      if (available < credit.amount) throw new BadRequestException("Quỹ nghỉ bù còn lại không đủ để hoàn tác đơn làm thêm.");
      await this.balances.post(context.tx, {
        ...credit, amount: -credit.amount, field: "adjusted", kind: "adjust", requestId: request.id, sourceKey: `overtime-refund:${request.id}`,
        reason: `Thu hồi nghỉ bù từ đơn ${request.code}`, actorId: context.actorId
      });
    }
  }
}
