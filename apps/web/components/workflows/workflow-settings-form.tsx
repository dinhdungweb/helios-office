"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { FormSwitch } from "@/components/ui/form-controls";
import { FormInput, ModalDialog } from "@/components/ui/primitives";
import { saveWorkflowSettings } from "@/lib/workflow-actions";
import type { WorkflowSettings } from "@/lib/workflows";
import { CaretDown } from "@/lib/icons";
import { WorkflowPeoplePicker } from "./workflow-people-picker";
import css from "./workflow.module.css";

// Trial's keyword list for "Cấu trúc mã" of a process (Xem danh sách từ khóa có thể sử dụng).
const KEYWORDS: [string, string][] = [
  ["count", "Bộ đếm tự tăng dần của đối tượng, sử dụng {count} hoặc ngoài ra bạn có thể định dạng thêm các ký tự \"0\" phía trước, ví dụ {count,5} sẽ hiển thị 00005"],
  ["user_person_code", "Mã nhân sự của người tạo"],
  ["user_department_code", "Mã phòng ban của người tạo"],
  ["user_branch_code", "Mã chi nhánh của người tạo"],
  ["user_company_code", "Mã công ty của người tạo"],
  ["date", "Lấy ra giá trị thời gian hiện tại, format theo nhu cầu. Ví dụ : {date,\"d/m/Y\"} sẽ hiển thị là 25/10/2024. Các ký tự dùng để format bao gồm: d: ngày định với dạng 2 chữ số, m: tháng định với dạng 2 chữ số, y: năm định dạng 2 chữ số, Y: năm định dạng 4 chữ số"],
  ["process_code", "Mã quy trình mẫu"],
  ["process_count", "Số lượng công việc theo loại quy trình đã chọn"]
];

// WF-13: "Cài đặt quy trình" (Trial: Công việc › Cài đặt đối tượng › Quy trình).
export function WorkflowSettingsForm({ settings }: { settings: WorkflowSettings }) {
  const [creatorIds, setCreatorIds] = useState(settings.creatorIds);
  const [code, setCode] = useState(settings.code);
  const [allowRevokeSigning, setAllowRevokeSigning] = useState(settings.allowRevokeSigning);
  const [open, setOpen] = useState(false);
  const [keywords, setKeywords] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const summary = `${code.pattern}, bộ đếm tăng từ ${Number.isFinite(code.next) ? code.next : 0}${code.allowManual ? ", cho phép sửa" : ""}`;

  const save = () => {
    setMessage(null);
    start(async () => {
      const result = await saveWorkflowSettings({ creatorIds, code: { ...code, next: Number.isFinite(code.next) ? code.next : 0 }, allowRevokeSigning });
      setMessage(result.ok ? { ok: true, text: "Đã cập nhật cài đặt quy trình." } : { ok: false, text: result.error });
      if (result.ok) { setCode(result.data.code); setCreatorIds(result.data.creatorIds); }
    });
  };

  return <main className={css.settingsPage}>
    <section className={css.settingsCard} aria-labelledby="workflow-settings-title">
      <h2 id="workflow-settings-title">Cài đặt quy trình</h2>
      {message && <p className={message.ok ? css.notice : css.error} role={message.ok ? "status" : "alert"}>{message.text}</p>}
      <div className={css.settingRow}>
        <div><strong>Danh sách nhân sự có quyền tạo mới quy trình mẫu</strong>
          <p>Ngoài những nhân sự có quyền quản lý tất cả quy trình tự động, bạn có thể cấp những nhân sự có quyền tạo mới quy trình mẫu ở cài đặt này</p></div>
        <div className={css.settingControl}>
          <WorkflowPeoplePicker label="Nhân sự có quyền tạo mới quy trình mẫu" placeholder="Chọn nhân sự" multiple value={creatorIds} known={settings.referenceLabels.employees} onChange={setCreatorIds} />
        </div>
      </div>
      <div className={css.settingRow}>
        <div><strong>Áp dụng mã quy trình</strong></div>
        <FormSwitch label={<span className="sr-only">Áp dụng mã quy trình</span>} checked={code.enabled} onChange={(event) => setCode({ ...code, enabled: event.target.checked })} />
      </div>
      {code.enabled && <div className={css.codeBlock}>
        <button type="button" className={css.codeSummary} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          <span><strong>Mã công việc</strong><small>{summary}</small></span><CaretDown size={16} aria-hidden="true" />
        </button>
        {open && <div className={css.codeRows}>
          <div className={css.settingRow}>
            <div><strong>Cấu trúc mã</strong><p>Sử dụng các từ khóa {"{keyword}"} để viết mã tự sinh theo format định sẵn</p>
              <button type="button" className={css.linkButton} onClick={() => setKeywords(true)}>Xem danh sách từ khóa có thể sử dụng</button></div>
            <div className={css.settingControl}><FormInput aria-label="Cấu trúc mã" value={code.pattern} maxLength={60} onChange={(event) => setCode({ ...code, pattern: event.target.value })} /></div>
          </div>
          <div className={css.settingRow}>
            <div><strong>Bộ đếm tự tăng bắt đầu từ</strong><p>Bộ đếm mã tự tăng có thể cài đặt từ 0 hoặc lớn hơn tùy ý</p></div>
            <div className={css.settingControl}><FormInput aria-label="Bộ đếm tự tăng bắt đầu từ" type="number" min={0} max={1_999_999_999} step={1} value={Number.isFinite(code.next) ? code.next : ""} onChange={(event) => setCode({ ...code, next: event.target.valueAsNumber })} /></div>
          </div>
          <div className={css.settingRow}>
            <div><strong>Cho phép chỉnh sửa</strong><p>Khi tính năng này được bật, người dùng có thể thay đổi mã<br />Hãy tắt nó nếu công ty bạn đã có quy định chuẩn về mã , tránh tình trạng xung đột mã giữa các đối tượng</p></div>
            <FormSwitch label={<span className="sr-only">Cho phép chỉnh sửa mã công việc</span>} checked={code.allowManual} onChange={(event) => setCode({ ...code, allowManual: event.target.checked })} />
          </div>
        </div>}
      </div>}
      <div className={css.settingRow}>
        <div><strong>Cho phép thu hồi hồ sơ ký số</strong><p>Khi bật cài đặt này, người trình ký có thể thu hồi hồ sơ ký số trong trường hợp hồ sơ chưa hoàn thành.</p></div>
        <FormSwitch label={<span className="sr-only">Cho phép thu hồi hồ sơ ký số</span>} checked={allowRevokeSigning} onChange={(event) => setAllowRevokeSigning(event.target.checked)} />
      </div>
      <footer className={css.settingsFooter}><button type="button" className="primary-button" disabled={pending} onClick={save}>{pending ? "ĐANG CẬP NHẬT..." : "CẬP NHẬT"}</button></footer>
    </section>
    {keywords && <KeywordDialog onClose={() => setKeywords(false)} />}
  </main>;
}

function KeywordDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <ModalDialog ref={dialog} title="Từ khóa mã tự động" className={css.dialog} style={{ width: "min(560px, calc(100vw - 24px))" }} onCloseRequest={onClose} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className={css.dialogBody}>
      <table className={css.keywords}><thead><tr><th>Từ khóa</th><th>Mô tả</th></tr></thead>
        <tbody>{KEYWORDS.map(([key, text]) => <tr key={key}><td>{key}</td><td>{text}</td></tr>)}</tbody></table>
    </div>
  </ModalDialog>;
}
