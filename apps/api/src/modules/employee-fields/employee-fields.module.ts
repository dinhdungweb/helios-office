import {AttendancePostingsController} from "./attendance-postings.controller";
import {EmployeeCustomValuesController} from "./employee-custom-values.controller";
import {Global,Module} from "@nestjs/common";
import {AuthModule} from "../auth/auth.module";
import {EmployeeRecordsModule} from "../employee-records/employee-records.module";
import {EmployeeFieldsController} from "./employee-fields.controller";
import {EmployeeFieldsService} from "./employee-fields.service";

@Global()
@Module({imports:[AuthModule,EmployeeRecordsModule],controllers:[EmployeeFieldsController,EmployeeCustomValuesController,AttendancePostingsController],providers:[EmployeeFieldsService],exports:[EmployeeFieldsService]})
export class EmployeeFieldsModule {}
