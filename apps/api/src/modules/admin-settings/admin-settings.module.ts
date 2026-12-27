import { MailAccountsController } from './mail-accounts.controller';
import { MailAccountsService } from './mail-accounts.service';
import { MessageTemplatesController } from './message-templates.controller';
import { Module } from "@nestjs/common";
import { SettingsSecretService } from "../../common/settings-secret.service";
import { AuthModule } from "../auth/auth.module";
import { AdminSettingsController } from "./admin-settings.controller";
import { AdminSettingsService } from "./admin-settings.service";

@Module({
  imports: [AuthModule],
  controllers: [AdminSettingsController, MailAccountsController, MessageTemplatesController],
  providers: [MailAccountsService, AdminSettingsService, SettingsSecretService],
  exports: [AdminSettingsService, MailAccountsService]
})
export class AdminSettingsModule {}
