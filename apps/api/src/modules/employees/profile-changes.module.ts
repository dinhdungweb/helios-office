import { Module } from "@nestjs/common";
import { ApprovalsModule } from "../approvals/approvals.module";
import { EmployeeRecordsModule } from "../employee-records/employee-records.module";
import { ProfileChangeHandler } from "./profile-change.handler";

@Module({
  imports: [ApprovalsModule, EmployeeRecordsModule],
  providers: [ProfileChangeHandler]
})
export class ProfileChangesModule {}
