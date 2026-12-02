import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { SalaryProfilesModule } from "../salary-profiles/salary-profiles.module";
import { EmployeeWelfareController } from "./employee-welfare.controller";
import { EmployeeWelfareService } from "./employee-welfare.service";

@Module({
  imports: [AuthModule, SalaryProfilesModule],
  controllers: [EmployeeWelfareController],
  providers: [EmployeeWelfareService]
})
export class EmployeeWelfareModule {}
