"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type Ref } from "react";
import { TwoFactorPanel } from "@/components/auth/two-factor-panel";
import { Button, EmptyState, FormField, FormInput, ModalDialog, ResponsiveTable } from "@/components/ui/primitives";
import { FileDownload, Paperclip } from "@/lib/icons";
import type { PayrollAttachment } from "@/lib/payroll-cycle";
import { getTwoFactorStatus, type TwoFactorStatus } from "@/lib/two-factor-actions";
import styles from "./payroll-detail.module.css";

const date = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });
const size = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const attachmentTypes = ".doc,.docx,.xls,.xlsx,.pdf,.jpg,.jpeg,.png,.webp";

function usePayrollCycleAttachmentUpload(id: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [verification, setVerification] = useState<TwoFactorStatus | null>(null);
  const [success, setSuccess] = useState(false);

  async function upload(form: HTMLFormElement) {
    if (busy) return;
    const body = new FormData(form);
    const file = body.get("file");
    setSuccess(false);
    if (!(file instanceof File) || !file.size || file.size > 10 * 1024 * 1024) {
      setError("Hãy chọn tài liệu có dung lượng tối đa 10 MB.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const response = await fetch(`/api/payroll/cycles/${encodeURIComponent(id)}/attachments`, { method: "POST", body });
      if (response.ok) {
        form.reset();
        setSuccess(true);
        router.refresh();
        return;
      }
      const result = (await response.json().catch(() => null)) as { code?: string } | null;
      if (result?.code === "two_factor_step_up_required") {
        const status = await getTwoFactorStatus();
        if (status.ok) setVerification(status.data);
        else setError(status.error);
        return;
      }
      setError(response.status === 403 ? "Cần quyền quản lý toàn bộ kỳ để thêm tài liệu."
        : response.status === 401 ? "Phiên đăng nhập đã hết hạn."
          : response.status === 400 || response.status === 413 ? "Kiểm tra lại định dạng và dung lượng tài liệu."
            : "Không tải lên được tài liệu. Vui lòng thử lại.");
    } catch {
      setError("Không tải lên được tài liệu. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, success, upload, verification, clearVerification: () => setVerification(null) };
}

export function PayrollCycleDirectAttachment({ id, inputRef }: { id: string; inputRef: Ref<HTMLInputElement> }) {
  const form = useRef<HTMLFormElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const { busy, error, success, upload, verification, clearVerification } = usePayrollCycleAttachmentUpload(id);

  useEffect(() => {
    if (verification && !dialog.current?.open) dialog.current?.showModal();
  }, [verification]);

  return <>
    <form ref={form} hidden>
      <input ref={inputRef} type="file" name="file" accept={attachmentTypes} disabled={busy}
        onChange={(event) => { if (event.currentTarget.files?.length && form.current) void upload(form.current); }} />
    </form>
    {verification && <ModalDialog title="Xác thực bảo mật" ref={dialog} className={styles.mutationDialog}
      onCloseRequest={() => dialog.current?.close()} onClose={clearVerification}>
      <div className={styles.mutationBody}>
        <TwoFactorPanel mode="login" status={verification} onDone={() => {
          dialog.current?.close();
          clearVerification();
          if (form.current) void upload(form.current);
        }} />
      </div>
    </ModalDialog>}
    {busy && <p className={styles.attachmentFeedback} role="status">Đang tải tài liệu…</p>}
    {error && <p className={styles.attachmentFeedback} role="alert">{error}</p>}
    {success && <p className={styles.attachmentFeedback} role="status">Đã thêm tài liệu.</p>}
  </>;
}

export function PayrollCycleAttachments({ id, files, canManage }: { id: string; files: PayrollAttachment[]; canManage: boolean }) {
  const { busy, error, success, upload, verification, clearVerification } = usePayrollCycleAttachmentUpload(id);
  return <section className={styles.panel}>
    <h2>Đính kèm</h2>
    {canManage && <form className={styles.attachmentForm} onSubmit={(event) => {
      event.preventDefault();
      if (!verification) void upload(event.currentTarget);
    }} hidden={Boolean(verification)}>
      <FormField label="Chọn tài liệu" helpText="Word, Excel, PDF, JPEG, PNG hoặc WebP. Tối đa 10 MB.">
        <FormInput type="file" name="file" required disabled={busy} accept={attachmentTypes} />
      </FormField>
      <Button type="submit" variant="primary" isLoading={busy}><Paperclip size={16} aria-hidden="true" /> Thêm tài liệu</Button>
    </form>}
    {verification && <div className={styles.mutationBody}>
      <TwoFactorPanel mode="login" status={verification} onDone={clearVerification} />
    </div>}
    {error && <p className={styles.attachmentFeedback} role="alert">{error}</p>}
    {success && <p className={styles.attachmentFeedback} role="status">Đã thêm tài liệu.</p>}
    {files.length ? <ResponsiveTable label="Tài liệu của kỳ lương">
      <table className={styles.grid}>
        <thead><tr><th>Tên tài liệu</th><th>Ngày thêm</th><th className={styles.number}>Dung lượng</th><th>Thao tác</th></tr></thead>
        <tbody>{files.map((file) => <tr key={file.id}>
          <th scope="row">{file.fileName}</th>
          <td>{date.format(new Date(file.createdAt))}</td>
          <td className={styles.number}>{size.format(file.size / 1024)} KB</td>
          <td><a className={styles.attachmentLink} href={`/api/files/${encodeURIComponent(file.id)}?download=1`} aria-label={`Tải ${file.fileName}`}>
            <FileDownload size={16} aria-hidden="true" /> Tải xuống
          </a></td>
        </tr>)}</tbody>
      </table>
    </ResponsiveTable> : <EmptyState title="Chưa có tài liệu đính kèm" />}
  </section>;
}
