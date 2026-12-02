import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { SalaryProfilesModule } from "../salary-profiles/salary-profiles.module";
import { EmployeeDisciplinesController } from "./employee-disciplines.controller";
import { EmployeeDisciplinesService } from "./employee-disciplines.service";

@Module({
  imports: [AuthModule, SalaryProfilesModule],
  controllers: [EmployeeDisciplinesController],
  providers: [EmployeeDisciplinesService]
})
export class EmployeeDisciplinesModule {}
