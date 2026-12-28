"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button, StateBlock } from "@/components/ui/primitives";
import { saveAssignmentPlanAction } from "@/lib/assignment-plan-actions";
import type { AssignmentOptions } from "@/lib/assignment-plan";
import type { ShiftRecord } from "@/lib/shift-format";
import { UploadSimple } from "@/lib/icons";
import { PLAN_IMPORT_LABEL, parseShiftPlanImport, shiftPlanImportTemplate, type ImportKind } from "@/lib/shift-plan-import";
import { SHIFT_PLANS_PATH } from "@/lib/shift-planning";
import styles from "./shift-planning.module.css";

export function ShiftPlanImportForm({ kind, month: initialMonth, options, shifts }: {
  kind: ImportKind; month: string; options: AssignmentOptions; shifts: Pick<ShiftRecord, "id" | "code" | "name" | "startMinute" | "endMinute">[];
}) {
  const router = useRouter();
  const [month, setMonth] = useState(initialMonth);
  const [review, setReview] = useState<ReturnType<typeof parseShiftPlanImport> | null>(null);
  const [error, setError] = useState("");
  const [fileName, setFileName] = useState("");
  const [pending, startTransition] = useTransition();
  const mobile = kind === "mobile";

  function read(file: File | undefined) {
    setReview(null);
    setError("");
    setFileName(file?.name ?? "");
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
    setError("");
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
      const result = await saveAssignmentPlanAction(review.title, review.config, undefined, undefined, { source: "import" });
      if (!result.ok) setError(result.error);
      else router.push(`${SHIFT_PLANS_PATH}/${result.data.id}`);
    });
  }

  return <section className={styles.importForm} aria-labelledby="shift-import-title">
    <div className={styles.toolbar}>
      <h2 className={styles.periodTitle} id="shift-import-title">{PLAN_IMPORT_LABEL[kind]}</h2>
    </div>
    <div className={styles.importContent}>
      <div className={styles.importInstructions}>
        <p>Điền dữ liệu phân ca từ dòng 4 của tệp Excel.</p>
        <dl>
          <div><dt>Ô A1</dt><dd>Tiêu đề phiếu. Có thể để trống để dùng tiêu đề mặc định.</dd></div>
          <div><dt>Cột B</dt><dd>Mã nhân sự bắt buộc. Hệ thống ưu tiên khớp mã chấm công trước.</dd></div>
          {mobile ? <>
            <div><dt>Cột D</dt><dd>Mã hoặc tên phòng ban hỗ trợ. Để trống để dùng phòng ban hiện tại.</dd></div>
            <div><dt>Cột E</dt><dd>Tên vị trí hỗ trợ. Để trống để dùng vị trí hiện tại.</dd></div>
            <div><dt>Cột F</dt><dd>Chấm công tự động, nhập Có hoặc Không.</dd></div>
          </> : <div><dt>Ô E1</dt><dd>Loại ca Hành chính hoặc Ca kíp.</dd></div>}
          <div><dt>Từ cột {mobile ? "G" : "E"}</dt><dd>Ngày phân ca ở dòng 3, mã ca tương ứng ở các dòng bên dưới.</dd></div>
        </dl>
        <Button variant="text" className={styles.templateLink} type="button" disabled={pending} onClick={download}>Tải tệp mẫu Excel</Button>
        <p>Dùng dấu phẩy để ngăn cách nhiều mã ca trong một ô. Ô trống giữ lịch hiện có.</p>
        {mobile && <p>Có thể nhập giờ ca như 08:00–10:00. Với khung giờ mới, hệ thống tạo ca và quy đổi 8 giờ thành một công.</p>}
      </div>
      <div className={styles.importFiles}>
        <label className={styles.monthField}>Tháng áp dụng
          <input className="form-input" type="month" min="1900-01" max="2099-12" value={month} disabled={pending} onChange={(event) => {
            if (!event.target.value) return;
            setMonth(event.target.value);
            setReview(null);
            setFileName("");
            setError("");
          }} />
        </label>
        <label className={styles.fileField}>
          <span><strong>{fileName || "Đính kèm tệp Excel"}</strong><small id="shift-file-constraint">Tệp .xlsx tối đa 5 MB</small></span>
          <UploadSimple size={20} aria-hidden="true" />
          <input key={month} type="file" aria-label="Chọn tệp phân ca" aria-describedby="shift-file-constraint" accept=".xlsx" disabled={pending} onChange={(event) => {
            read(event.target.files?.[0]);
            event.target.value = "";
          }} />
        </label>
      </div>
      {error && <StateBlock tone="error" title="Chưa nhập được phân ca">{error}</StateBlock>}
      {review && <div className={styles.preview} role="status">
        <strong>{review.title}</strong>
        <p>{review.config.rows.length} dòng có ca trong {review.dayCount} ngày{review.newHours > 0 && ` · ${review.newHours} khung giờ lưu động mới`}</p>
      </div>}
    </div>
    <div className={styles.formFooter}>
      <Button variant="primary" type="button" disabled={pending || !review} onClick={save}>Tạo phiếu từ tệp</Button>
      <Link href={SHIFT_PLANS_PATH} className="secondary-button">Hủy bỏ</Link>
    </div>
  </section>;
}
