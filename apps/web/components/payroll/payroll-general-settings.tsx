"use client";

import Link from "next/link";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { FormSelect, FormSwitch } from "@/components/ui/form-controls";
import { FormInput, ModalDialog } from "@/components/ui/primitives";
import { CaretDown, Clock } from "@/lib/icons";
import type { PayrollCodePolicy, PayrollGeneralOptions, PayrollGeneralSettings } from "@/lib/payroll-settings";
import { updatePayrollGeneralSettings } from "@/lib/payroll-template-actions";
import { PayrollTemplateAccess } from "./payroll-template-access";
import type { TwoFactorStatus } from "@/lib/two-factor-actions";
import styles from "./payroll-general-settings.module.css";

function SettingRow({ title, help, children }: { title: ReactNode; help?: string; children: ReactNode }) {
  return <div className={styles.row}><div><span>{title}</span>{help && <p>{help}</p>}</div>{children}</div>;
}

function CodeSettings({ title, policy, setPolicy, onKeywords }: { title: string; policy?: PayrollCodePolicy;
  setPolicy?: (value: PayrollCodePolicy) => void; onKeywords?: () => void }) {
  return (
    <details className={styles.codeSettings} open>
      <summary>{title}<CaretDown size={16} aria-hidden="true" /></summary>
      <div>
        <SettingRow title={onKeywords ? <>Cấu trúc mã<br /><button type="button" className={styles.historyButton} onClick={onKeywords}>Xem danh sách từ khóa có thể sử dụng</button></> : "Cấu trúc mã"}>
          <FormInput aria-label={`Cấu trúc ${title.toLowerCase()}`} placeholder={policy ? "{count}" : "Chưa triển khai"}
            value={policy?.pattern ?? ""} maxLength={160} disabled={!policy} required={Boolean(policy)}
            onChange={(event) => { if (policy) setPolicy?.({ ...policy, pattern: event.target.value }); }} />
        </SettingRow>
        <SettingRow title="Bộ đếm tự tăng bắt đầu từ">
          <FormInput aria-label={`Bộ đếm ${title.toLowerCase()}`} placeholder={policy ? "Số bắt đầu" : "Chưa triển khai"}
            type="number" min={0} max={2_000_000_000} step={1} value={policy && Number.isFinite(policy.next) ? policy.next : ""} disabled={!policy} required={Boolean(policy)}
            onChange={(event) => { if (policy) setPolicy?.({ ...policy, next: event.target.valueAsNumber }); }} />
        </SettingRow>
        <SettingRow title="Cho phép chỉnh sửa">
          <FormSwitch label={<span className="sr-only">Cho phép chỉnh sửa {title.toLowerCase()}</span>} disabled={!policy}
            checked={policy?.allowManual ?? false} onChange={(event) => { if (policy) setPolicy?.({ ...policy, allowManual: event.target.checked }); }} />
        </SettingRow>
      </div>
    </details>
  );
}

const payslipPeriods = [{ value: "all", label: "Tất cả" }, ...Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1), label: `${index + 1} tháng`
}))];
const formatChangeDate = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

const describeDays = (days: number | null | undefined) => days == null ? "Không giới hạn" : `${days} ngày`;
const onOff = (value: boolean | undefined) => value ? "Bật" : "Tắt";

function historyChanges(before: Partial<PayrollGeneralOptions>, after: Partial<PayrollGeneralOptions>) {
  const changes: string[] = [];
  if (before.unlockDays !== after.unlockDays) changes.push(`Thời hạn hoàn chốt · ${describeDays(before.unlockDays)} → ${describeDays(after.unlockDays)}`);
  if (before.payslipMonths !== after.payslipMonths) changes.push(`Thời gian xem phiếu lương · ${after.payslipMonths == null ? "Tất cả" : `${after.payslipMonths} tháng`}`);
  if (before.showPayslipSegments !== after.showPayslipSegments) changes.push(`Xem tách dòng · ${onOff(after.showPayslipSegments)}`);
  if (before.allowDraftPayslip !== after.allowDraftPayslip) changes.push(`Xem phiếu chưa chốt · ${onOff(after.allowDraftPayslip)}`);
  if (before.useApprovalWorkflow !== after.useApprovalWorkflow) changes.push(`Quy trình duyệt · ${onOff(after.useApprovalWorkflow)}`);
  if (before.payslipFeedbackDays !== after.payslipFeedbackDays) changes.push(`Thời hạn trao đổi với HR · ${describeDays(after.payslipFeedbackDays)}`);
  if (before.includeSecondaryEmployees !== after.includeSecondaryEmployees) changes.push(`Nhân sự kiêm nhiệm · ${onOff(after.includeSecondaryEmployees)}`);
  if (JSON.stringify(before.templateCode) !== JSON.stringify(after.templateCode)) changes.push(`Mã loại bảng lương · ${after.templateCode?.pattern ?? "—"}`);
  if (JSON.stringify(before.productCode) !== JSON.stringify(after.productCode)) changes.push(`Mã sản phẩm · ${after.productCode?.pattern ?? "—"}`);
  return changes;
}

export function PayrollGeneralSettingsForm({ data }: { data: PayrollGeneralSettings }) {
  const [days, setDays] = useState(data.unlockDays?.toString() ?? "");
  const [months, setMonths] = useState(data.payslipMonths?.toString() ?? "all");
  const [segments, setSegments] = useState(data.showPayslipSegments);
  const [draft, setDraft] = useState(data.allowDraftPayslip);
  const [useWorkflow, setUseWorkflow] = useState(data.useApprovalWorkflow);
  const [feedbackDays, setFeedbackDays] = useState(data.payslipFeedbackDays?.toString() ?? "");
  const [includeSecondaryEmployees, setIncludeSecondaryEmployees] = useState(data.includeSecondaryEmployees);
  const [policy, setPolicy] = useState(data.templateCode);
  const [savedCounter, setSavedCounter] = useState(data.templateCode.next);
  const [productPolicy, setProductPolicy] = useState(data.productCode);
  const [savedProductCounter, setSavedProductCounter] = useState(data.productCode.next);
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>({ message: "" });
  const [verification, setVerification] = useState<TwoFactorStatus>();
  const [saving, startSaving] = useTransition();
  const history = useRef<HTMLDialogElement>(null);
  const keywords = useRef<HTMLDialogElement>(null);
  const closeHistory = () => history.current?.close();

  return (
    <>
      <div className={styles.actions}>
        <button type="button" className={styles.historyButton} onClick={() => history.current?.showModal()}>
          <Clock size={15} aria-hidden="true" /> Lịch sử hoạt động
        </button>
      </div>
      <form className={styles.settings} onSubmit={(event) => {
        event.preventDefault();
        setFeedback({ message: "" });
        setVerification(undefined);
        startSaving(async () => {
          const result = await updatePayrollGeneralSettings({
            unlockDays: days === "" ? null : Number(days), payslipMonths: months === "all" ? null : Number(months),
            showPayslipSegments: segments, allowDraftPayslip: draft, useApprovalWorkflow: useWorkflow,
            payslipFeedbackDays: feedbackDays === "" ? null : Number(feedbackDays),
            includeSecondaryEmployees,
            templateCode: { pattern: policy.pattern.trim(), allowManual: policy.allowManual,
              ...(policy.next !== savedCounter ? { next: policy.next } : {}) },
            productCode: { pattern: productPolicy.pattern.trim(), allowManual: productPolicy.allowManual,
              ...(productPolicy.next !== savedProductCounter ? { next: productPolicy.next } : {}) }
          });
          if (result.ok) {
            setPolicy(result.data.templateCode);
            setSavedCounter(result.data.templateCode.next);
            setProductPolicy(result.data.productCode);
            setSavedProductCounter(result.data.productCode.next);
            setFeedback({ message: "Đã cập nhật cài đặt bảng lương." });
          }
          else {
            setVerification(result.verification);
            setFeedback({ error: true, message: result.error });
          }
        });
      }}>
        <h2>Cài đặt bảng lương</h2>
        <CodeSettings title="Mã loại bảng lương" policy={policy} setPolicy={setPolicy} onKeywords={() => keywords.current?.showModal()} />
        <CodeSettings title="Mã sản phẩm" policy={productPolicy} setPolicy={setProductPolicy} onKeywords={() => keywords.current?.showModal()} />
        <SettingRow title="Thời gian được phép hoàn chốt bảng lương"
          help="Nhập số ngày kể từ lần chốt gần nhất. Để trống nếu không giới hạn. Nhập 0 để khóa thao tác bỏ chốt.">
          <FormInput aria-label="Thời gian được phép hoàn chốt bảng lương" type="number" min={0} max={36500} step={1}
            placeholder="Ngày" value={days} onChange={(event) => setDays(event.target.value)} disabled={saving} />
        </SettingRow>
        <SettingRow title="Thời gian được phép trao đổi với HR trên phiếu lương" help="Nhập số ngày kể từ khi chốt. Để trống nếu không giới hạn.">
          <FormInput aria-label="Thời gian trao đổi với HR" type="number" min={0} max={36500} step={1} placeholder="Ngày"
            value={feedbackDays} onChange={(event) => setFeedbackDays(event.target.value)} disabled={saving} />
        </SettingRow>
        <SettingRow title="Thời gian tối đa cho phép cá nhân xem bảng lương"
          help="Ví dụ, chọn 2 tháng để nhân viên xem phiếu lương của 2 tháng gần nhất trước tháng hiện tại.">
          <FormSelect ariaLabel="Thời gian cho phép cá nhân xem bảng lương" menuLabel="Thời gian xem phiếu lương"
            value={months} disabled={saving} onValueChange={setMonths} options={payslipPeriods} placeholder="Tất cả" floating />
        </SettingRow>
        <SettingRow title="Cá nhân được xem tách dòng phiếu lương">
          <FormSwitch aria-label="Cá nhân được xem tách dòng phiếu lương" label={null} checked={segments} disabled={saving}
            onChange={(event) => setSegments(event.target.checked)} />
        </SettingRow>
        <SettingRow title="Cá nhân được xem phiếu lương khi chưa chốt bảng lương"
          help="Bật để nhân viên xem phiếu của mình trước khi kỳ lương được công bố, kể cả khi chưa chốt. Kỳ lương phải bật hiển thị phiếu.">
          <FormSwitch aria-label="Cá nhân được xem phiếu lương khi chưa chốt bảng lương" label={null} checked={draft} disabled={saving}
            onChange={(event) => setDraft(event.target.checked)} />
        </SettingRow>
        <SettingRow title="Áp dụng quy trình duyệt vào bảng lương" help="Khi chốt bảng lương, hệ thống sẽ tự chuyển kỳ vào quy trình duyệt đang hoạt động.">
          <FormSwitch aria-label="Áp dụng quy trình duyệt vào bảng lương" label={null} checked={useWorkflow} disabled={saving}
            onChange={(event) => setUseWorkflow(event.target.checked)} />
        </SettingRow>
        <SettingRow title={<>Lấy thêm nhân sự kiêm nhiệm vào bảng lương<br /><Link href="/apps/payroll/settings?section=secondary">Danh sách phân công kiêm nhiệm</Link></>}
          help="Khi tạo kỳ theo phòng ban, lấy thêm nhân sự có phân công còn hiệu lực trong tháng và nằm trong phạm vi quản lý lương.">
          <FormSwitch aria-label="Lấy thêm nhân sự kiêm nhiệm vào bảng lương" label={null} checked={includeSecondaryEmployees} disabled={saving}
            onChange={(event) => setIncludeSecondaryEmployees(event.target.checked)} />
        </SettingRow>
        {verification && <PayrollTemplateAccess status={verification} />}
        <footer className={styles.footer}>
          <button className="primary-button" type="submit" disabled={saving}>{saving ? "Đang cập nhật…" : "Cập nhật"}</button>
          {feedback.message && <span role={feedback.error ? "alert" : "status"}>{feedback.message}</span>}
        </footer>
      </form>
      <ModalDialog ref={history} title="Lịch sử hoạt động" onCloseRequest={closeHistory} className={styles.historyDialog}>
        {data.entries.length ? <ul>{data.entries.map(({ id, createdAt, actorAccount, beforeValue, afterValue }) => (
          <li key={id}>
            <strong>{actorAccount?.displayName ?? "Tài khoản đã xóa"}</strong> · <time dateTime={createdAt}>{formatChangeDate.format(new Date(createdAt))}</time>
            {historyChanges(beforeValue, afterValue).map((line) => <p key={line}>{line}</p>)}
          </li>
        ))}</ul> : <p>Chưa có thay đổi cài đặt.</p>}
      </ModalDialog>
      <ModalDialog ref={keywords} title="Từ khóa mã tự động" onCloseRequest={() => keywords.current?.close()} className={styles.historyDialog}>
        <ul>
          <li><code>{"{count}"}</code> hoặc <code>{"{count,5}"}</code> · Bộ đếm, có thể thêm số 0 ở đầu.</li>
          <li><code>{"{user_person_code}"}</code> · Mã nhân sự người tạo.</li>
          <li><code>{"{user_department_code}"}</code> · Mã phòng ban người tạo.</li>
          <li><code>{"{user_branch_code}"}</code> · Mã chi nhánh người tạo.</li>
          <li><code>{"{user_company_code}"}</code> · Mã công ty người tạo.</li>
          <li><code>{'{date,"Y_m_d"}'}</code> · Ngày tạo theo định dạng đã chọn.</li>
        </ul>
      </ModalDialog>
    </>
  );
}
