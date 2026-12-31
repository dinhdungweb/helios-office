import { Injectable, OnModuleInit } from "@nestjs/common";
import { PrismaService } from "../common/prisma/prisma.service";
import { EMPLOYEE_SYNC_QUEUE } from "../common/queue/queue.constants";
import type { EmployeeSyncJobData } from "../modules/employees/department-catalog.service";
import { EmployeeFieldsService } from "../modules/employee-fields/employee-fields.service";
import { WorkerRuntime } from "./worker-runtime.service";

// "Đồng bộ nhân sự" of the Phòng ban page (HR-09). Running it twice changes nothing more, so a retry is safe.
@Injectable()
export class EmployeeSyncProcessor implements OnModuleInit {
  constructor(private readonly runtime: WorkerRuntime, private readonly fields: EmployeeFieldsService, private readonly prisma: PrismaService) {}

  onModuleInit() {
    this.runtime.register<EmployeeSyncJobData>(EMPLOYEE_SYNC_QUEUE, async ({ data }) => {
      const result = await this.fields.fillEveryone();
      await this.prisma.auditLog.create({
        data: { action: "department.sync_employees", entityType: "DepartmentSync", entityId: data.requestId, actorId: data.actorId, actorAccountId: data.actorAccountId, afterValue: result }
      });
    }, 1);
  }
}
