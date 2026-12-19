import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { SalaryComponentsController } from "./salary-components.controller";
import { SalaryProfilesController } from "./salary-profiles.controller";
import { SalaryProfilesService } from "./salary-profiles.service";
import { RoleSalariesController } from "./role-salaries.controller";
import { RoleSalariesService } from "./role-salaries.service";
import { SalaryProfileEditController } from "./salary-profile-edit.controller";
import { SalaryProfileEditService } from "./salary-profile-edit.service";

// PY-07 / CT-09 (Phase 4 task 4): salary profiles by effective date and the salary item catalog.
@Module({
  imports: [AuthModule],
  controllers: [SalaryComponentsController, SalaryProfilesController, RoleSalariesController, SalaryProfileEditController],
  providers: [SalaryProfilesService, RoleSalariesService, SalaryProfileEditService],
  exports: [SalaryProfilesService, RoleSalariesService]
})
export class SalaryProfilesModule {}
