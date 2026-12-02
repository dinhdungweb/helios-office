import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PayrollController } from "./payroll.controller";
import { PayrollService } from "./payroll.service";
import { PayrollTemplatePreviewController } from "./payroll-template-preview.controller";

@Module({
  imports: [AuthModule],
  controllers: [PayrollController, PayrollTemplatePreviewController],
  providers: [PayrollService]
})
export class PayrollModule {}
