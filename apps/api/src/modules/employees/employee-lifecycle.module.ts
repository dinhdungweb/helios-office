import {EmployeeEmploymentController} from "./employee-employment.controller";
import {EmployeeEmploymentReasonsController} from "./employee-employment-reasons.controller";
import {EmployeeEmploymentService} from "./employee-employment.service";
import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { EmployeeLifecycleController } from "./employee-lifecycle.controller";
import { EmployeeLifecycleService } from "./employee-lifecycle.service";

@Module({
  imports: [AuthModule],
  controllers: [EmployeeLifecycleController,EmployeeEmploymentController,EmployeeEmploymentReasonsController],
  providers: [EmployeeLifecycleService,EmployeeEmploymentService],
  exports: [EmployeeLifecycleService,EmployeeEmploymentService]
})
export class EmployeeLifecycleModule {}
