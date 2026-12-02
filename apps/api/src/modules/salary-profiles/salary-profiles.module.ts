import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { SalaryComponentsController } from "./salary-components.controller";
import { SalaryProfilesController } from "./salary-profiles.controller";
import { SalaryProfilesService } from "./salary-profiles.service";

// PY-07 / CT-09 (Phase 4 task 4): salary profiles by effective date and the salary item catalog.
@Module({
  imports: [AuthModule],
  controllers: [SalaryComponentsController, SalaryProfilesController],
  providers: [SalaryProfilesService],
  exports: [SalaryProfilesService]
})
export class SalaryProfilesModule {}
