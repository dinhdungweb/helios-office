import { BadRequestException } from "@nestjs/common";
import { randomBytes, createHash } from "node:crypto";
import * as nodemailer from "nodemailer";
import { EncryptedSettingSecret, SettingsSecretService } from "../../common/settings-secret.service";
import { MailAccountDto, microsoft, providers } from "./mail-settings.dto";

export type Sender = Omit<MailAccountDto, "password" | "id"> & {
  id: string;
  passwordSecret?: EncryptedSettingSecret;
  refresh?: EncryptedSettingSecret;
  pending?: { state: string; actor: string; expires: number; verifier: EncryptedSettingSecret };
};
export const oauthEnabled = () =>
  Boolean(process.env.MAIL_MS_CLIENT_ID && process.env.MAIL_MS_CLIENT_SECRET && process.env.MAIL_MS_REDIRECT_URI);
const base = "https://login.microsoftonline.com/organizations/oauth2/v2.0/";
const scope = "offline_access https://outlook.office.com/SMTP.Send";
function credentials() {
  if (!oauthEnabled()) throw new BadRequestException("Chưa cấu hình ứng dụng Microsoft cho Helios.");
  return { client_id: process.env.MAIL_MS_CLIENT_ID!, redirect_uri: process.env.MAIL_MS_REDIRECT_URI!, scope };
}
export function startOAuth(sender: Sender, actor: string, secrets: SettingsSecretService) {
  const verifier = randomBytes(48).toString("base64url"),
    state = randomBytes(32).toString("hex");
  const params = new URLSearchParams({
    ...credentials(),
    state,
    response_type: "code",
    response_mode: "query",
    login_hint: sender.fromEmail,
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  });
  sender.pending = { state, actor, expires: Date.now() + 600000, verifier: secrets.encrypt(verifier) };
  return base + "authorize?" + params;
}
export async function token(params: Record<string, string>) {
  const body = new URLSearchParams({ ...credentials(), client_secret: process.env.MAIL_MS_CLIENT_SECRET!, ...params });
  const result = await fetch(base + "token", {
    method: "POST",
    body,
    signal: AbortSignal.timeout(12000),
    redirect: "error",
  });
  if (!result.ok) throw new BadRequestException("Không thể xác thực Microsoft. Hãy kết nối lại.");
  const data = (await result.json()) as { access_token: string; refresh_token?: string };
  if (!data.access_token) throw new BadRequestException("Microsoft chưa cấp quyền gửi.");
  return data;
}
export function prepareSender(
  dto: MailAccountDto,
  id: string,
  old: Sender | undefined,
  secrets: SettingsSecretService,
): Sender {
  const { password, ...values } = dto;
  const row: Sender = {
    ...values,
    id,
    fromName: dto.fromName.trim(),
    username: dto.username.trim(),
    host: dto.host.trim().toLowerCase(),
    grants: [...new Set(dto.grants)],
  };
  if (!row.fromName) throw new BadRequestException("Tên gửi đi chưa nhập");
  if (row.provider === "Helios Office") {
    if (!process.env.MAIL_RELAY_HOST || !process.env.MAIL_RELAY_FROM)
      throw new BadRequestException("Helios chưa cấu hình máy chủ gửi mặc định. Vui lòng chọn nhà cung cấp khác.");
    return {
      ...row,
      host: process.env.MAIL_RELAY_HOST,
      port: Number(process.env.MAIL_RELAY_PORT || 587),
      security: process.env.MAIL_RELAY_PORT === "465" ? "ssl" : "starttls",
      username: process.env.MAIL_RELAY_USER || "",
      fromName: "Helios Office",
      fromEmail: process.env.MAIL_RELAY_FROM,
      passwordSecret: process.env.MAIL_RELAY_PASSWORD ? secrets.encrypt(process.env.MAIL_RELAY_PASSWORD) : undefined,
      anonymous: !process.env.MAIL_RELAY_USER,
    };
  }
  if (row.provider !== "Khác") {
    [row.host, row.port, row.security] = providers[row.provider];
    row.anonymous = false;
  }
  if (!row.port || !row.host || !/^[a-z0-9.-]+$/i.test(row.host))
    throw new BadRequestException("Kiểm tra lại Host và Port.");
  if (row.provider === microsoft) {
    row.username = row.fromEmail;
    if (old?.provider === microsoft && old.fromEmail === row.fromEmail) row.refresh = old.refresh;
    if (row.system && !row.refresh)
      throw new BadRequestException("Lưu tài khoản và kết nối Microsoft trước khi chọn Email hệ thống.");
  } else if (row.anonymous) {
    row.username = "";
  } else {
    if (!row.username) throw new BadRequestException("Tài khoản chưa nhập");
    if (password) row.passwordSecret = secrets.encrypt(password);
    else if (
      old &&
      old.provider === row.provider &&
      old.host === row.host &&
      old.username === row.username &&
      old.port === row.port &&
      old.security === row.security
    )
      row.passwordSecret = old.passwordSecret;
    if (!row.passwordSecret) throw new BadRequestException("Vui lòng nhập mật khẩu cho tài khoản và máy chủ này.");
  }
  return row;
}
export async function transport(row: Sender, secrets: SettingsSecretService) {
  const options = {
    host: row.host,
    port: row.port,
    secure: row.security === "ssl",
    requireTLS: row.security === "starttls",
    disableFileAccess: true,
    disableUrlAccess: true,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  };
  if (row.provider === microsoft) {
    if (!row.refresh) throw new BadRequestException("Tài khoản chưa kết nối Microsoft.");
    const auth = await token({ grant_type: "refresh_token", refresh_token: secrets.decrypt(row.refresh) });
    return nodemailer.createTransport({
      ...options,
      auth: { type: "OAuth2", user: row.fromEmail, accessToken: auth.access_token },
    });
  }
  return nodemailer.createTransport({
    ...options,
    auth: row.username && row.passwordSecret ? { user: row.username, pass: secrets.decrypt(row.passwordSecret) } : undefined,
  });
}
