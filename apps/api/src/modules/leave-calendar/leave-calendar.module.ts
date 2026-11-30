import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { LeaveCalendarController } from "./leave-calendar.controller";
import { LeaveCalendarService } from "./leave-calendar.service";

// LV-25: Đơn từ → Lịch nghỉ.
@Module({
  imports: [AuthModule],
  controllers: [LeaveCalendarController],
  providers: [LeaveCalendarService]
})
export class LeaveCalendarModule {}
