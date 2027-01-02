import { Module } from "@nestjs/common";
import { AdminSettingsModule } from "../admin-settings/admin-settings.module";
import { AuthModule } from "../auth/auth.module";
import { TwoFactorModule } from "../two-factor/two-factor.module";
import { AccountAccessController } from "./account-access.controller";
import { AccountActivityService } from "./account-activity.service";
import { AccountAccessService } from "./account-access.service";
import { AccountImportService } from "./account-import.service";
import { AccountPasswordService } from "./account-password.service";
import { AuthPasswordController } from "./auth-password.controller";
import { AuthSessionsController } from "./auth-sessions.controller";
import { LoginActivityService } from "./login-activity.service";
import { PermissionGroupExportHandler } from "./permission-group-export.handler";
import { PermissionGroupsService } from "./permission-groups.service";
import { WebServiceGuard } from "./web-service.guard";

@Module({
  imports: [AuthModule, AdminSettingsModule, TwoFactorModule],
  controllers: [AccountAccessController, AuthPasswordController, AuthSessionsController],
  providers: [AccountAccessService, AccountActivityService, AccountImportService, AccountPasswordService, LoginActivityService, PermissionGroupExportHandler, PermissionGroupsService, WebServiceGuard],
  exports: [AccountAccessService]
})
export class AccountAccessModule {}
