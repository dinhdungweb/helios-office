import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { SalaryProfilesModule } from "../salary-profiles/salary-profiles.module";
import { EmployeeRewardsController } from "./employee-rewards.controller";
import { EmployeeRewardsService } from "./employee-rewards.service";

@Module({
  imports: [AuthModule, SalaryProfilesModule],
  controllers: [EmployeeRewardsController],
  providers: [EmployeeRewardsService]
})
export class EmployeeRewardsModule {}
