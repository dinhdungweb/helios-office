"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AppLauncher } from "@/components/dashboard/app-launcher";
import {
  CaretLeft,
  CaretRight,
  ChatCircle,
  Copy,
  DotsThree,
  EnvelopeSimple,
  Eye,
  FileDownload,
  FileText,
  GearSix,
  Key,
  LinkSimple,
  MagicWand,
  PencilSimple,
  Plus,
  SlidersHorizontal,
  Trash,
} from "@/lib/icons";
import { Alert, Modal, SenderEditor, accountPayload } from "./mail-form";
import { SendDialog, SystemMail, TemplateEditor, Preview } from "./mail-messages";
import { MailFailure } from "./mail-failure";
import { MailTabs, useMailTabs } from "./mail-tabs";
import { mailAction } from "./mail-actions";
import {
  paths,
  resendPath,
  links,
  stamp,
  type Accounts,
  type Area,
  type History,
  type Mode,
  type Template,
  type Sender,
} from "./mail-types";
import type { MailParams } from "./mail-page";
import { historyResultSizes, historyTracks } from "./history-layout";
import { HistoryControls, useHistoryLayout, mailColumns, HistoryPreview } from "./history-controls";
import { historyUrl, readView, propertyUrl, sortFields, historyFields } from "./history-view";
import { ListPagination } from "@/components/ui/list-pagination";
import css from "./mail.module.css";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

function Navigation({ area }: { area: Area }) {
  return (
    <div className={css.menu}>
      {(Object.keys(links) as Area[]).map((k) => (
        <a href={paths[k]} key={k} aria-current={area === k ? "page" : undefined}>
          {links[k]}
        </a>
      ))}
    </div>
  );
}
export function MailRail({ area, admin }: { area: Area; admin: boolean }) {
  return (
    <aside className={css.rail} aria-label="Email, SMS">
      <AppLauncher />
      <div className={css.fly}>
        <a href={paths.mail}>
          <EnvelopeSimple size={18} />
          Email
        </a>
        {admin && <Navigation area={area} />}
      </div>
      {admin && (
        <>
          <span title="Chưa kết nối SMS/Zalo">
            <ChatCircle size={18} />
            Sms/Zalo
          </span>
          <a href={paths.mail_template}>
            <FileText size={18} />
            Biểu mẫu
          </a>
          <a href={paths.mail + "/add?filter=microsoft"}>
            <Key size={18} />
            OAuth
          </a>
          <hr />
          <a href="/admin/settings">
            <MagicWand size={18} />
            Tùy chỉnh
          </a>
        </>
      )}
    </aside>
  );
}
export function AddMenu() {
  const [open, set] = useState(false);
  return (
    <div
      className={css.add}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) set(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") set(false);
      }}
    >
      <button aria-label="Tạo mới" aria-expanded={open} onClick={() => set(!open)}>
        <Plus size={18} />
      </button>
      {open && (
        <div className={css.menu}>
          <a href={paths.mail + "/add"}>Tài khoản gửi</a>
          <a href={paths.mail_template + "/add"}>
            Email mẫu <CaretRight size={14} />
          </a>
        </div>
      )}
    </div>
  );
}
const columns = {
  mail: ["Tên gửi đi", "Nhà cung cấp", "Quyền sử dụng", "Email gửi đi", "Tài khoản", "Host", "Port"],
  mail_template: ["Người tạo", "Tên email mẫu", "Tiêu đề email", "Đối tượng", "Chủ đề", "Ngày tạo"],
  mail_histories: [
    "Đối tượng",
    "Email nhận",
    "Tiêu đề",
    "Nội dung",
    "Loại tài khoản",
    "Email gửi đi",
    "Trạng thái",
    "Lý do",
    "Người gửi",
    "Gửi lúc",
  ],
};
const widths = {
  mail: [173, 220, 234, 392, 382, 267, 117],
  mail_template: [146, 420, 402, 238, 292, 279],
  mail_histories: [87.78, 273.92, 400, 400, 104.59, 196.91, 103.98, 264.55, 81.89, 139.63],
};
async function download(headers: string[], rows: string[][]) {
  const { Workbook } = await import("exceljs");
  const book = new Workbook(),
    sheet = book.addWorksheet("Email");
  sheet.addRow(headers);
  sheet.addRows(rows);
  sheet.getRow(1).font = { bold: true };
  sheet.columns.forEach((c) => {
    c.width = 28;
  });
  const url = URL.createObjectURL(
    new Blob([await book.xlsx.writeBuffer()], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  const a = document.createElement("a");
  a.download = "Email.xlsx";
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
type Props = {
  area: Area;
  mode: Mode;
  params: MailParams;
  data: Accounts;
  templates: Template[];
  history: History | null;
  page: number;
  filter: string;
};
export function MailBoard({ area, mode, params, data, templates, history, page, filter }: Props) {
  const router = useRouter();
  const [retry, setRetry] = useState("");
  const [menu, popup] = useState<{ id: string; x: number; y: number } | null>(null),
    [error, notify] = useState(""),
    [sender, send] = useState<Sender>(),
    [preview, show] = useState<Template>(),
    [remove, confirm] = useState(""),
    [checked, select] = useState<string[]>([]),
    [busy, wait] = useState(false),
    [cols, config] = useState(false),
    [hidden, hide] = useState<number[]>([]),
    [sort, order] = useState({ index: -1, dir: 1 }),
    [query, search] = useState(""),
    [slice, jump] = useState(1);
  const layout = useMailTabs(area, filter, data.admin && mode === "list");
  const historyLayout = useHistoryLayout(!!history, filter);
  const view = readView(params.view);
  const [detail, inspect] = useState("");
  const currentLog = history?.logs.find((l) => l.id === detail);
  const table = useRef<HTMLTableElement>(null);
  const [openingWidth, setOpeningWidth] = useState(0);
  const [measured, setMeasured] = useState<{ sizes: number[]; scrollbar: number }>();
  const fitResults = !!(history && (view.q || view.groups?.length || filter.startsWith("tab-")));
  const columnIds = historyLayout.layout.ids;
  useEffect(() => {
    if (area !== "mail_histories") return;
    const width = window.innerWidth;
    const frame = requestAnimationFrame(() => setOpeningWidth(width));
    return () => cancelAnimationFrame(frame);
  }, [area]);
  useEffect(() => {
    if (!fitResults || !history) return;
    let cancelled = false;
    // Measure the rendered page once, after the mail font is ready. Do not
    // recalculate on resize, hover, selection or opening a row preview.
    document.fonts.ready.then(() => {
      const grid = table.current;
      const header = grid?.tHead?.rows[0];
      if (cancelled || !grid || !header || header.cells.length !== columnIds.length + 1) return;
      const container = grid.parentElement;
      const scrollbar = container ? container.offsetWidth - container.clientWidth : 0;
      grid.dataset.measureColumns = "true";
      try {
        const widths = Array.from(header.cells)
          .slice(1)
          .map((cell) => cell.getBoundingClientRect().width);
        if (widths.every((w) => w > 0))
          setMeasured({ sizes: historyResultSizes(columnIds, widths, historyLayout.sizes), scrollbar });
      } finally {
        delete grid.dataset.measureColumns;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fitResults, history, columnIds, historyLayout.sizes]);
  const once = useRef(false);
  useEffect(() => {
    if (params.code && params.state && !once.current) {
      once.current = true;
      void mailAction("callback", { code: params.code, state: params.state }).then((r) => {
        if (r.ok) location.replace(paths.mail + "/edit?ID=" + r.id);
        else {
          window.history.replaceState(null, "", paths.mail);
          notify(r.message);
        }
      });
    }
  }, [params.code, params.state]);
  useEffect(() => {
    const close = () => {
      popup(null);
      config(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    // The shell can render this list through a portal. Check the click target
    // explicitly so that the opening click cannot dismiss its own popover.
    const outside = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest("[data-mail-list-control]")) return;
      close();
    };
    document.addEventListener("click", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("click", outside);
      document.removeEventListener("keydown", esc);
    };
  }, []);
  if (area === "system_mail") return <SystemMail list={mode === "list"} data={data} templates={templates} />;
  const mail = area === "mail",
    isTemplate = area === "mail_template",
    account = data.accounts.find((a) => a.id === params.ID);
  const items = templates.filter((t) => !t.id.startsWith("wage.payslip."));
  const template = items.find((t) => t.id === params.ID);
  if (mode !== "list") {
    if ((mode !== "add" || params.ID) && !(mail ? account : template))
      return (
        <div className={css.error}>
          Không tìm thấy bản ghi. <a href={paths[area]}>Quay lại</a>
        </div>
      );
    return mail ? (
      <SenderEditor source={account} copy={mode === "add"} data={data} microsoft={filter === "microsoft"} />
    ) : (
      <TemplateEditor source={template} copy={mode === "add"} view={mode === "view"} />
    );
  }
  const labels = history ? mailColumns : columns[area];
  const resultLayout = fitResults ? measured : undefined;
  const sizes = history ? (resultLayout?.sizes ?? historyLayout.sizes) : widths[area];
  const reasonIndex = labels.indexOf("Lý do");
  const choices = new Map(data.options.map((o) => [o.id, o.name]));
  const rows = mail
    ? data.accounts.map((r) => ({
        id: r.id!,
        cols: [
          r.fromName,
          r.provider,
          r.grants?.map((g) => choices.get(g)).join(", "),
          r.fromEmail,
          r.username,
          r.host,
          String(r.port || ""),
        ],
      }))
    : isTemplate
      ? items
          .filter(layout.match)
          .map((r) => ({ id: r.id, cols: [r.by || "", r.name, r.subject, r.object, r.topic, stamp(r.createdAt)] }))
      : (history?.logs || []).map(({ id, createdAt, action, afterValue: v }) => {
          const values = [
            v.object === "Gửi thử" ? "Hệ thống" : v.object,
            v.to,
            v.subject,
            v.preview || "",
            v.accountType || "Hệ thống",
            v.from,
            action === "mail.sent" ? "Thành công" : "Lỗi",
            v.reason || "",
            v.by || "",
            stamp(createdAt),
            v.fromName || "",
            Number(v.resends) > 0 ? String(v.resends) : "--",
          ];
          return { id, cols: values };
        });
  const failures = new Map(
    history?.logs.filter((l) => l.action === "mail.failed" && l.afterValue.reason).map((l) => [l.id, l]),
  );
  const filtered = rows.filter((r) => r.cols.join(" ").toLowerCase().includes(query.toLowerCase()));
  if (sort.index !== -1)
    filtered.sort(
      (a, b) => sort.dir * (a.cols[sort.index] || "").localeCompare(b.cols[sort.index] || "", "vi", { numeric: true }),
    );
  const total = history
    ? (history.matched ??
      (filter === "sent" ? history.sent : filter === "failed" ? history.failed : history.sent + history.failed))
    : filtered.length;
  const current = history ? page : slice,
    offset = (current - 1) * 50,
    pages = Math.ceil(total / 50);
  const visible = history ? filtered : filtered.slice(offset, offset + 50),
    all = visible.length > 0 && visible.every((r) => checked.includes(r.id));
  const go = (n: number) => {
    if (history) location.assign(historyUrl(filter, view, n));
    else jump(n);
  };
  const row = data.accounts.find((a) => a.id === menu?.id),
    model = items.find((t) => t.id === menu?.id);
  const indexes = history
    ? historyLayout.layout.ids
    : labels.map((_, i) => i).filter((i) => !hidden.includes(i) && (data.admin || [0, 1, 3].includes(i)));
  const totalWidth = indexes.reduce((n, j) => n + sizes[j], 0);
  const tracks = history ? historyTracks(indexes, sizes, totalWidth, openingWidth, resultLayout?.scrollbar) : [];
  const verify = async () => {
    if (!row) return;
    wait(true);
    try {
      const result = await mailAction("verify", accountPayload(row));
      notify(result.ok ? "Kết nối thành công" : result.message);
    } finally {
      wait(false);
    }
  };
  const del = async () => {
    wait(true);
    try {
      const result = await mailAction(mail ? "remove" : "deleteTemplate", undefined, remove);
      if (result.ok) {
        select([]);
        router.refresh();
      } else notify(result.message);
      confirm("");
    } finally {
      wait(false);
    }
  };
  const href = (op: string) => paths[area] + "/" + op + "?ID=" + encodeURIComponent(menu?.id || "");
  const trigger = (id: string, x: number, y: number) =>
    popup({
      id,
      x: Math.max(4, Math.min(x, window.innerWidth - 248)),
      y: Math.max(4, Math.min(y, window.innerHeight - 270)),
    });
  return (
    <main className={css.main} aria-busy={busy} data-history={!!history}>
      {data.admin ? (
        <MailTabs
          layout={layout}
          view={params.view}
          items={items}
          history={history}
          providers={Object.keys(data.providers)}
          people={Array.from(
            new Set(
              [
                ...data.options.filter((o) => o.id.startsWith("user:")).map((o) => o.name.replace(/^[^ ]+ - /, "")),
                ...items.map((t) => t.by || ""),
                ...(history?.logs || []).map((l) => l.afterValue.by || ""),
              ].filter(Boolean),
            ),
          )}
        />
      ) : (
        <div className={css.tabs} />
      )}
      <div className={css.tools}>
        {history ? (
          <HistoryControls state={historyLayout} filter={filter} raw={params.view} />
        ) : (
          <>
            <button
              data-mail-list-control
              title="Cài đặt danh sách"
              aria-label="Cài đặt danh sách"
              onClick={(e) => {
                e.stopPropagation();
                popup(null);
                config(!cols);
              }}
            >
              <SlidersHorizontal size={16} />
            </button>
            {cols && (
              <div data-mail-list-control className={css.menu} onClick={(e) => e.stopPropagation()}>
                {!history && (
                  <input
                    type="search"
                    placeholder="Tìm kiếm"
                    aria-label="Tìm kiếm"
                    value={query}
                    onChange={(e) => {
                      search(e.target.value);
                      jump(1);
                    }}
                  />
                )}
                {labels.map((l, i) =>
                  data.admin || [0, 1, 3].includes(i) ? (
                    <label key={l}>
                      <input
                        type="checkbox"
                        disabled={indexes.length === 1 && indexes.includes(i)}
                        checked={!hidden.includes(i)}
                        onChange={() => hide(hidden.includes(i) ? hidden.filter((j) => j !== i) : [...hidden, i])}
                      />
                      {l}
                    </label>
                  ) : null,
                )}
              </div>
            )}
            <span className={css.split} />
          </>
        )}
        {(!history || total > 0) && (
          <span>
            Hiển thị {total ? offset + 1 : 0} - {offset + visible.length} / {total} bản ghi
          </span>
        )}
        {history && pages > 1 && <ListPagination currentPage={current} pageCount={pages} onPageChange={go} />}
        {!history && pages > 1 && (
          <>
            <span>
              Trang: {String(current).padStart(2, "0")} / {pages}
            </span>
            <button aria-label="Trang trước" disabled={current === 1} onClick={() => go(current - 1)}>
              <CaretLeft />
            </button>
            <button aria-label="Trang tiếp" disabled={current >= pages} onClick={() => go(current + 1)}>
              <CaretRight />
            </button>
          </>
        )}
        <i />
        {data.admin && <ToolbarMenu>
        {history && (
          <a href={resendPath} className={css.resendLink}>
            <GearSix size={14} /> Cài đặt
          </a>
        )}
        {!history && (
          <button
            disabled={!filtered.length}
            onClick={() =>
              void download(
                indexes.map((i) => labels[i]),
                filtered
                  .filter((r) => !checked.length || checked.includes(r.id))
                  .map((r) => indexes.map((i) => r.cols[i] || "")),
              ).catch(() => notify("Không thể xuất tệp."))
            }
          >
            <FileDownload size={15} /> Export
          </button>
        )}
        </ToolbarMenu>}
      </div>
      <div
        className={css.grid}
        data-area={area}
        data-filter={filter}
        data-fit-results={fitResults}
        data-split={!!currentLog && historyLayout.layout.mode === 2}
        onScroll={() => popup(null)}
      >
        <table ref={table}>
          {!history && (
            <colgroup>
              <col style={{ width: 50 }} />
              {indexes.map((i) => (
                <col key={i} style={{ width: (sizes[i] / totalWidth) * 100 + "%" }} />
              ))}
            </colgroup>
          )}
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label="Chọn tất cả"
                  checked={all}
                  onChange={() => select(all ? [] : visible.map((r) => r.id))}
                />
              </th>
              {indexes.map((i, k) => (
                <th key={i} data-field={labels[i]} style={tracks[k]}>
                  {history ? (
                    (() => {
                      const field = sortFields.find((k) => historyFields[k] === labels[i]);
                      return field ? (
                        <a
                          href={historyUrl(filter, {
                            ...view,
                            sort: field,
                            asc: view.sort === field ? !view.asc : true,
                          })}
                        >
                          {labels[i]}
                          {field === view.sort ? (view.asc ? " ↑" : " ↓") : ""}
                        </a>
                      ) : (
                        labels[i]
                      );
                    })()
                  ) : (
                    <button onClick={() => order({ index: i, dir: sort.index === i ? -sort.dir : 1 })}>
                      {labels[i]}
                      {sort.index === i ? (sort.dir > 0 ? " ↑" : " ↓") : ""}
                    </button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <tr
                key={r.id}
                data-active={checked.includes(r.id) || menu?.id === r.id || detail === r.id}
                onClick={
                  history && historyLayout.layout.mode
                    ? (e) => {
                        if (!(e.target as Element).closest("button,input,a")) inspect(r.id);
                      }
                    : undefined
                }
                onContextMenu={(e) => {
                  if (!history || history.logs.some((l) => l.id === r.id && l.action === "mail.failed")) {
                    e.preventDefault();
                    trigger(r.id, e.clientX, e.clientY);
                  }
                }}
              >
                <td>
                  <input
                    type="checkbox"
                    checked={checked.includes(r.id)}
                    aria-label={"Chọn " + r.cols[0]}
                    onChange={() =>
                      select(checked.includes(r.id) ? checked.filter((id) => id !== r.id) : [...checked, r.id])
                    }
                  />
                </td>
                {indexes.map((i) => {
                  const link = history
                    ? propertyUrl(
                        labels[i],
                        r.cols[i] || "",
                        history.logs.find((l) => l.id === r.id)!.createdAt,
                        filter,
                        view,
                      )
                    : undefined;
                  return (
                    <td
                      key={i}
                      data-field={labels[i]}
                      title={i === reasonIndex && failures.has(r.id) ? undefined : r.cols[i]}
                    >
                      {i === reasonIndex && failures.has(r.id) ? (
                        <MailFailure log={failures.get(r.id)!} />
                      ) : link ? (
                        <a href={link}>{r.cols[i]}</a>
                      ) : history && i === 2 && historyLayout.layout.mode ? (
                        <button onClick={() => inspect(r.id)}>{r.cols[i]}</button>
                      ) : (
                        r.cols[i] || "--"
                      )}
                      {(!history || history.logs.some((l) => l.id === r.id && l.action === "mail.failed")) &&
                        i === indexes.at(-1) && (
                          <button
                            data-mail-list-control
                            aria-expanded={menu?.id === r.id}
                            aria-label="Thao tác"
                            className={css.more}
                            onClick={(e) => {
                              e.stopPropagation();
                              const box = e.currentTarget.getBoundingClientRect();
                              config(false);
                              if (menu?.id === r.id) popup(null);
                              else trigger(r.id, box.left, box.bottom);
                            }}
                          >
                            <DotsThree size={19} />
                          </button>
                        )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {!visible.length && <p>Không tìm thấy kết quả nào</p>}
      </div>
      {currentLog && historyLayout.layout.mode > 0 && (
        <HistoryPreview log={currentLog} mode={historyLayout.layout.mode} close={() => inspect("")} />
      )}
      {menu && (
        <div className={css.menu} role="menu" style={{ position: "fixed", left: menu.x, top: menu.y }}>
          {history && (
            <button
              disabled={!history.logs.some((l) => l.id === menu.id && l.retryable)}
              title="Chỉ gửi lại thư lỗi còn dữ liệu trong 24 giờ"
              onClick={() => setRetry(menu.id)}
            >
              <EnvelopeSimple />
              Gửi lại email lỗi
            </button>
          )}
          {row && (
            <>
              <button onClick={() => send(row)}>
                <EnvelopeSimple />
                Gửi thử
              </button>
              {data.admin && (
                <button onClick={verify}>
                  <LinkSimple />
                  Kiểm tra kết nối
                </button>
              )}
            </>
          )}
          {model && (
            <button onClick={() => show(model)}>
              <Eye />
              Xem trước
            </button>
          )}
          {!history && data.admin && (
            <>
              <hr />
              <a href={href("edit")}>
                <PencilSimple />
                Sửa
              </a>
              <button onClick={() => confirm(menu.id)}>
                <Trash />
                Xóa
              </button>
              <a href={href("add")}>
                <Copy />
                Nhân bản
              </a>
              {model && (
                <a href={href("view")}>
                  <FileText />
                  Chi tiết
                </a>
              )}
            </>
          )}
        </div>
      )}
      {retry && (
        <Modal small title="Xác nhận" close={() => setRetry("")}>
          <p>Gửi lại email lỗi tới {history?.logs.find((l) => l.id === retry)?.afterValue.to}?</p>
          <footer>
            <button
              disabled={busy}
              className={css.primary}
              onClick={async () => {
                wait(true);
                try {
                  const r = await mailAction("retry", undefined, retry);
                  setRetry("");
                  notify(!r.ok ? r.message : r.queued ? "Đã đưa thư vào hàng đợi." : "Máy chủ đã chấp nhận email.");
                  router.refresh();
                } finally {
                  wait(false);
                }
              }}
            >
              Đồng ý
            </button>
            <button className={css.light} onClick={() => setRetry("")}>
              Hủy bỏ
            </button>
          </footer>
        </Modal>
      )}
      {remove && (
        <Modal small title="Xác nhận" close={() => confirm("")}>
          <p>Bạn có chắc muốn xóa bản ghi này?</p>
          <footer>
            <button disabled={busy} className={css.primary} onClick={del}>
              Đồng ý
            </button>
            <button className={css.light} onClick={() => confirm("")}>
              Hủy bỏ
            </button>
          </footer>
        </Modal>
      )}
      {preview && <Preview item={preview} close={() => show(undefined)} />}
      {sender && <SendDialog sender={sender} options={data.options} close={() => send(undefined)} notify={notify} />}
      {(error || params.error) && (
        <Alert
          text={error || "Kết nối Microsoft không thành công."}
          close={() => (params.error ? location.replace(paths.mail) : notify(""))}
        />
      )}
    </main>
  );
}
