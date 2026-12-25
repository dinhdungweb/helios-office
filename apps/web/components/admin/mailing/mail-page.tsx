import { UserFrame } from "@/components/user/user-frame";
import { mailAccounts, mailTemplates, mailHistory } from "./mail-actions";
import { type Area, type Mode, titles } from "./mail-types";
import { MailBoard, MailRail, AddMenu } from "./mail-board";
import css from "./mail.module.css";

export type MailParams = { ID?: string; page?: string; filter?: string; code?: string; state?: string; error?: string };
export async function MailPage({ area, mode, params }: { area: Area; mode: Mode; params: MailParams }) {
  const page = Math.max(1, parseInt(params.page || "") || 1),
    filter = params.filter || "";
  const result = await mailAccounts().catch((err: Error) => err);
  const admin = !(result instanceof Error) && result.admin;
  const system = area === "system_mail";
  const [templates, history] = await Promise.all([
    admin && (system || area === "mail_template" || (area === "mail" && mode === "list")) ? mailTemplates() : [],
    admin && area === "mail_histories" ? mailHistory(page, filter) : null,
  ]);
  const denied = !admin && (area !== "mail" || mode !== "list");
  return (
    <UserFrame
      activeModule="settings"
      title={mode === "list" ? titles[area] : system ? "Phiếu lương gửi nhân viên" : ""}
      moduleNavigation={<MailRail area={area} admin={admin} />}
      quickCreateAction={admin ? <AddMenu /> : false}
    >
      {result instanceof Error || denied ? (
        <div role="alert" className={css.error}>
          {result instanceof Error ? result.message : "Bạn không có quyền truy cập."}
        </div>
      ) : (
        <MailBoard
          key={area + mode + (params.ID || "") + filter + page}
          {...{ area, mode, templates, history, page, filter, params }}
          data={result}
        />
      )}
    </UserFrame>
  );
}
