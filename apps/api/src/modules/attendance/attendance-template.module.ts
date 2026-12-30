import { Module } from "@nestjs/common";
import { AttendanceCalculationModule } from "./attendance-calculation.module";
import { AttendanceTemplateService } from "./attendance-template.service";

// The attendance boards without HTTP routes, shared with payroll and the worker that calculates it.
@Module({ imports: [AttendanceCalculationModule], providers: [AttendanceTemplateService], exports: [AttendanceTemplateService] })
export class AttendanceTemplateModule {}
