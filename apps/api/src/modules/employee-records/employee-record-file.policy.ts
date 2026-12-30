import { Injectable, OnModuleInit } from "@nestjs/common";
import type { StoredFile } from "@prisma/client";
import { RECORD_FILE_PURPOSES, type RecordFilePurpose } from "../../common/files/employee-record-upload";
import { FilesService } from "../../common/files/files.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EmployeeRecordsService } from "./employee-records.service";

// Do not use the broad employee_document policy for pictures of identity
// documents. A file id alone must never grant access after removal/replacement.
@Injectable()
export class EmployeeRecordFilePolicies implements OnModuleInit {
  constructor(
    private readonly files: FilesService,
    private readonly records: EmployeeRecordsService,
    private readonly db: PrismaService
  ) {}

  onModuleInit() {
    for (const purpose of RECORD_FILE_PURPOSES) {
      this.files.registerPolicy({
        purpose,
        canUpload: async (user, owner) => {
          if (owner.ownerType !== "Employee" || !user.account) return false;
          const access = await this.records.access(user, owner.ownerId);
          // A personal study document stays private until the approved qualification links it.
          if (purpose === "employee_certificate" && access.isSelf) return true;
          return purpose === "employee_record_image" ? access.canManageSensitive : access.canManage;
        },
        canRead: (user, file) => this.canRead(purpose, user, file),
        // Only the audited employee/record mutation may detach a file.
        canDelete: async () => false
      });
    }
  }

  private async canRead(purpose: RecordFilePurpose, user: AuthenticatedUser, file: StoredFile) {
    const employeeId = file.ownerId;
    if (!user.account || !employeeId || file.ownerType !== "Employee" || file.purpose !== purpose || file.status !== "ready") return false;
    const access = await this.records.access(user, employeeId);
    if (purpose === "employee_record_image") {
      if (!access.canViewSensitive) return false;
      const where = { employeeId, OR: [{ frontFileId: file.id }, { backFileId: file.id }] };
      return !!(await this.db.employeeIdentityDocument.findFirst({ where, select: { id: true } })
        ?? await this.db.employeeRelative.findFirst({ where, select: { id: true } }));
    }
    if (!access.canView) return false;
    if (purpose === "employee_certificate") return !!await this.db.employeeQualification.findFirst({
      where: { employeeId, attachmentFileId: file.id }, select: { id: true }
    });
    return !!await this.db.employee.findFirst({
      where: { id: employeeId, avatarUrl: "/api/files/" + file.id }, select: { id: true }
    });
  }
}
