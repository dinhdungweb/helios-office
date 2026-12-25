"use client";
import { MailKeywords } from "./mail-keywords";
import { useState, useRef } from "react";
import { mailAction } from "./mail-actions";
import { paths, type Sender, type Template, type Accounts } from "./mail-types";
import { Alert, Composer, Field, Modal, Section, Select } from "./mail-form";
import { EnvelopeSimple, MagnifyingGlass, SlidersHorizontal } from "@/lib/icons";
import css from "./mail.module.css";

const objects = [
  "Ghi chú cuộc họp",
  "Hồ sơ ứng viên",
  "Lịch phỏng vấn",
  "Kênh tuyển dụng",
  "Hồ sơ nhân sự",
  "Phiếu thu",
  "Phiếu chi",
  "Báo giá",
  "Khách hàng",
  "Liên hệ",
  "Cơ hội",
  "Đối tác",
];
const topics = ["Sinh nhật", "Chúc mừng", "Khuyến mãi, quà tặng", "Thông báo", "Chủ đề khác"];
export function Preview({ item, close, payslip = false }: { payslip?: boolean; item: Template; close: () => void }) {
  return (
    <Modal title="Xem trước" close={close}>
      <div className={css.preview} data-payslip={payslip}>
        <strong>
          {payslip && "Tiêu đề: "}
          {item.subject || item.name}
        </strong>
        <iframe
          title="Nội dung thư"
          sandbox=""
          srcDoc={
            "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'\"><style>body{font:14px/1.5 Arial;overflow-wrap:anywhere}</style>" +
            item.html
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
      const res = await mailAction("send", { ...list, id: sender.id, subject, html });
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
                title(t.subject);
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
        <Composer value={html} set={body} />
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
                    <button aria-label="Từ khóa động" onClick={() => toggle(!keys)}>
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
                    options={objects}
                    groups={{
                      "Ghi chú cuộc họp": "Lịch biểu",
                      "Hồ sơ ứng viên": "Tuyển dụng",
                      "Lịch phỏng vấn": "Tuyển dụng",
                      "Kênh tuyển dụng": "Tuyển dụng",
                      "Hồ sơ nhân sự": "Nhân sự",
                      "Phiếu thu": "Tài chính",
                      "Phiếu chi": "Tài chính",
                      "Báo giá": "Bán hàng",
                      "Khách hàng": "Bán hàng",
                      "Liên hệ": "Bán hàng",
                      "Cơ hội": "Bán hàng",
                      "Đối tác": "Khách hàng",
                    }}
                    required
                    value={row.object}
                    set={(object) => set({ ...row, object })}
                  />
                  <Select label="Chủ đề" options={topics} value={row.topic} set={(topic) => set({ ...row, topic })} />
                  <Composer object={row.object} label="Nội dung *" value={row.html} set={(html) => set({ ...row, html })} />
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
        <button onClick={() => show(true)} className={css.light}>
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
    row = edits[lang] || saved || templates.find((t) => t.id === "wage.payslip.vi") || defaultSlip;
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
      .replaceAll("{department}", "Phòng Kinh doanh")
      .replaceAll("{position}", "Nhân viên kinh doanh")
      .replaceAll("{month}", String(new Date().getMonth() + 1))
      .replaceAll("{year}", String(new Date().getFullYear()));
  const mock = {
    ...row,
    subject: sample(row.subject),
    html: sample(
      (row.heading || "") +
        row.html +
        `<p>Chi tiết phiếu lương · Dữ liệu minh họa</p>
      <table style="border-collapse:collapse;width:100%" border="1" cellpadding="8">
        <tr><td>Lương cơ bản</td><td align="right">15,000,000</td></tr>
        <tr><td>Phụ cấp</td><td align="right">2,000,000</td></tr>
        <tr><th>Tổng cộng</th><th align="right">17,000,000</th></tr>
      </table>` +
        (row.footer || ""),
    ),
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
            <p>Tùy chỉnh nội dung các email hệ thống tự động gửi đi. Email chưa tùy chỉnh sẽ gửi với nội dung mặc định.</p>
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
        <button className={css.light} onClick={() => (sender ? compose(true) : fail("Chưa có tài khoản Email hệ thống."))}>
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
          <p>
            ⓘ　
            {saved
              ? "Đang hiển thị nội dung tùy chỉnh."
              : "Đang hiển thị nội dung mặc định của hệ thống. Cập nhật để áp dụng nội dung tùy chỉnh."}{" "}
            {lang === "vi"
              ? "Đây là bản gốc, ngôn ngữ nào chưa tùy chỉnh riêng sẽ dùng nội dung này."
              : "Nếu chưa tùy chỉnh, hệ thống dùng nội dung tiếng Việt."}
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
              Chi tiết phiếu lương ở đây là dữ liệu minh họa. Khi gửi thật, nhân viên mở liên kết riêng để xem phiếu lương.
            </p>
          </section>
        </article>
      </div>
      {draft && (
        <Modal title="Chỉnh sửa nội dung" close={() => modify(undefined)}>
          <div className={css.sendFields}>
            <Composer value={draft.value} set={(value) => modify({ ...draft, value })} />
            <small>Từ khóa dùng được {"{full_name}, {department}, {position}, {month}, {year}"}</small>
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
      {preview && <Preview payslip item={mock} close={() => show(false)} />}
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
