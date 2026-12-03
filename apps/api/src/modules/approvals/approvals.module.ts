import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ApprovalAlertsController } from "./approval-alerts.controller";
import { ApprovalWorkflowsController } from "./approval-workflows.controller";
import { ApprovalWorkflowsService } from "./approval-workflows.service";
import { PayrollWorkflowGuard } from "./payroll-workflow.guard";
import { ApprovalDelegationService } from "./engine/approval-delegations.service";
import { ApprovalEngineService } from "./engine/approval-engine.service";
import { ApprovalOrgService } from "./engine/approval-org.service";
import { ApprovalOverdueService } from "./engine/approval-overdue.service";
import { RequestTypeRegistry } from "./engine/request-types";
import { WorkflowEmailService } from "./engine/workflow-email.service";
import { WorkflowAttachmentFilePolicy } from "./workflow-attachment-file.policy";

@Module({
  imports: [AuthModule, NotificationsModule],
  controllers: [ApprovalWorkflowsController, ApprovalAlertsController],
  providers: [ApprovalWorkflowsService, ApprovalEngineService, ApprovalOrgService, RequestTypeRegistry, ApprovalDelegationService, ApprovalOverdueService, WorkflowEmailService, WorkflowAttachmentFilePolicy, PayrollWorkflowGuard],
  exports: [ApprovalEngineService, RequestTypeRegistry, ApprovalDelegationService, ApprovalOverdueService]
})
export class ApprovalsModule {}
