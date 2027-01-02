import { HistorySearch } from "./history-search";
import { UserFrame } from "@/components/user/user-frame";
import { mailAccounts, mailTemplates, mailHistory } from "./mail-actions";
import { type Area, type Mode, titles } from "./mail-types";
import { MailBoard, AddMenu } from "./mail-board";
import { MailRail } from "./mail-rail";
import css from "./mail.module.css";

export type MailParams = {
  view?: string;
  ID?: string;
  page?: string;
  filter?: string;
  code?: string;
  state?: string;
  error?: string;
};
export async function MailPage({ area, mode, params }: { area: Area; mode: Mode; params: MailParams }) {
  const page = Math.max(1, parseInt(params.page || "") || 1),
    filter = params.filter || "";
  const result = await mailAccounts().catch((err: Error) => err);
  const admin = !(result instanceof Error) && result.admin;
  const system = area === "system_mail";
  const [templates, history] = await Promise.all([
    admin && (system || area === "mail_template") ? mailTemplates() : [],
    admin && area === "mail_histories" ? mailHistory(page, filter, params.view).catch((err: Error) => err) : null,
  ]);
  const denied = !admin && (area !== "mail" || mode !== "list");
  return (
    <UserFrame
      activeModule="settings"
      title={mode === "list" ? titles[area] : system ? "Phiếu lương gửi nhân viên" : ""}
      search={
        admin && area === "mail_histories" && !(result instanceof Error) && !(history instanceof Error) ? (
          <HistorySearch
            key={filter + (params.view || "")}
            raw={params.view}
            filter={filter}
            people={[
              ...new Set([
                ...result.options.filter((o) => o.id.startsWith("user:")).map((o) => o.name.replace(/^[^ ]+ - /, "")),
                ...(history?.logs || []).map((l) => l.afterValue.by).filter(Boolean),
              ]),
            ]}
          />
        ) : undefined
      }
      moduleNavigation={<MailRail admin={admin} active={area === "mail" && mode === "add" && filter === "microsoft" ? "oauth" : "email"} />}
      quickCreateAction={admin ? <AddMenu /> : false}
    >
      {history instanceof Error ? (
        <div role="alert" className={css.error}>
          {history.message} <a href="/apps/app-settings-integration-mail_histories">Xóa bộ lọc</a>
        </div>
      ) : result instanceof Error || denied ? (
        <div role="alert" className={css.error}>
          {result instanceof Error ? result.message : "Bạn không có quyền truy cập."}
        </div>
      ) : (
        <MailBoard
          key={area + mode + (params.ID || "") + filter + page + (params.view || "")}
          {...{ area, mode, templates, history, page, filter, params }}
          data={result}
        />
      )}
    </UserFrame>
  );
}
