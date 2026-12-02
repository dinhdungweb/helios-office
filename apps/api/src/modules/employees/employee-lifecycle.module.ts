import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { EmployeeLifecycleController } from "./employee-lifecycle.controller";
import { EmployeeLifecycleService } from "./employee-lifecycle.service";

@Module({
  imports: [AuthModule],
  controllers: [EmployeeLifecycleController],
  providers: [EmployeeLifecycleService],
  exports: [EmployeeLifecycleService]
})
export class EmployeeLifecycleModule {}
