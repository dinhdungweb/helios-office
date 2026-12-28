"use client";
import { messageKeys, mergeMail } from "./mail-merge";
import { MailKeywords } from "./mail-keywords";
import { useState, useRef, useEffect } from "react";
import { mailAction, previewPersonnel } from "./mail-actions";
import { paths, type Sender, type Template, type Accounts } from "./mail-types";
import { Alert, Composer, Field, Modal, Section, Select } from "./mail-form";
import { EnvelopeSimple, MagnifyingGlass, SlidersHorizontal } from "@/lib/icons";
import css from "./mail.module.css";

import { objects, topics, objectGroups, mailPreviewHead } from "./mail-library";
const slipStyle = `<style>
body{margin:0;font:14px/1.55 Arial;color:#555}main{background:#f4f4f4;padding:33px 12px}article{max-width:638px;margin:auto;background:white;border-radius:8px;overflow:hidden}
header{padding:20px 32px;background:#ed5505;color:white;font-size:13px}h2,p{margin:0}header h2{font:bold 20px/28px Arial}
section,footer{text-align:center;padding:24px 32px}section h2{font:bold 22px/34px Arial;color:#191919;margin:0 0 8px}
article>table{width:calc(100% - 64px);margin:0 auto;border-collapse:collapse;border:1px solid #eee;color:#202020}
article>table :is(td,th){padding:10px 14px;text-align:left}article>table tr:nth-child(even){background:#fafafa}
article>table th{border-top:2px solid #ed5505}article>table tr>:last-child{text-align:right;font-weight:bold}article>table th:last-child{color:#ed5505;font-size:16px}article>table th{background:#fff8f4}
@media(max-width:480px){article>table{width:100%}header,section,footer{padding:14px}}
</style>`;
function MergeFields({
  subject,
  html,
  values,
  set,
}: {
  subject: string;
  html: string;
  values: Record<string, string>;
  set: (v: Record<string, string>) => void;
}) {
  const keys = messageKeys(subject, html);
  return keys.length ? (
    <details className={css.mergeFields}>
      <summary>Từ khóa động ({keys.length})</summary>
      {keys.map((k) => (
        <Field
          key={k}
          label={"{" + k + "}"}
          value={Object.hasOwn(values, k) ? values[k] : ""}
          set={(v) => set({ ...values, [k]: v })}
        />
      ))}
    </details>
  ) : null;
}
function RecordPreview({ item, close }: { item: Template; close: () => void }) {
  const personnel = item.object === "Hồ sơ nhân sự";
  const [manual, toggle] = useState(!personnel);
  const [records, load] = useState<{ code: string; name: string }[]>([]);
  const [selected, select] = useState("");
  const [failure, fail] = useState("");
  const [edits, set] = useState<Record<string, string>>({});
  const record = records.find((r) => r.code + " – " + r.name === selected);
  const values: Record<string, string> = record ? { ...record, ...edits } : edits;
  const merged = mergeMail(item.subject, item.html, values);
  const keys = messageKeys(item.subject, item.html);
  useEffect(() => {
    if (!personnel) return;
    let active = true;
    previewPersonnel()
      .then((res) => {
        if (!active) return;
        if (res.ok) load(res.rows);
        else fail(res.message);
      })
      .catch(() => {
        if (active) fail("Không thể tải hồ sơ nhân sự.");
      });
    return () => {
      active = false;
    };
  }, [personnel]);
  const label = keys.length ? "Từ khóa động (" + keys.length + ")" : "Tiêu đề email";
  const expanded = manual || !!failure;
  const canEdit = !!(keys.length || merged.subject);
  return (
    <Modal
      title="Xem trước"
      close={close}
      headerAction={
        canEdit &&
        !failure && (
          <button
            className={css.previewToggle}
            type="button"
            title={label}
            aria-label={label}
            aria-expanded={expanded}
            onClick={() => toggle(!manual)}
          >
            <SlidersHorizontal size={17} />
          </button>
        )
      }
    >
      <div className={css.recordPreview}>
        {personnel && !failure && (
          <Select
            label="Tên/mã bản ghi"
            searchIcon
            value={selected}
            clearable
            options={records.map((r) => r.code + " – " + r.name)}
            set={(value) => {
              select(value);
              set({});
            }}
          />
        )}
        {failure && <span role="alert">{failure}</span>}
        {canEdit && expanded && (
          <div role="group" aria-label={label} className={css.previewValues}>
            {merged.subject && <strong>{merged.subject}</strong>}
            {keys.map((key) => (
              <Field
                key={key}
                label={"{" + key + "}"}
                value={Object.hasOwn(values, key) ? values[key] : ""}
                set={(value) => set({ ...edits, [key]: value })}
              />
            ))}
          </div>
        )}
        <iframe title="Nội dung thư" sandbox="" referrerPolicy="no-referrer" srcDoc={mailPreviewHead + merged.html} />
      </div>
    </Modal>
  );
}
export function Preview({ item, close, payslip = false }: { payslip?: boolean; item: Template; close: () => void }) {
  if (!payslip) return <RecordPreview item={item} close={close} />;
  const merged = mergeMail(item.subject, item.html, {});
  return (
    <Modal title="Xem trước" close={close}>
      <div className={css.preview} data-payslip={payslip}>
        <strong>
          {payslip && <span>Tiêu đề: </span>}
          {merged.subject || item.name}
        </strong>
        <iframe
          title="Nội dung thư"
          sandbox=""
          srcDoc={
            "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src https: data:; style-src 'unsafe-inline'\"><style>body{font:14px/1.5 Arial;overflow-wrap:anywhere}</style>" +
            (payslip ? slipStyle : "") +
            merged.html
          }
        />
      </div>
    </Modal>
  );
}
export function SendDialog({
  sender,
  templates,
  close,
  notify,
  options,
  initial,
}: {
  sender: Sender;
  templates: Template[];
  close: () => void;
  notify: (v: string) => void;
  options: Accounts["options"];
  initial?: Template;
}) {
  const [values, assign] = useState<Record<string, string>>({});
  const [object, choose] = useState(initial?.object);
  const [cc, openCC] = useState(false),
    [bcc, openBCC] = useState(false),
    [recipients, set] = useState({ to: "", cc: "", bcc: "" });
  const [subject, title] = useState(initial?.subject || ""),
    [html, body] = useState(initial?.html || ""),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const addresses = (v: string) =>
    v
      .split(/[;,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  const submit = async () => {
    const list = { to: addresses(recipients.to), cc: addresses(recipients.cc), bcc: addresses(recipients.bcc) };
    if (!list.to.length) return fail("Tới chưa nhập");
    if (
      Object.values(list)
        .flat()
        .some((v) => !/^\S+@[^@\s]+\.\S+$/.test(v))
    )
      return fail("Địa chỉ email không hợp lệ");
    wait(true);
    try {
      const res = await mailAction("send", { ...list, id: sender.id, ...mergeMail(subject, html, values) });
      if (!res.ok) return fail(res.message);
      close();
      notify("Máy chủ đã chấp nhận email.");
    } finally {
      wait(false);
    }
  };
  const address = (key: keyof typeof recipients, label: string) => (
    <div className={css.field} data-filled={!!recipients[key]}>
      <input
        aria-label={label}
        list="mail-directory"
        value={recipients[key]}
        onChange={(e) => set({ ...recipients, [key]: e.target.value })}
      />
      <span>
        {label}
        {key === "to" && <b> *</b>}
      </span>
      <MagnifyingGlass size={18} />
    </div>
  );
  return (
    <Modal title="Gửi email" close={close}>
      <div className={css.sendFields}>
        <Field label="Từ" required value={sender.fromEmail} disabled set={() => {}} />
        <div className={css.to}>
          {address("to", "Tới")}
          {!cc && <button onClick={() => openCC(true)}>CC</button>}
          {!bcc && <button onClick={() => openBCC(true)}>BCC</button>}
        </div>
        <datalist id="mail-directory">
          {options
            .filter((o) => o.email)
            .map((o) => (
              <option key={o.id} value={o.email}>
                {o.name}
              </option>
            ))}
        </datalist>
        {cc && address("cc", "CC")}
        {bcc && address("bcc", "BCC")}
        <Field label="Chủ đề" value={subject} set={title} />
        {templates.some((t) => !t.id.startsWith("wage.")) && (
          <select
            aria-label="Chèn email mẫu"
            className={css.insert}
            value=""
            onChange={(e) => {
              const t = templates.find((t) => t.id === e.target.value);
              if (t) {
                assign({});
                choose(t.object);
                if (t.subject.trim()) title(t.subject);
                body(t.html);
              }
            }}
          >
            <option value="">Chèn email mẫu</option>
            {templates
              .filter((t) => !t.id.startsWith("wage."))
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
          </select>
        )}
        <Composer
          object={object}
          value={html}
          set={body}
          onTemplate={(item) => {
            assign({});
            choose(item.object);
            if (item.subject?.trim()) title(item.subject);
          }}
        />
        <MergeFields subject={subject} html={html} values={values} set={assign} />
      </div>
      <footer>
        <button className={css.light} onClick={close}>
          Hủy bỏ
        </button>
        <button className={css.primary} disabled={busy} onClick={submit}>
          Cập nhật
        </button>
      </footer>
      {error && <Alert text={error} close={() => fail("")} />}
    </Modal>
  );
}
const blank: Template = { id: "", name: "", subject: "", html: "", topic: "", object: "" };
export function TemplateEditor({ source, copy, view }: { source?: Template; copy: boolean; view: boolean }) {
  const subjectRef = useRef<HTMLInputElement>(null);
  const [row, set] = useState(source || blank),
    [preview, show] = useState(false),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [keys, toggle] = useState(false);
  const save = async () => {
    const errors = [
      !row.name.trim() && "Tên email mẫu chưa nhập",
      !row.object && "Đối tượng chưa nhập",
      !row.html && "Nội dung chưa nhập",
    ].filter(Boolean);
    if (errors.length) return fail(errors.join("\n"));
    const { name, object, subject, topic, html } = row;
    wait(true);
    try {
      const res = await mailAction("template", { name, object, subject, topic, html }, copy ? undefined : source?.id);
      if (res.ok) location.assign(paths.mail_template);
      else fail(res.message);
    } finally {
      wait(false);
    }
  };
  return (
    <main className={css.main}>
      <div className={css.tabs}>{view ? "Chi tiết" : source && !copy ? "Sửa" : "Thêm"} Email mẫu</div>
      <div className={css.formBody}>
        <div className={css.sheet}>
          <div className={css.narrow}>
            <Section label="Thông tin chung">
              {view ? (
                <>
                  <h3>{row.name}</h3>
                  <p>{row.subject}</p>
                  <p>
                    {row.object} · {row.topic || "--"}
                  </p>
                  <div dangerouslySetInnerHTML={{ __html: row.html }} />
                </>
              ) : (
                <>
                  <Field label="Tên email mẫu" required value={row.name} set={(name) => set({ ...row, name })} />
                  <Field
                    inputRef={subjectRef}
                    label="Tiêu đề email"
                    value={row.subject}
                    set={(subject) => set({ ...row, subject })}
                  >
                    <button
                      title="Từ khóa động"
                      aria-expanded={keys}
                      aria-label="Từ khóa động"
                      onClick={() => toggle(!keys)}
                    >
                      <SlidersHorizontal size={16} />
                    </button>
                    {keys && (
                      <MailKeywords
                        object={row.object}
                        close={() => toggle(false)}
                        insert={(token) => {
                          const field = subjectRef.current;
                          const start = field?.selectionStart ?? row.subject.length;
                          const end = field?.selectionEnd ?? start;
                          set({ ...row, subject: row.subject.slice(0, start) + token + row.subject.slice(end) });
                          requestAnimationFrame(() => {
                            field?.focus();
                            field?.setSelectionRange(start + token.length, start + token.length);
                          });
                        }}
                      />
                    )}
                  </Field>
                  <Select
                    label="Đối tượng"
                    clearable
                    options={objects}
                    groups={objectGroups}
                    required
                    value={row.object}
                    set={(object) => set({ ...row, object })}
                  />
                  <Select
                    label="Chủ đề"
                    clearable
                    options={topics}
                    value={row.topic}
                    set={(topic) => set({ ...row, topic })}
                  />
                  <Composer
                    object={row.object}
                    label="Nội dung *"
                    value={row.html}
                    set={(html) => set((current) => ({ ...current, html }))}
                    onTemplate={({ subject }) => {
                      if (subject?.trim()) set((current) => ({ ...current, subject }));
                    }}
                  />
                </>
              )}
            </Section>
          </div>
        </div>
      </div>
      <footer className={css.footer}>
        <a className={css.light} href={paths.mail_template}>
          Hủy bỏ
        </a>
        <button onClick={() => (row.object ? show(true) : fail("Chưa chọn đối tượng"))} className={css.light}>
          Xem trước
        </button>
        {view ? (
          <a className={css.primary} href={paths.mail_template + "/edit?ID=" + row.id}>
            Sửa
          </a>
        ) : (
          <button disabled={busy} className={css.primary} onClick={save}>
            Cập nhật
          </button>
        )}
      </footer>
      {error && <Alert text={error} close={() => fail("")} />}
      {preview && <Preview item={row} close={() => show(false)} />}
    </main>
  );
}
const languages = { vi: "Tiếng Việt", en: "English", zh: "中文简体", ja: "日本語", ru: "Русский" };
const systemTitle = "Phiếu lương gửi nhân viên";
const defaultSlip = {
  ...blank,
  name: systemTitle,
  subject: "PHIẾU LƯƠNG THÁNG {month}/{year}",
  object: "Hồ sơ nhân sự",
  heading: "<h2>Helios Office</h2><p>Phòng ban: {department}</p>",
  footer: "<p>Nếu có thắc mắc, vui lòng liên hệ bộ phận HCNS.</p>",
  html: "<h2>Bảng lương tổng hợp tháng {month}</h2><p>Nhân viên: {full_name}</p><p>Vị trí: {position}</p>",
};
export function SystemMail({ list, templates, data }: { list: boolean; templates: Template[]; data: Accounts }) {
  const [lang, change] = useState("vi"),
    [edits, edit] = useState<Record<string, Template>>({}),
    [preview, show] = useState(false),
    [send, compose] = useState(false),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [reset, confirm] = useState(false);
  const [draft, modify] = useState<{ key: "heading" | "html" | "footer"; value: string }>();
  const id = "wage.payslip." + lang,
    saved = templates.find((t) => t.id === id),
    vietnamese = templates.find((t) => t.id === "wage.payslip.vi"),
    row = edits[lang] || saved || vietnamese || { ...defaultSlip, ...data.slipDefaults?.[lang] };
  const sender = data.accounts.find((r) => r.system);
  const set = (patch: Partial<Template>) => edit({ ...edits, [lang]: { ...row, ...patch } });
  const persist = async (remove = false) => {
    wait(true);
    try {
      const res = await mailAction(
        remove ? "deleteTemplate" : "template",
        remove
          ? undefined
          : {
              ...defaultSlip,
              id: undefined,
              subject: row.subject,
              html: row.html,
              heading: row.heading,
              footer: row.footer,
            },
        id,
      );
      if (res.ok) location.assign(paths.system_mail);
      else fail(res.message);
    } finally {
      wait(false);
    }
  };
  const sample = (s: string) =>
    s
      .replace(/\{(full_name|name)\}/g, "Nguyễn Văn A")
      .replaceAll("{branch}", "Chi nhánh Hà Nội")
      .replaceAll("{department}", "Phòng Kinh doanh")
      .replaceAll("{position}", "Nhân viên kinh doanh")
      .replaceAll("{month}", String(new Date().getMonth() + 1))
      .replaceAll("{year}", String(new Date().getFullYear()));
  const mock = {
    ...row,
    subject: sample(row.subject),
    html: sample(
      (row.heading || "") + row.html + "<p>Chi tiết phiếu lương · Dữ liệu minh họa</p>" + (row.footer || ""),
    ),
  };
  const example = {
    ...mock,
    html: sample(`<main><article><header>${row.heading || ""}</header><section>${row.html}</section>
      <table aria-label="Chi tiết minh họa"><tbody>
        <tr><td>Lương cơ bản</td><td>15,000,000</td></tr>
        <tr><td>Phụ cấp</td><td>2,000,000</td></tr>
        <tr><th>Tổng thu nhập</th><th>17,000,000</th></tr>
      </tbody></table><footer>${row.footer || ""}</footer></article></main>`),
  };
  const zone = (key: "heading" | "html" | "footer", label: string) => {
    const value = row[key] || "";
    const lines = sample(value)
      .replace(/<br\s*\/?>|<\/(p|h[1-6]|div|li)>/gi, "\n")
      .replace(/<[^>]*>/g, "")
      .replaceAll("&nbsp;", " ")
      .replaceAll("&amp;", "&")
      .trim()
      .split(/\n+/);
    return (
      <button className={css.zone} data-zone={key} aria-label={"Sửa " + label} onClick={() => modify({ key, value })}>
        {lines.map((line, i) => (
          <span key={i}>{line || label}</span>
        ))}
        <em>Sửa</em>
      </button>
    );
  };
  if (list)
    return (
      <main className={css.main}>
        <div className={css.system}>
          <article>
            <p>
              Tùy chỉnh nội dung các email hệ thống tự động gửi đi. Email chưa tùy chỉnh sẽ gửi với nội dung mặc định.
            </p>
            <small>Bảng lương　(1)</small>
            <a href={paths.system_mail + "/edit?key=wage.payslip"}>
              <EnvelopeSimple size={19} />
              <div>
                <strong>{systemTitle}</strong>
                <span>{templates.some((t) => t.id.startsWith("wage.payslip.")) ? "Tùy chỉnh" : "Mặc định"}</span>
                <small>Gửi tới từng nhân sự khi phát hành phiếu lương, gửi lẻ hoặc gửi hàng loạt.</small>
              </div>
            </a>
          </article>
        </div>
      </main>
    );
  return (
    <main className={css.main}>
      <div className={css.tabs}>
        {Object.entries(languages).map(([k, l]) => (
          <button key={k} data-current={lang === k} onClick={() => change(k)}>
            {l}
          </button>
        ))}
        <i />
        {saved && (
          <button className={css.light} onClick={() => confirm(true)}>
            Khôi phục mặc định
          </button>
        )}
        <button
          className={css.light}
          onClick={() => (sender ? compose(true) : fail("Chưa có tài khoản Email hệ thống."))}
        >
          Gửi thử
        </button>
        <button className={css.light} onClick={() => show(true)}>
          Xem trước
        </button>
        <button disabled={busy} className={css.primary} onClick={() => persist()}>
          Cập nhật
        </button>
      </div>
      <div className={css.system}>
        <article className={css.systemEdit}>
          <p data-secondary={lang !== "vi"}>
            ⓘ　
            {saved || vietnamese
              ? "Đang hiển thị nội dung tùy chỉnh."
              : "Đang hiển thị nội dung mặc định của hệ thống. Cập nhật để áp dụng nội dung tùy chỉnh."}{" "}
            {lang === "vi"
              ? "Đây là bản gốc, ngôn ngữ nào chưa tùy chỉnh riêng sẽ dùng nội dung này."
              : vietnamese && !saved
                ? "Đang dùng bản tùy chỉnh tiếng Việt."
                : ""}
          </p>
          <section>
            <h3>Tiêu đề</h3>
            <input aria-label="Tiêu đề" value={row.subject} onChange={(e) => set({ subject: e.target.value })} />
          </section>
          <section>
            <h3>
              Nội dung thư <span>Đưa chuột vào từng vùng của thư để sửa nội dung.</span>
            </h3>
            <div className={css.letter}>
              <div>
                {zone("heading", "đầu thư")}
                {zone("html", "nội dung thư")}
                <div className={css.auto} aria-label="Chi tiết minh họa">
                  <span>
                    Lương cơ bản<b>15,000,000</b>
                  </span>
                  <span>
                    Phụ cấp<b>2,000,000</b>
                  </span>
                  <span>
                    Tổng thu nhập<b>17,000,000</b>
                  </span>
                </div>
                {zone("footer", "cuối thư")}
              </div>
            </div>
            <p>
              Chi tiết phiếu lương ở đây là dữ liệu minh họa. Khi gửi thật, nhân viên mở liên kết riêng để xem phiếu
              lương.
            </p>
          </section>
        </article>
      </div>
      {draft && (
        <Modal title="Chỉnh sửa nội dung" close={() => modify(undefined)}>
          <div className={css.sendFields}>
            <Composer value={draft.value} set={(value) => modify({ ...draft, value })} />
            <small>Từ khóa dùng được {"{full_name}, {branch}, {department}, {position}, {month}, {year}"}</small>
          </div>
          <footer>
            <button
              className={css.primary}
              onClick={() => {
                set({ [draft.key]: draft.value });
                modify(undefined);
              }}
            >
              Áp dụng
            </button>
            <button className={css.light} onClick={() => modify(undefined)}>
              Hủy bỏ
            </button>
          </footer>
        </Modal>
      )}
      {preview && <Preview payslip item={example} close={() => show(false)} />}
      {send && sender && (
        <SendDialog
          initial={mock}
          sender={sender}
          options={data.options}
          close={() => compose(false)}
          templates={[]}
          notify={fail}
        />
      )}
      {reset && (
        <Modal title="Xác nhận" small close={() => confirm(false)}>
          <p>Khôi phục mẫu mặc định cho {languages[lang as keyof typeof languages]}?</p>
          <footer>
            <button className={css.primary} disabled={busy} onClick={() => persist(true)}>
              Đồng ý
            </button>
            <button className={css.light} onClick={() => confirm(false)}>
              Hủy bỏ
            </button>
          </footer>
        </Modal>
      )}
      {error && <Alert text={error} close={() => fail("")} />}
    </main>
  );
}
