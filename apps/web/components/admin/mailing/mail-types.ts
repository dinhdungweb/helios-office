export type Area = "mail" | "mail_template" | "system_mail" | "mail_histories";
export type Mode = "list" | "add" | "edit" | "view";
export const paths: Record<Area, string> = {
  mail: "/apps/app-settings-integration-mail",
  mail_template: "/apps/app-settings-integration-mail_template",
  system_mail: "/apps/app-settings-integration-system_mail",
  mail_histories: "/apps/app-settings-integration-mail_histories",
};
export const titles: Record<Area, string> = {
  mail: "Danh sách tài khoản",
  mail_template: "Danh sách email mẫu",
  system_mail: "Email hệ thống",
  mail_histories: "Lịch sử gửi email",
};
export const links: Record<Area, string> = {
  mail: "Tài khoản gửi",
  mail_template: "Email mẫu",
  system_mail: "Email hệ thống",
  mail_histories: "Lịch sử gửi email",
};
export type Sender = {
  id?: string;
  provider: string;
  system: boolean;
  basic: boolean;
  anonymous: boolean;
  fromName: string;
  fromEmail: string;
  username: string;
  host: string;
  port: number;
  security: string;
  grants: string[];
  password?: string;
  passwordSet?: boolean;
  connected?: boolean;
};
export type Option = { id: string; name: string; detail?: string; email?: string };
export type Accounts = {
  admin: boolean;
  accounts: Sender[];
  options: Option[];
  slipDefaults?: Record<string, Pick<Template, "subject" | "heading" | "html" | "footer">>;
  providers: Record<string, [string, number, string]>;
  oauth: boolean;
  relay: string;
};
export type Template = {
  heading?: string;
  footer?: string;
  id: string;
  name: string;
  object: string;
  topic: string;
  subject: string;
  html: string;
  by?: string;
  createdAt?: string;
};
export type History = {
  matched?: number;
  sent: number;
  failed: number;
  logs: { retryable: boolean; id: string; createdAt: string; action: string; afterValue: Record<string, string> }[];
};
export const stamp = (date?: string) =>
  date
    ? new Intl.DateTimeFormat("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "Asia/Ho_Chi_Minh",
      })
        .format(new Date(date))
        .replace(",", "")
    : "--";
export type MailResendSettings = { enabled: boolean; attempts: number; delay: number; hours: number; batch: number };
export type ResendHistory = { date: string; by: string; before?: MailResendSettings | null; value: MailResendSettings }[];
export const resendPath = "/settings/app-settings-integration-mail_resend";
