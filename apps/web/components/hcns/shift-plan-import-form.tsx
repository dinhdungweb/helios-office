"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button, StateBlock } from "@/components/ui/primitives";
import { saveAssignmentPlanAction } from "@/lib/assignment-plan-actions";
import type { AssignmentOptions } from "@/lib/assignment-plan";
import type { ShiftRecord } from "@/lib/shift-format";
import { parseShiftPlanImport, shiftPlanImportTemplate, type ImportKind } from "@/lib/shift-plan-import";
import { SHIFT_PLANS_PATH } from "@/lib/shift-planning";
import styles from "./shift-planning.module.css";

export function ShiftPlanImportForm({ kind, month: initialMonth, options, shifts }: {
  kind: ImportKind; month: string; options: AssignmentOptions; shifts: Pick<ShiftRecord, "id" | "code" | "name" | "startMinute" | "endMinute">[];
}) {
  const router = useRouter();
  const [month, setMonth] = useState(initialMonth);
  const [review, setReview] = useState<ReturnType<typeof parseShiftPlanImport> | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const mobile = kind === "mobile";

  function read(file: File | undefined) {
    setReview(null);
    setError("");
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name) || file.size > 5 * 1024 * 1024) {
      setError("Chọn tệp .xlsx có dung lượng tối đa 5 MB.");
      return;
    }
    startTransition(async () => {
      try {
        const { Workbook } = await import("exceljs");
        const workbook = new Workbook();
        await workbook.xlsx.load(await file.arrayBuffer());
        setReview(parseShiftPlanImport(workbook, kind, month, options, shifts));
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "Không đọc được tệp.");
      }
    });
  }

  function download() {
    startTransition(async () => {
      try {
        const { Workbook } = await import("exceljs");
        const workbook = new Workbook();
        shiftPlanImportTemplate(workbook, kind, month);
        const url = URL.createObjectURL(new Blob([await workbook.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `mau-phan-ca-${kind}-${month}.xlsx`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 0);
      } catch {
        setError("Chưa tạo được tệp mẫu. Vui lòng thử lại.");
      }
    });
  }

  function save() {
    if (!review) return;
    setError("");
    startTransition(async () => {
      const result = await saveAssignmentPlanAction(review.title, review.config);
      if (!result.ok) setError(result.error);
      else router.push(`${SHIFT_PLANS_PATH}/${result.data.id}`);
    });
  }

  return <section className={`${styles.panel} ${styles.detail}`}>
    <h2>Chuẩn bị tệp Excel</h2>
    <p>Nhập mã nhân sự và mã ca từ dòng 4. Nếu một ngày có nhiều ca, ngăn cách các mã bằng dấu phẩy. Ô trống giữ lịch hiện có.</p>
    {mobile && <p>Điền phòng ban, vị trí hỗ trợ và Chấm công tự động (Có hoặc Không). Có thể nhập giờ, ví dụ 08:00–10:00. Nếu chưa có ca cùng khung giờ, Helios tạo ca mới và tính số công theo thời lượng chia cho 8 giờ.</p>}
    <div className={styles.actions}>
      <label>Tháng áp dụng <input className="form-input" type="month" min="1900-01" max="2099-12" value={month} disabled={pending} onChange={(event) => {
        if (!event.target.value) return;
        setMonth(event.target.value);
        setReview(null);
      }} /></label>
      <Button type="button" disabled={pending} onClick={download}>Tải tệp mẫu</Button>
    </div>
    <p><label>Tệp phân ca <input key={month} type="file" accept=".xlsx" disabled={pending} onChange={(event) => {
      read(event.target.files?.[0]);
      event.target.value = "";
    }} /></label></p>
    {error && <StateBlock tone="error" title="Chưa nhập được phân ca">{error}</StateBlock>}
    {review && <p role="status"><strong>{review.title}</strong> · {review.config.rows.length} dòng có ca trong {review.dayCount} ngày{review.newHours > 0 && ` · ${review.newHours} khung giờ lưu động mới`}</p>}
    <div className={styles.actions}>
      <Button variant="primary" type="button" disabled={pending || !review} onClick={save}>Tạo phiếu từ tệp</Button>
      <Link href={SHIFT_PLANS_PATH} className="secondary-button">Về danh sách</Link>
    </div>
  </section>;
}
