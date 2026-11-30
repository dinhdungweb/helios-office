import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { EmployeeRecordsController } from "./employee-records.controller";
import { EmployeeRecordsService } from "./employee-records.service";

// Phase 4 task 3: identity documents, tax / insurance numbers, bank accounts, relatives, education,
// experience of an employee, with personal numbers encrypted (CORE-21).
@Module({
  imports: [AuthModule],
  controllers: [EmployeeRecordsController],
  providers: [EmployeeRecordsService],
  exports: [EmployeeRecordsService]
})
export class EmployeeRecordsModule {}
