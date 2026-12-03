import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from "@nestjs/common";
import { PrismaService } from "../common/prisma/prisma.service";
import { NotificationsService } from "../modules/notifications/notifications.service";
import { readPayrollSettings } from "../modules/payroll/payroll-settings";
import { visibleCycle } from "../modules/payroll/payslips.controller";

@Injectable()
export class PayrollPayslipNoticeScheduler implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(PayrollPayslipNoticeScheduler.name);
  private timer?: NodeJS.Timeout;
  private stopped = false;

  constructor(private readonly prisma: PrismaService, private readonly notifications: NotificationsService) {}

  onModuleInit() {
    this.timer = setTimeout(() => void this.run(), 0);
  }

  onApplicationShutdown() {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  private async run() {
    try {
      const visible = visibleCycle(await readPayrollSettings(this.prisma));
      const notices = await this.prisma.payrollPayslipNotice.findMany({
        where: { dispatchedAt: null, cycle: { ...visible, status: "published" } },
        orderBy: { createdAt: "asc" }, take: 20,
        select: { cycleId: true, cycle: { select: { periodStart: true, items: { select: { employeeId: true } } } } }
      });
      for (const { cycleId, cycle } of notices) {
        try {
          await this.notifications.notify({
            event: "payslip.published", title: "Phiếu lương mới",
            body: "Phiếu lương của bạn đã được công bố.",
            link: `/user/payroll?year=${cycle.periodStart.getUTCFullYear()}&cycle=${encodeURIComponent(cycleId)}`,
            recipients: { employeeIds: cycle.items.map(({ employeeId }) => employeeId) }
          }, { jobId: `payroll-payslip-${cycleId}` });
          await this.prisma.payrollPayslipNotice.updateMany({ where: { cycleId, dispatchedAt: null }, data: { dispatchedAt: new Date() } });
        } catch {
          this.logger.warn(`Chưa gửi được thông báo phiếu lương của kỳ ${cycleId}.`);
        }
      }
    } catch {
      this.logger.warn("Chưa đọc được hàng đợi thông báo phiếu lương.");
    } finally {
      if (!this.stopped) this.timer = setTimeout(() => void this.run(), 10_000);
    }
  }
}
