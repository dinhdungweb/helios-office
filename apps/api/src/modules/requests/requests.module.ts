import { Module } from "@nestjs/common";
import { ApprovalsModule } from "../approvals/approvals.module";
import { AuthModule } from "../auth/auth.module";
import { ApprovalsInboxController } from "./approvals-inbox.controller";
import { RequestsController } from "./requests.controller";
import { RequestAttachmentPolicy } from "./request-attachment.policy";
import { RequestCommentFilePolicy } from "./request-comment-file.policy";
import { RequestCloudFilesController } from "./request-cloud-files.controller";
import { RequestFormFieldsController } from "./request-form-fields.controller";
import { RequestsService } from "./requests.service";

@Module({
  imports: [AuthModule, ApprovalsModule],
  controllers: [RequestCloudFilesController, RequestFormFieldsController, RequestsController, ApprovalsInboxController],
  providers: [RequestsService, RequestAttachmentPolicy, RequestCommentFilePolicy],
  exports: [RequestsService]
})
export class RequestsModule {}
