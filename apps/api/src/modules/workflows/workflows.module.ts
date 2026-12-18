import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { WorkflowRunsController } from "./workflow-runs.controller";
import { WorkflowTemplatesController } from "./workflow-templates.controller";
import { WorkflowRunsService } from "./workflow-runs.service";
import { WorkflowTemplatesService } from "./workflow-templates.service";

@Module({ imports: [AuthModule], controllers: [WorkflowTemplatesController, WorkflowRunsController], providers: [WorkflowTemplatesService, WorkflowRunsService] })
export class WorkflowsModule {}
