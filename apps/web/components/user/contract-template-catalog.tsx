"use client";
import { isTouchLayout } from "@/lib/phone-tap";
import type { Route } from "next";
import { Fragment, useEffect, useRef, useState, useTransition, type ReactNode, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ModalDialog } from "@/components/ui/primitives";
import { saveContractTemplate, deleteContractTemplate } from "@/lib/contract-template-actions";
import type { ContractTemplate as Row, ContractTemplatesData as Catalog } from "@/lib/contract-templates-api";
import type { ContractType } from "@/lib/contracts";
import {
  FunnelSimple,
  FileText,
  FileDownload,
  PencilSimple,
  Plus,
  Trash,
  List,
  CaretRight,
  CaretLeft,
  CaretDown,
  GearSix,
  Clock,
  Eye,
  Certificate,
  X,
  UploadSimple,
  Copy,
  MagnifyingGlass,
  LinkSimple,
  SlidersHorizontal,
  Columns,
  ArrowSquareOut,
  ListBullets,
  Export,
} from "@/lib/icons";
import css from "./contract-catalog.module.css";

import { ContractDescriptionEditor } from "./appendix-description";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import {
  columns,
  objects,
  defaultLayout,
  readLayout,
  moveField,
  sortable,
  sortTemplates,
  templateColumnSizes,
  activityKind,
  activityDate,
  matchesActivity,
  type Layout,
} from "@/lib/contract-template-list";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";
// Trial divides the width remaining after an 8px resize handle.
const initialSplit = 43.4547;
const endpoint = "/api/contract-templates/";
const base = "/apps/personnel-contract-contract/templates";
const date = (s: string) => new Date(s).toLocaleDateString("en-GB", { timeZone: "Asia/Ho_Chi_Minh" });
type Target = keyof typeof objects;
type Popup = "edit" | "delete" | "history" | "library" | "keywords" | "columns" | "preview" | "signing";
type Menu = "create" | "row" | "filter" | "pages" | "nav" | "settings";
type Editor = { row?: Row; file?: File; target: Target; signing: boolean };
function Slot({ name, children }: { name: string; children: ReactNode }) {
  const [node, set] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => set(document.getElementById("ct-" + name)));
    return () => cancelAnimationFrame(frame);
  }, [name]);
  return node ? createPortal(children, node) : null;
}
function Box({
  title,
  close,
  children,
  wide = "",
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <ModalDialog
      ref={ref}
      title={title}
      className={css.dialog + " " + wide}
      onCloseRequest={close}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      {children}
    </ModalDialog>
  );
}
function Footer({
  cancel,
  disabled,
  label = "Cập nhật",
}: {
  cancel: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <footer>
      <button type="button" onClick={cancel} disabled={disabled}>
        Hủy bỏ
      </button>
      <button disabled={disabled} type="submit">
        {disabled ? "Đang xử lý…" : label}
      </button>
    </footer>
  );
}
// Never inject stored HTML into the grid or the collapsed field.
function descriptionText(value: string) {
  return value
    .replace(/<\/p>|<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&")
    .trim();
}

function Description({ row, fields }: { row?: Row; fields: Catalog["fields"] }) {
  const [value, change] = useState(row?.description ?? "");
  const keywords = Object.fromEntries(
    Object.entries(fields).map(([key, label]) => [label + " {" + key + "}", "{" + key + "}"]),
  );
  return (
    <>
      <input type="hidden" name="description" value={value} />
      <ContractDescriptionEditor
        className={css.description}
        collapseOnEscape
        initialHtml={row?.descriptionHtml}
        initialText={row?.description}
        keywords={keywords}
        onChange={(html) => change(html && !html.startsWith("<") ? "<div>" + html + "</div>" : html)}
      />
      {value.length > 5000 && <div role="alert">Mô tả tối đa 5.000 ký tự, bao gồm định dạng.</div>}
    </>
  );
}

function TemplateEditor({
  draft,
  types,
  data,
  close,
  complete,
}: {
  draft: Editor;
  types: ContractType[];
  data: Catalog;
  close: () => void;
  complete: () => void;
}) {
  const { row, file, target, signing } = draft;
  const [audience, set] = useState(row?.audience ?? []);
  const [object, setObject] = useState<string>(target);
  const [advanced, toggle] = useState(false);
  const [open, show] = useState(false),
    [q, search] = useState("");
  const [error, fail] = useState(""),
    [pending, start] = useTransition();
  const opts = data.options.filter((o) =>
    (o.name + " " + o.category).toLowerCase().includes(q.trim().toLowerCase()),
  );
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    if (file) form.set("file", file);
    if (data.canSetAudience) form.set("audience", audience.join(","));
    form.set("signing", String(signing));
    start(async () => {
      const result = await saveContractTemplate(row?.id ?? null, form);
      if (!result.ok) fail(result.error);
      else complete();
    });
  }
  const cancel = () => {
    if (!pending) close();
  };
  return (
    <Box title={row ? "Sửa biểu mẫu" : "Biểu mẫu"} close={cancel} wide={css.editBox}>
      <form onSubmit={submit}>
        <section className={css.editor}>
          <label>
            <span>Tên biểu mẫu</span>
            <input
              required
              maxLength={160}
              autoFocus
              name="name"
              defaultValue={row?.name ?? file?.name.replace(/\.docx$/i, "")}
            />
          </label>
          <label>
            <span>Đối tượng</span>
            <select required name="target" value={object} onChange={(e) => setObject(e.target.value)}>
              <option value="" disabled>
                Chọn đối tượng
              </option>
              {Object.entries(objects).map(([key, value]) => (
                <option key={key} value={key}>
                  {value}
                </option>
              ))}
            </select>
            {object && (
              <button
                type="button"
                className={css.clearObject}
                aria-label="Bỏ chọn đối tượng"
                onClick={() => setObject("")}
              >
                <X size={16} />
              </button>
            )}
          </label>
          <div
            className={css.audience}
            onBlur={(e) => {
              if (e.relatedTarget instanceof HTMLElement && e.relatedTarget.closest("footer")) return;
              if (!e.currentTarget.contains(e.relatedTarget)) show(false);
            }}
          >
            <button type="button" aria-expanded={open} disabled={!data.canSetAudience} onClick={() => show(!open)}>
              {audience.length
                ? audience.map((key) => (
                    <span key={key}>{data.options.find((o) => o.key === key)?.name ?? "Đã giới hạn"}</span>
                  ))
                : "Áp dụng cho"}
              <MagnifyingGlass size={19} />
            </button>
            {open && (
              <div className={css.picker}>
                <input type="search" placeholder="Tìm kiếm" value={q} onChange={(e) => search(e.target.value)} />
                <button
                  type="button"
                  onClick={() => {
                    set([]);
                    show(false);
                  }}
                >
                  Tất cả
                </button>
                {[...new Set(opts.map((o) => o.category))].map((cat) => (
                  <details key={cat} open={!!q || cat === "Nhóm người dùng"}>
                    <summary>{cat}</summary>
                    {opts
                      .filter((o) => o.category === cat)
                      .map((o) => (
                        <label key={o.key}>
                          <input
                            type="checkbox"
                            checked={audience.includes(o.key)}
                            onChange={(e) =>
                              set(e.target.checked ? [...audience, o.key] : audience.filter((k) => k !== o.key))
                            }
                          />
                          {o.name}
                        </label>
                      ))}
                  </details>
                ))}
              </div>
            )}
          </div>
          <Description row={row} fields={data.fields} />
          <div hidden={!advanced} className={css.advanced}>
            <label>
              Loại hợp đồng
              <select name="contractTypeId" defaultValue={row?.contractType?.id ?? ""}>
                <option value="">Tất cả</option>
                {row?.contractType && !types.some((t) => t.id === row.contractType?.id) && (
                  <option value={row.contractType.id}>{row.contractType.name}</option>
                )}
                {types.map((t) => (
                  <option value={t.id} key={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Trạng thái
              <select name="status" defaultValue={row?.status ?? "active"}>
                <option value="active">Đang dùng</option>
                <option value="archived">Ngừng dùng</option>
              </select>
            </label>
          </div>
          {error && <div role="alert">{error}</div>}
        </section>
        <button
          type="button"
          title="Tùy chỉnh loại hợp đồng và trạng thái"
          aria-label="Tùy chỉnh"
          aria-expanded={advanced}
          className={css.config}
          onClick={() => toggle(!advanced)}
        >
          <GearSix size={15} />
        </button>
        <Footer cancel={cancel} disabled={pending} />
      </form>
    </Box>
  );
}
const example: Record<string, string> = {
  upper: "personnel_name",
  lower: "personnel_name",
  remove_accent: "personnel_name",
  short_department: "department_id",
  date_format: "date_start,'d/m/Y'",
  date_diff: "date_start,date_finish",
  date_diff_part: "date_start,date_finish,month",
  date_diff_text: "date_start,date_finish",
  sum: "allowance.money",
  sub: "salary,100",
  div: "salary,2",
  multip: "salary,2",
  round: "salary,0",
  read_money_currency: "salary,VND",
  prop: "personnel_name",
};
const functions =
  "day Day month Month year Year upper lower remove_accent number float sum sub multip div round short_department date_format date_diff date_diff_part date_diff_text read_number read_money read_money_currency prop".split(
    " ",
  );
const desc =
  "Ngày|Ngày hai chữ số|Tháng|Tháng hai chữ số|Năm|Năm|Viết hoa|Viết thường|Bỏ dấu|Định dạng số|Số thập phân|Tổng|Hiệu|Tích|Thương|Làm tròn|Tên phòng ban rút gọn|Định dạng ngày|Khoảng cách ngày|Khoảng thời gian|Khoảng thời gian bằng chữ|Đọc số|Đọc tiền|Đọc tiền theo đơn vị|Thuộc tính".split(
    "|",
  );
function Fields({
  layout,
  configure,
  close,
}: {
  layout: Layout;
  configure: (next: Layout) => void;
  close: () => void;
}) {
  const [query, search] = useState("");
  const drag = useRef<number | null>(null);
  const { hidden, order } = layout;
  const visible = order.filter((i) => !hidden.includes(i));
  const move = (from: number, to: number) => configure({ ...layout, order: moveField(order, from, to) });
  return (
    <Box title="Trường hiển thị" close={close} wide={css.fields}>
      <section>
        <label className={css.findField}>
          <input
            type="search"
            aria-label="Tìm kiếm trường"
            placeholder="Tìm kiếm trường"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <MagnifyingGlass size={17} />
        </label>
        {[false, true].map((off) => (
          <div key={String(off)} className={css.group}>
            <div>{off ? "Đang ẩn" : "Hiển thị"}</div>
            {order
              .filter(
                (i) => hidden.includes(i) === off && columns[i].toLowerCase().includes(query.toLowerCase().trim()),
              )
              .map((i) => (
                <div
                  key={i}
                  draggable={!off}
                  onDragStart={(e) => {
                    drag.current = i;
                    e.dataTransfer.setData("text/plain", String(i));
                  }}
                  onDragEnd={() => (drag.current = null)}
                  onDragOver={(e) => {
                    if (!off && drag.current !== null) e.preventDefault();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!off && drag.current !== null) move(drag.current, i);
                    drag.current = null;
                  }}
                >
                  {!off && (
                    <button
                      title="Kéo để sắp xếp hoặc dùng phím ↑ ↓"
                      aria-label={"Di chuyển " + columns[i]}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                          e.preventDefault();
                          const next = visible[visible.indexOf(i) + (e.key === "ArrowUp" ? -1 : 1)];
                          if (next !== undefined) move(i, next);
                        }
                      }}
                    >
                      ⠿
                    </button>
                  )}
                  <label>
                    {columns[i]}
                    <input
                      type="checkbox"
                      checked={!off}
                      disabled={!off && visible.length === 1}
                      onChange={() =>
                        configure({ ...layout, hidden: off ? hidden.filter((n) => n !== i) : [...hidden, i] })
                      }
                    />
                  </label>
                </div>
              ))}
          </div>
        ))}
      </section>
      <button
        className={css.defaults}
        onClick={() => {
          configure({ ...defaultLayout, sort: layout.sort });
          search("");
        }}
      >
        Mặc định
      </button>
    </Box>
  );
}

const warningExamples: Record<string, string> = {
  ...example,
  trans: "personnel_name,en",
  prop: "desc_contract,size",
  short_department: "department_full_all",
  date_format: "date_created,'F jS, Y'",
  date_diff: "DATE_NOW,date_finish,0",
  date_diff_part: "date_start,date_finish,ym",
  date_diff_text: "date_start,date_finish,năm,tháng,ngày,ymd_comma",
};
const warningHelp: Record<string,string> = {
  trans: "Dịch đa ngôn ngữ (chưa kết nối dịch vụ)",
  prop: "Lấy giá trị sau dấu hai chấm trên dòng có khóa size trong mô tả hợp đồng.",
  date_format: "Đổi định dạng ngày, ví dụ 25/12/2026 thành December 25th, 2026.",
  date_diff: "Số ngày chênh lệch cộng thêm tham số cuối, kèm chữ Ngày.",
  date_diff_part: "Dùng y, m, d cho tổng số năm, tháng, ngày. Dùng ym, md, yd cho tháng lẻ, ngày lẻ theo tháng hoặc ngày lẻ theo năm.",
  date_diff_text: "Tính cả ngày cuối và bỏ đơn vị bằng 0. Đổi nhãn tùy ý và chọn ymd, ymd_comma, dmy hoặc dmy_comma.",
};
const warningExamplesList = (
  "trans day Day month Month year Year read_money read_money_currency read_number upper lower number float sum sub multip div round prop remove_accent date_format date_diff date_diff_part date_diff_text short_department"
).split(" ").map(fn => {
  const i = functions.indexOf(fn);
  return [fn + "(" + (warningExamples[fn] ?? (i < 6 ? "date_start" : "salary")) + ")", warningHelp[fn] ?? desc[i]];
});

const warningDefaults: Record<string,string> = {
  DATE_NOW: "Ngày hiện tại, định dạng dd/mm/yyyy",
  HOUR_NOW: "Giờ hiện tại, định dạng 2 chữ số",
  MINUTE_NOW: "Phút hiện tại, định dạng 2 chữ số",
};
const lineGroups = [
  ["allowance", "Phụ cấp lương"],
  ["salaryexport", "Lịch sử lương"],
];

export function Keywords({ data, close, insert }: { data: Pick<Catalog,"fields">; close: () => void; insert?: (token:string)=>void }) {
  const [tab, choose] = useState(0),
    [copied, set] = useState("");
  const [related, group] = useState("");
  const groups = [
    ["profile", "Hồ sơ nhân sự"],
    ["representative", "Người ký"],
    ["parent", "Hợp đồng lao động"],
    ["appendix", "Phụ lục hợp đồng"],
  ];
  const list =
    tab === 3
      ? insert ? warningExamplesList : functions.map((fn, i) => [fn + "(" + (example[fn] ?? (i < 6 ? "date_start" : "salary")) + ")", desc[i]])
      : Object.entries(data.fields).filter(
          ([k]) =>
            (!related || k.startsWith(related + ".")) &&
            (k.endsWith("_NOW") ? 2 : /^(allowance|salaryexport)\./.test(k) ? 1 : 0) === tab,
        );
  const headings = new Map<string,string>();
  if (insert && tab === 1) {
    for (const [prefix, label] of lineGroups) {
      const entries = list.filter(([key]) => key.startsWith(prefix + "."));
      const ordinal = entries.find(([key]) => key === prefix + ".ord");
      if (ordinal) {
        const first = list.indexOf(entries[0]);
        list.splice(list.indexOf(ordinal), 1);
        list.splice(first, 0, ordinal);
        headings.set(ordinal[0], label + " (" + entries.length + ")");
      }
    }
  }
  return (
    <Box title="Từ khóa" close={close} wide={css.keys + " " + css.keyList + (insert ? " "+css.warningKeys : "")}>
      <div className={css.tabs}>
        {["Từ khóa của đối tượng", "Từ khóa danh sách", "Từ khóa mặc định", "Các hàm hỗ trợ", "Hướng dẫn"].map(
          (v, i) => (
            <button
              key={v}
              aria-pressed={tab === i}
              onClick={() => {
                group("");
                choose(i);
              }}
            >
              {v}
            </button>
          ),
        )}
      </div>
      <section key={tab}>
        {tab === 4 ? (
          <div className={css.text}>
            {insert ? <>Chọn từ khóa để chèn vào vị trí con trỏ. Dùng <code>{"{upper(personnel_name)}"}</code> để viết hoa tên nhân sự. Đặt <code>{"{allowance.allow_id}"}</code> và <code>{"{allowance.money}"}</code> cùng một hàng trong bảng email để lặp theo từng phụ cấp. Dùng một hàng riêng cho lương và đặt <code>{"{sum(allowance.money)}"}</code> ở hàng tổng. Người không có quyền xem lương chỉ thấy ******. Chưa kết nối dịch vụ dịch tự động.</> : <>Tạo tệp Word .docx tối đa 5 MB. Bấm từ khóa để sao chép rồi dán vào tài liệu. Ví dụ{" "}
            <code>{"{upper(personnel_name)}"}</code>. Đặt các trường cùng danh sách trong một hàng của bảng Word để
            lặp hàng theo từng khoản. Người thiếu quyền xem lương nhận giá trị ******. Mẫu cũ dùng hai dấu ngoặc
            nhọn vẫn được hỗ trợ.</>}
          </div>
        ) : (
          <table>
            <colgroup>
              <col style={{ width: "46%" }} />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th>Từ khóa</th>
                <th>Mô tả</th>
              </tr>
            </thead>
            <tbody>
              {tab === 0 &&
                groups
                  .filter(([prefix]) => list.some(([key]) => key.startsWith(prefix + ".")))
                  .map(([prefix, label]) => (
                    <tr key={prefix} className={css.related}>
                      <td>
                        <button onClick={() => group(related ? "" : prefix)}>{"{" + prefix + ".tu_khoa}"}</button>
                      </td>
                      <td>
                        <button onClick={() => group(related ? "" : prefix)}>
                          {label}
                          <small>
                            {related
                              ? "Quay lại danh sách từ khóa"
                              : (prefix === "representative" ? "Hồ sơ nhân sự · " : "") +
                                "Click để xem chi tiết từ khóa liên quan"}
                          </small>
                        </button>
                      </td>
                    </tr>
                  ))}
              {list.map(([key, value]) => (
                <Fragment key={key}>
                {headings.has(key) && <tr className={css.warningGroup}><td colSpan={2}>{headings.get(key)}</td></tr>}
                <tr>
                  <td>
                    <button
                      disabled={!!insert && key.startsWith("trans(")}
                      onClick={async () => {
                        if(insert){insert("{"+key+"}");close();return;}
                        await navigator.clipboard.writeText("{" + key + "}");
                        set(key);
                      }}
                    >
                      {"{" + key + "}"} {copied === key ? "✓" : <Copy size={14} />}
                    </button>
                  </td>
                  <td>{insert && tab === 2 ? warningDefaults[key] ?? value : value}</td>
                </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </Box>
  );
}
async function request(path: string, payload?: Record<string, string>) {
  const result = await fetch(
    endpoint + path,
    payload
      ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }
      : { cache: "no-store" },
  );
  if (!result.ok || result.headers.get("content-type")?.includes("text/html"))
    throw new Error(
      result.status === 403
        ? "Bạn không có quyền thực hiện thao tác này."
        : "Không tải được dữ liệu. Hãy thử lại.",
    );
  return result;
}
type Activity = { id: string; actor: string; at: string; action: string; file: boolean };
const noFilter = { from: "", to: "", kind: "" };
function History({ row, close }: { row: Row; close: () => void }) {
  const [items, set] = useState<Activity[] | null>(null),
    [error, fail] = useState("");
  const [open, toggle] = useState(false),
    [filter, apply] = useState(noFilter),
    [draft, change] = useState(noFilter);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    void request(row.id + "/history")
      .then((r) => r.json())
      .then((list) => {
        if (active) set(list);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [row.id]);
  const actions = Array.from(new Set(items?.map(activityKind)));
  const results = items?.filter((i) => matchesActivity(i, filter));
  return (
    <Box title={row.name} close={close} wide={css.activity}>
      <div
        ref={menu}
        className={css.activityFilter}
        onKeyDown={(e) => {
          if (e.key === "Escape" && open) {
            e.stopPropagation();
            e.preventDefault();
            toggle(false);
            menu.current?.querySelector("button")?.focus();
          }
        }}
      >
        <button
          type="button"
          title="Lọc lịch sử"
          aria-label="Lọc lịch sử"
          aria-expanded={open}
          data-filtered={!!(filter.kind || filter.from || filter.to)}
          onClick={() => {
            change(filter);
            toggle(!open);
          }}
        >
          <FunnelSimple size={16} />
        </button>
        {open && (
          <form
            aria-label="Lọc lịch sử"
            onSubmit={(e) => {
              e.preventDefault();
              apply(draft);
              toggle(false);
            }}
          >
            <div className={css.days}>
              <FormDatePicker
                ariaLabel="Từ ngày"
                name="from"
                placeholder="Từ ngày"
                value={draft.from}
                onValueChange={(from) => change({ ...draft, from })}
                max={draft.to || undefined}
                floating
              />
              <FormDatePicker
                ariaLabel="Đến ngày"
                name="to"
                placeholder="Đến ngày"
                value={draft.to}
                onValueChange={(to) => change({ ...draft, to })}
                min={draft.from || undefined}
                floating
              />
            </div>
            <FormSelect
              ariaLabel="Tác vụ"
              menuLabel="Tác vụ"
              placeholder="Tác vụ"
              name="kind"
              value={draft.kind}
              onValueChange={(kind) => change({ ...draft, kind })}
              options={[
                { value: "", label: "Tất cả", triggerLabel: "Tác vụ" },
                ...actions.map((value) => ({ label: value, value })),
              ]}
              floating
            />
            <button type="submit">Áp dụng</button>
          </form>
        )}
      </div>
      <section className={css.timeline} onPointerDown={() => toggle(false)} aria-label="Lịch sử hoạt động">
        {error ? (
          <p role="alert">{error}</p>
        ) : !results ? (
          <p>Đang tải...</p>
        ) : results.length === 0 ? (
          <p>Không có dữ liệu</p>
        ) : (
          results.map((i) => {
            const kind = activityKind(i);
            const [y, m, d] = activityDate(i.at).split("-");
            return (
              <article key={i.id}>
                <span aria-hidden="true" data-create={kind === "Tạo mới"}>
                  {kind === "Tạo mới" ? <Plus size={13} /> : <PencilSimple size={13} />}
                </span>
                <div>
                  <strong>{i.actor}</strong> đã {kind.toLocaleLowerCase("vi")}
                  <time dateTime={i.at}>
                    <Clock size={12} />
                    {new Date(i.at).toLocaleTimeString("en-GB", {
                      timeZone: "Asia/Ho_Chi_Minh",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    ng {d}/{m}/{y}
                  </time>
                  <a href={base + "?ID=" + row.id}>
                    ID: {row.id} - {row.name}
                  </a>
                </div>
              </article>
            );
          })
        )}
      </section>
    </Box>
  );
}
function Preview({ id, contractId }: { id: string; contractId?: string }) {
  const [url, set] = useState(""),
    [error, fail] = useState("");
  useEffect(() => {
    let active = true,
      src = "";
    void (contractId ? request(id + "/document", { contractId, format: "preview" }) : request(id + "/preview", {}))
      .then((r) => r.blob())
      .then((b) => {
        if (active) {
          src = URL.createObjectURL(b);
          set(src);
        }
      })
      .catch((e) => fail(e.message));
    return () => {
      active = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, [id, contractId]);
  return url ? (
    <iframe title="Xem trước" src={url + "#navpanes=0&view=FitH"} />
  ) : (
    <p>{error || "Đang chuẩn bị biểu mẫu…"}</p>
  );
}
type Props = {
  data: Catalog;
  types: ContractType[];
  query: string;
  initialId?: string;
  initialTarget?: string;
  contracts: { id: string; name: string; type: string | null }[];
};
function ListDivider({ ratio, onChange }: { ratio: number; onChange: (pct: number) => void }) {
  const update = (value: number) => onChange(Math.min(85, Math.max(15, value)));
  const drag = useRef<{ x: number; initial: number; available: number } | null>(null);
  return (
    <div
      className={css.divider}
      role="separator"
      aria-label="Điều chỉnh độ rộng danh sách"
      aria-orientation="vertical"
      aria-valuenow={Math.round(ratio)}
      aria-valuemin={15}
      aria-valuemax={85}
      tabIndex={0}
      title="Kéo để thay đổi độ rộng, nhấp đúp để đặt lại"
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        const parent = e.currentTarget.parentElement;
        if (!parent) return;
        drag.current = {
          x: e.clientX,
          initial: ratio,
          available: Math.max(1, parent.clientWidth - e.currentTarget.offsetWidth),
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onPointerMove={(e) => {
        const state = drag.current;
        if (state && e.currentTarget.hasPointerCapture(e.pointerId))
          update(state.initial + ((e.clientX - state.x) * 100) / state.available);
      }}
      onDoubleClick={() => onChange(initialSplit)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          update(ratio + (e.key === "ArrowRight" ? 2 : -2));
        }
        if (e.key === "Home") update(15);
        if (e.key === "End") update(85);
        if (e.key === "Enter") onChange(initialSplit);
      }}
    />
  );
}

export function ContractTemplateCatalog({ data, types, query, initialId, initialTarget, contracts }: Props) {
  const router = useRouter();
  const [target, filter] = useState<Target | "">(
    initialTarget === "appendix" ? "appendix" : initialTarget === "all" ? "" : "contract",
  );
  const [signing, tab] = useState(false),
    [q, search] = useState(query),
    [page, jump] = useState(0);
  const [viewMode, modeChoice] = useState(0);
  const [ratio, splitAt] = useState(initialSplit);
  const [panelId, panel] = useState("");
  const pane = data.items.find((t) => t.id === panelId);
  const [layout, setLayout] = useState(defaultLayout);
  const { order, hidden, sort } = layout;
  const shown = order.filter((i) => !hidden.includes(i));
  // Snapshot the full list width on entry or tab switch. On subsequent
  // resizes CSS distributes spare space, retaining each column's minimum.
  const grid = useRef<HTMLElement>(null);
  const [baseline, measure] = useState(0);
  useEffect(() => {
    if (initialId) return;
    const frame = requestAnimationFrame(() => {
      const el = grid.current;
      if (el) measure(el.clientWidth);
    });
    return () => cancelAnimationFrame(frame);
  }, [signing, initialId]);
  const widths = templateColumnSizes(baseline, signing);
  const standard = shown.length === 8 && shown.every((n, i) => i === n);

  function configure(next: Layout) {
    setLayout(next);
    try {
      localStorage.setItem("ct10-columns", JSON.stringify(next));
    } catch {
      /* Browser storage disabled */
    }
  }
  function sortBy(column: number | null) {
    configure({
      ...layout,
      sort: column === null ? null : { column, descending: sort?.column === column && !sort.descending },
    });
    reset();
  }
  const [selection, check] = useState<string[]>([]);
  const [menu, pop] = useState<{ x: number; y: number; kind: Menu } | null>(null);
  const [popup, dialog] = useState<Popup | null>(null),
    [sub, expand] = useState("");
  const [draft, edit] = useState<Editor>(),
    [id, select] = useState(""),
    [contractId, preview] = useState("");
  const [error, fail] = useState(""),
    [pending, start] = useTransition();
  const [find, seek] = useState("");
  const input = useRef<HTMLInputElement>(null),
    mode = useRef<"create" | "replace" | "digital">("create");
  const menuRef = useRef<HTMLDivElement>(null);
  const current = data.items.find((r) => r.id === initialId),
    row = data.items.find((r) => r.id === (current?.id ?? id));
  const entries = data.items.filter(
    (r) =>
      (!target || r.target === "both" || r.target === target) &&
      r.name.toLowerCase().includes(q.trim().toLowerCase()),
  );
  const rows = sortTemplates(
    entries.filter((r) => r.signing === signing),
    sort,
  );
  const pages = Math.ceil(rows.length / 50),
    index = Math.min(page, Math.max(0, pages - 1)),
    offset = index * 50,
    visible = rows.slice(offset, offset + 50);
  const checked = rows.filter((r) => selection.includes(r.id));
  const all = !!visible.length && visible.every((r) => selection.includes(r.id));
  const names = new Map(data.options.map((o) => [o.key, o.name]));
  const detail = base + "?ID=" + row?.id;

  function reset() {
    panel("");
    jump(0);
    check([]);
    pop(null);
  }
  function close() {
    dialog(null);
    pop(null);
    fail("");
    preview("");
  }
  function done() {
    close();
    check([]);
    router.refresh();
  }
  function show(kind: Popup) {
    pop(null);
    fail("");
    dialog(kind);
  }
  function open(kind: Menu, x: number, y: number) {
    expand("");
    seek("");
    fail("");
    pop({
      kind,
      x: Math.max(4, Math.min(x, innerWidth - 250)),
      y: Math.max(4, Math.min(y, innerHeight - (kind === "row" ? 462 : kind === "settings" ? 326 : 200))),
    });
  }
  function anchor(kind: Menu, el: HTMLElement) {
    const r = el.getBoundingClientRect();
    if (kind === "create") open(kind, r.left - 3, 61);
    else if (kind === "settings") open(kind, r.left - 8, r.bottom + 14);
    else open(kind, r.left, r.bottom + 7);
  }
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        setLayout(readLayout(localStorage.getItem("ct10-columns")));
      } catch {
        /* Browser storage disabled */
      }
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (!menu) return;
    const dismiss = (e: Event) => {
      if (!(e.target instanceof Node) || !menuRef.current?.contains(e.target)) pop(null);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") pop(null);
    };
    window.addEventListener("pointerdown", dismiss);
    window.addEventListener("keydown", esc);
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", dismiss, true);
    return () => {
      window.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("keydown", esc);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", dismiss, true);
    };
  }, [menu]);
  function pick(action: typeof mode.current) {
    mode.current = action;
    pop(null);
    input.current?.click();
  }
  function fileChosen(file?: File) {
    if (!file) return;
    if (!/\.docx$/i.test(file.name) || file.size > 5242880) return fail("Chọn tệp Word .docx không quá 5 MB.");
    if (mode.current === "replace" && row) {
      const form = new FormData();
      form.set("file", file);
      update(row, form);
    } else {
      edit({ file, signing: mode.current === "digital", target: target || "contract" });
      show("edit");
    }
  }
  function update(r: Row, form: FormData) {
    start(async () => {
      const result = await saveContractTemplate(r.id, form);
      if (!result.ok) fail(result.error);
      else done();
    });
  }
  function modify(r: Row) {
    edit({ row: r, target: r.target, signing: r.signing });
    show("edit");
  }
  function remove(r: Row) {
    start(async () => {
      const result = await deleteContractTemplate(r.id);
      if (!result.ok) return fail(result.error);
      if (current) router.replace(base);
      done();
    });
  }
  async function starter(kind: Target, install: boolean) {
    try {
      const b = await (await request("library/" + kind)).blob();
      if (!install) {
        const url = URL.createObjectURL(b);
        const a = document.createElement("a");
        a.download = objects[kind] + ".docx";
        a.href = url;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        return;
      }
      edit({ target: kind, signing: false, file: new File([b], objects[kind] + ".docx", { type: b.type }) });
      filter(kind);
      tab(false);
      show("edit");
    } catch (e) {
      fail((e as Error).message);
    }
  }
  async function download() {
    try {
      const b = await (
        await request("list/export", { ids: (checked.length ? checked : rows).map((r) => r.id).join(",") })
      ).blob();
      const url = URL.createObjectURL(b);
      const a = document.createElement("a");
      a.href = url;
      a.download = "Danh sách biểu mẫu.xlsx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      fail((e as Error).message);
    }
  }
  const contractsForPreview = contracts.filter(
    (c) =>
      (!row?.contractType || c.type === row.contractType.id) && c.name.toLowerCase().includes(find.toLowerCase()),
  );
  const actor = (name: string) =>
    name ? (
      <span className={css.person} title={name}>
        <i>{name.trim().split(" ").at(-1)?.[0]}</i>
        <span className="sr-only">{name}</span>
      </span>
    ) : (
      "--"
    );
  return (
    <main
      className={css.root}
      data-signing={signing}
      data-split={!initialId && viewMode === 2}
      style={
        viewMode === 2 && !initialId
          ? {
              gridTemplateColumns:
                "round(nearest, calc((100% - 8px) * " + ratio / 100 + "), 0.015625px) 8px minmax(0, 1fr)",
            }
          : undefined
      }
      aria-label="Danh sách biểu mẫu"
    >
      <Slot name="title">{current?.name ?? "Danh sách biểu mẫu" + (target ? "  /  " + objects[target] : "")}</Slot>
      <Slot name="plus">
        <button className={css.plus} aria-label="Thêm biểu mẫu" onClick={(e) => anchor("create", e.currentTarget)}>
          <Plus size={16} />
        </button>
      </Slot>
      <Slot name="search">
        <div className="user-top-search">
          <MagnifyingGlass size={17} />
          <input
            aria-label="Tìm kiếm"
            placeholder="Tìm kiếm"
            type="search"
            value={q}
            onChange={(e) => {
              search(e.target.value);
              reset();
            }}
          />
          <button
            className="icon-button"
            aria-label="Lọc nhanh"
            onClick={(e) => anchor("filter", e.currentTarget)}
          >
            <SlidersHorizontal size={17} />
          </button>
        </div>
      </Slot>
      <input
        hidden
        ref={input}
        type="file"
        accept=".docx"
        onChange={(e) => {
          fileChosen(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {initialId ? (
        <>
          <div className={css.tools + " " + css.detailBar}>
            <a href={base} aria-label="Danh sách biểu mẫu" title="Danh sách biểu mẫu">
              <CaretLeft size={16} />
              Danh sách biểu mẫu
            </a>
            <span />
            {current && (
              <>
                <button onClick={() => show("delete")}>
                  <Trash size={16} />
                  Xóa
                </button>
                <button onClick={() => show("history")}>
                  <Clock size={16} />
                  Lịch sử
                </button>
                <button onClick={(e) => anchor("row", e.currentTarget)}>
                  <GearSix size={16} />
                  Tùy chỉnh
                </button>
              </>
            )}
          </div>
          <div className={css.preview + " " + css.detailBody}>
            {current ? <Preview id={current.id} key={current.fileId} /> : <p>Không tìm thấy biểu mẫu.</p>}
          </div>
        </>
      ) : (
        <>
          <div className={css.tabs}>
            <button aria-label="Danh mục" onClick={(e) => anchor("nav", e.currentTarget)}>
              <List size={18} />
            </button>
            {["Biểu mẫu thường", "Biểu mẫu ký số"].map((name, i) => (
              <button
                key={name}
                aria-pressed={signing === !!i}
                onClick={() => {
                  tab(!!i);
                  reset();
                }}
              >
                {name} ({entries.filter((r) => r.signing === !!i).length})
              </button>
            ))}
          </div>
          <div className={css.tools}>
            <button
              aria-label="Cài đặt cột"
              title="Cài đặt danh sách: trường, sắp xếp ..."
              data-sorted={!!sort}
              onClick={(e) => anchor("settings", e.currentTarget)}
            >
              <SlidersHorizontal size={16} />
            </button>
            <details
              className={css.viewModes}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
              }}
            >
              <summary title="Chọn vị trí phân chia màn hình kiểu xem" aria-label="Chọn kiểu xem">
                <Columns size={18} />
              </summary>
              <div className={css.menu}>
                <span>Chọn kiểu xem</span>
                {["Mặc định", "Trượt qua", "Chia đôi"].map((label, i) => (
                  <button
                    key={label}
                    aria-pressed={viewMode === i}
                    onClick={(e) => {
                      modeChoice(i);
                      panel("");
                      e.currentTarget.closest("details")!.open = false;
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </details>
            <p className={css.count}>
            {checked.length
              ? "Đã chọn " + checked.length + " bản ghi"
              : "Hiển thị " +
                (rows.length ? offset + 1 : 0) +
                " - " +
                (offset + visible.length) +
                " / " +
                rows.length +
                " bản ghi"}
            </p>
            {pages > 1 && (
              <>
                <button onClick={(e) => anchor("pages", e.currentTarget)}>
                  Trang: {String(index + 1).padStart(2, "0")} / {String(pages).padStart(2, "0")}
                  <CaretDown size={14} />
                </button>
                <button disabled={!index} aria-label="Trang trước" onClick={() => jump(index - 1)}>
                  <CaretLeft size={14} />
                </button>
                <button disabled={index + 1 >= pages} aria-label="Trang sau" onClick={() => jump(index + 1)}>
                  <CaretRight size={14} />
                </button>
              </>
            )}
            <span />
            <ToolbarMenu>
            <button onClick={(e) => anchor("filter", e.currentTarget)}>
              <i className={css.filterIcon} aria-hidden="true" />
              Lọc nhanh
              <CaretDown size={12} />
            </button>
            <button onClick={() => show("keywords")}>
              <FileText size={16} />
              Từ khóa
            </button>
            <button disabled={!rows.length} onClick={download}>
              <Export size={16} />
              Export
            </button>
            </ToolbarMenu>
          </div>
          <section ref={grid} className={css.grid} aria-label="Bảng biểu mẫu" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>
                    <input
                      aria-label="Chọn trang"
                      type="checkbox"
                      checked={all}
                      onChange={() =>
                        check([
                          ...selection.filter((k) => !visible.some((r) => r.id === k)),
                          ...(all ? [] : visible.map((r) => r.id)),
                        ])
                      }
                    />
                  </th>
                  {shown.map((i) => (
                    <th
                      key={i}
                      style={standard ? widths[i] : { minWidth: widths[i]?.minWidth ?? 220 }}
                      className={i >= 3 && i < 8 ? css.center : undefined}
                      aria-sort={sort?.column === i ? (sort.descending ? "descending" : "ascending") : undefined}
                    >
                      {sortable.includes(i) ? (
                        <button onClick={() => sortBy(i)}>
                          {columns[i]}
                          {sort?.column === i && <span aria-hidden="true">{sort.descending ? "↓" : "↑"}</span>}
                        </button>
                      ) : (
                        columns[i]
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr
                    key={r.id}
                    aria-selected={selection.includes(r.id) || panelId === r.id}
                    onClick={(e) => {
                      if (viewMode && !(e.target as HTMLElement).closest("input,button")) panel(r.id);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      select(r.id);
                      open("row", e.clientX, e.clientY);
                    }}
                    onDoubleClick={(e) => {
                      if (!(e.target as HTMLElement).closest("input")) {
                        pop(null);
                        router.push((base + "?ID=" + r.id) as Route);
                      }
                    }}
                  >
                    <td>
                      <input
                        type="checkbox"
                        aria-label={"Chọn " + r.name}
                        checked={selection.includes(r.id)}
                        onChange={(e) =>
                          check(e.target.checked ? [...selection, r.id] : selection.filter((k) => k !== r.id))
                        }
                      />
                    </td>
                    {shown.map((i) => {
                      switch (i) {
                        case 0:
                          return (
                            <td key={i}>
                              <span className={css.word}>DOC</span>
                            </td>
                          );
                        case 1:
                          return (
                            <td key={i}>
                              <button
                                className={css.name}
                                title={r.name}
                                onClick={(e) => {
                                  if (viewMode) panel(r.id);
                                  else if (e.detail === 0) {
                                    select(r.id);
                                    anchor("row", e.currentTarget);
                                  } else if (isTouchLayout()) {
                                    // Double-clicking a row has no reliable touch equivalent.
                                    router.push((base + "?ID=" + r.id) as Route);
                                  }
                                }}
                              >
                                {r.name}
                              </button>
                              {r.status === "archived" && " · Ngừng dùng"}
                            </td>
                          );
                        case 2:
                          return <td key={i}>{objects[r.target]}</td>;
                        case 3:
                          return (
                            <td
                              key={i}
                              className={css.center}
                              title={r.audience.map((k) => names.get(k)).join(", ")}
                            >
                              {r.audience.length ? (
                                <span className={css.chip}>
                                  {names.get(r.audience[0]) ?? "Đã giới hạn"}
                                  {r.audience.length > 1 && " +" + (r.audience.length - 1)}
                                </span>
                              ) : (
                                "--"
                              )}
                            </td>
                          );
                        case 8:
                          return (
                            <td key={i} title={descriptionText(r.description)}>
                              {descriptionText(r.description) || "--"}
                            </td>
                          );
                        default:
                          return (
                            <td key={i} className={css.center}>
                              {i === 4
                                ? date(r.updatedAt)
                                : i === 5
                                  ? date(r.createdAt)
                                  : actor(i === 6 ? r.updatedBy : r.createdBy)}
                            </td>
                          );
                      }
                    })}
                  </tr>
                ))}
                {!visible.length && (
                  <tr>
                    <td className={css.empty} colSpan={1 + shown.length}>
                      <span>Không có dữ liệu</span>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
          {viewMode === 2 && <ListDivider ratio={ratio} onChange={splitAt} />}
          {viewMode !== 0 && pane && (
            <aside
              className={css.side}
              aria-label="Chi tiết biểu mẫu"
              onKeyDown={(e) => {
                if (e.key === "Escape") panel("");
              }}
            >
              <div className={css.tools}>
                <strong>{pane.name}</strong>
                <span />
                <button title="Sửa biểu mẫu" aria-label="Sửa biểu mẫu" onClick={() => modify(pane)}>
                  <PencilSimple size={16} />
                  Sửa biểu mẫu
                </button>
                <button
                  aria-label="Lịch sử"
                  title="Lịch sử"
                  onClick={() => {
                    select(pane.id);
                    show("history");
                  }}
                >
                  <Clock size={16} />
                  Lịch sử
                </button>
                <button aria-label="Đóng chi tiết" onClick={() => panel("")}>
                  <X size={16} />
                </button>
              </div>
              <div className={css.preview}>
                <Preview key={pane.fileId} id={pane.id} />
              </div>
            </aside>
          )}
        </>
      )}
      {menu && (
        <div
          className={css.menu}
          ref={menuRef}
          style={{ top: menu.y, left: menu.x }}
          onMouseLeave={() => expand("")}
        >
          {menu.kind === "settings" && (
            <>
              <div
                onMouseEnter={() => expand("sorting")}
                onMouseLeave={() => expand("")}
                onFocus={() => expand("sorting")}
              >
                <button aria-expanded={sub === "sorting"} onClick={() => expand("sorting")}>
                  <span aria-hidden="true">⇅</span>Sắp xếp danh sách
                </button>
                {sub === "sorting" && (
                  <div
                    className={css.sub + " " + css.sortMenu}
                    style={{ left: menu.x + 480 > window.innerWidth ? "0" : "100%" }}
                  >
                    {sortable.map((i) => (
                      <button key={i} aria-pressed={sort?.column === i} onClick={() => sortBy(i)}>
                        {columns[i]}
                        {sort?.column === i && (sort.descending ? " ↓" : " ↑")}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button onClick={() => show("columns")}>
                <ListBullets size={16} />
                Chọn cột hiển thị
              </button>
              {sort && (
                <>
                  <hr />
                  <button onClick={() => sortBy(null)}>
                    <X size={16} />
                    Bỏ sắp xếp
                  </button>
                </>
              )}
            </>
          )}
          {menu.kind === "create" && (
            <>
              <button onClick={() => show("library")}>Thêm Biểu mẫu từ thư viện mẫu</button>
              <button onClick={() => pick("create")}>Tải file</button>
              <button onClick={() => pick("digital")}>Tải file ký số</button>
            </>
          )}
          {menu.kind === "nav" && (
            <>
              <a href={base}>Biểu mẫu</a>
              <a href="/apps/personnel-contract-contract">Hợp đồng lao động</a>
            </>
          )}
          {menu.kind === "filter" &&
            (["", "contract", "appendix"] as const).map((k) => (
              <button
                key={k}
                aria-pressed={target === k}
                onClick={() => {
                  filter(k);
                  reset();
                }}
              >
                {k ? objects[k] : "Tất cả"}
              </button>
            ))}
          {menu.kind === "pages" && (
            <div className={css.scroll}>
              {Array.from({ length: pages }, (_, i) => (
                <button
                  key={i}
                  onClick={() => {
                    jump(i);
                    pop(null);
                  }}
                >
                  Trang {i + 1}
                </button>
              ))}
            </div>
          )}
          {menu.kind === "row" && row && (
            <>
              <button onClick={() => modify(row)}>
                <PencilSimple size={16} />
                Sửa biểu mẫu
              </button>
              <a href={"/api/files/" + encodeURIComponent(row.fileId) + "?download=1"} onClick={() => pop(null)}>
                <FileDownload size={16} />
                Tải file
              </a>
              <button onClick={() => pick("replace")}>
                <UploadSimple size={16} />
                Upload file mới
              </button>
              <button onClick={() => show("signing")}>
                <Certificate size={16} />
                Cấu hình ký số
              </button>
              <button
                disabled={!row.signing}
                onClick={() => {
                  const f = new FormData();
                  f.set("signing", "false");
                  tab(false);
                  update(row, f);
                }}
              >
                <FileText size={16} />
                Chuyển biểu mẫu thường
              </button>
              <button disabled title="Chỉnh sửa bằng Word rồi upload file mới">
                <PencilSimple size={16} />
                Soạn thảo
              </button>
              <div onMouseEnter={() => expand("preview")} onMouseLeave={() => expand("")}>
                <button onClick={() => show("preview")}>
                  <Eye size={16} />
                  Xem trước
                  <CaretRight size={14} />
                </button>
                {sub === "preview" && (
                  <div
                    className={css.sub}
                    style={{ left: menu.x + 564 > window.innerWidth && menu.x >= 310 ? -300 : "100%" }}
                  >
                    <button onClick={() => show("preview")}>Xem biểu mẫu gốc</button>
                    {row.target !== "appendix" && row.status === "active" && (
                      <>
                        <input
                          type="search"
                          value={find}
                          onChange={(e) => seek(e.target.value)}
                          placeholder="Tìm kiếm"
                        />
                        {contractsForPreview.map((c) => (
                          <button
                            key={c.id}
                            onClick={() => {
                              preview(c.id);
                              show("preview");
                            }}
                          >
                            {c.name}
                          </button>
                        ))}
                      </>
                    )}
                  </div>
                )}
              </div>
              <hr />
              <button onClick={() => show("delete")}>
                <Trash size={16} />
                Xóa
              </button>
              <div onMouseEnter={() => expand("detail")} onMouseLeave={() => expand("")}>
                <button
                  onClick={() => {
                    pop(null);
                    router.push(detail as Route);
                  }}
                >
                  <ArrowSquareOut size={16} />
                  Chi tiết
                  <CaretRight size={14} />
                </button>
                {sub === "detail" && (
                  <div
                    className={css.sub}
                    style={{ left: menu.x + 564 > window.innerWidth && menu.x >= 310 ? -300 : "100%" }}
                  >
                    <a href={detail}>Xem chi tiết</a>
                    <button
                      onClick={() => {
                        void navigator.clipboard.writeText(location.origin + detail);
                        pop(null);
                      }}
                    >
                      <LinkSimple size={14} />
                      Sao chép đường dẫn
                    </button>
                    <a href={detail} target="_blank" rel="noreferrer">
                      Mở tab mới
                    </a>
                  </div>
                )}
              </div>
              <hr />
              <button onClick={() => show("columns")}>
                <GearSix size={16} />
                Tùy chỉnh
              </button>
            </>
          )}
        </div>
      )}
      {popup === "edit" && draft && (
        <TemplateEditor
          draft={draft}
          types={types}
          data={data}
          close={close}
          complete={() => {
            filter("");
            tab(draft.signing);
            search("");
            reset();
            done();
          }}
        />
      )}
      {popup === "columns" && <Fields layout={layout} configure={configure} close={close} />}
      {popup === "keywords" && <Keywords data={data} close={close} />}
      {popup === "history" && row && <History row={row} close={close} />}
      {popup === "preview" && row && (
        <Box title={row.name} close={close} wide={css.large}>
          <div className={css.preview}>
            <Preview id={row.id} contractId={contractId} />
          </div>
        </Box>
      )}
      {popup === "library" && (
        <Box title="Thêm mới từ thư viện mẫu" close={close} wide={css.large + " " + css.market}>
          <section className={css.library}>
            {(["contract", "appendix"] as const).map((kind) => (
              <article key={kind}>
                <div>
                  <strong>{objects[kind].toUpperCase()}</strong>
                  <p>Số {"{code}"}</p>
                  <p>Người lao động　{"{personnel_name}"}</p>
                  <p>Mã nhân sự　{"{personnel_code}"}</p>
                  <p>Phòng ban　{"{department_id}"}</p>
                  <p>Vị trí　{"{position_id}"}</p>
                  <p>Hiệu lực từ　{"{date_start}"}</p>
                </div>
                <h3>{objects[kind]}</h3>
                <aside>
                  <button onClick={() => starter(kind, false)}>Xem thử</button>
                  <button onClick={() => starter(kind, true)}>Cài đặt</button>
                </aside>
              </article>
            ))}
            {error}
          </section>
        </Box>
      )}
      {row && (popup === "delete" || popup === "signing") && (
        <Box
          wide={popup === "delete" ? css.confirm : ""}
          title={popup === "delete" ? "Xác nhận" : "Cấu hình ký số"}
          close={close}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (popup === "delete") remove(row);
              else {
                const f = new FormData();
                f.set("signing", "true");
                tab(true);
                update(row, f);
              }
            }}
          >
            <section className={css.text}>
              {popup === "delete"
                ? "Bạn có chắc chắn muốn xóa biểu mẫu “" + row.name + "” không?"
                : (row.signing
                    ? "Biểu mẫu thuộc nhóm ký số. "
                    : "Mẫu ký số vẫn cho phép xuất Word và PDF từ hợp đồng theo quyền hiện có. ") +
                  "Chưa kết nối nhà cung cấp ký số."}
              {error && <div role="alert">{error}</div>}
            </section>
            {(!row.signing || popup === "delete") && <Footer cancel={close} disabled={pending} label="Đồng ý" />}
          </form>
        </Box>
      )}
      {!popup && (error || pending) && (
        <div className={css.notice} role="alert">
          {error || "Đang cập nhật…"}
          <button onClick={() => fail("")}>
            <X size={14} />
          </button>
        </div>
      )}
    </main>
  );
}
