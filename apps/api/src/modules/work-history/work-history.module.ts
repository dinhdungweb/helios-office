import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { WorkHistoryController } from "./work-history.controller";
import { WorkHistoryService } from "./work-history.service";

// HR-18 (Phase 4 task 7). Other modules write history through the helpers in work-history.ts.
@Module({
  imports: [AuthModule],
  controllers: [WorkHistoryController],
  providers: [WorkHistoryService]
})
export class WorkHistoryModule {}
