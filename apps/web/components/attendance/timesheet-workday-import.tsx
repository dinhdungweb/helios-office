"use client";
// AT-40 "Import công ngày" (1Office Chấm công → Import): instructions, the template, one file, then
// the job is checked and written. Each value becomes an HR manual change of that day.
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { commitImportAction, downloadImportTemplateAction, getImportAction, startImportAction, type ImportJobView } from "@/lib/import-export-actions";
import css from "./timesheet-workday-import.module.css";

const TYPE = "attendance-workdays";

export function TimesheetWorkdayImport({ month }: { month: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [issues, setIssues] = useState<ImportJobView["errors"]>([]);
  const [done, setDone] = useState<Record<string, number> | null>(null);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const back = `/user/attendance/timesheet?month=${month}` as const;

  const poll = async (id: string, status: ImportJobView["status"]) => {
    for (let i = 0; i < 180 && active.current; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const result = await getImportAction(id);
      if (!result.ok) throw new Error(result.error);
      if (result.data.status !== status) return result.data;
    }
    throw new Error("Xử lý lâu hơn dự kiến. Mở lại bảng chấm công sau ít phút để xem kết quả.");
  };

  const template = async () => {
    setError("");
    const result = await downloadImportTemplateAction(TYPE);
    if (!result.ok) { setError(result.error); return; }
    const bytes = Uint8Array.from(atob(result.data.base64), (char) => char.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = "mau-import-cong-ngay.xlsx"; anchor.click();
    URL.revokeObjectURL(url);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true); setError(""); setIssues([]); setDone(null);
    try {
      const started = await startImportAction(TYPE, new FormData(event.currentTarget));
      if (!started.ok) throw new Error(started.error);
      const checked = started.data.status === "validating" ? await poll(started.data.id, "validating") : started.data;
      if (checked.status !== "validated") {
        setIssues(checked.errors);
        throw new Error(checked.error ?? "File có dữ liệu chưa hợp lệ, chưa có gì được ghi.");
      }
      const saved = await commitImportAction(checked.id, false);
      if (!saved.ok) throw new Error(saved.error);
      const result = saved.data.status === "committing" ? await poll(saved.data.id, "committing") : saved.data;
      if (result.status !== "committed") throw new Error(result.error ?? "Không ghi được công ngày.");
      setDone(result.result ?? {});
      router.refresh();
    } catch (caught) {
      if (active.current) setError(caught instanceof Error ? caught.message : "Không import được công ngày.");
    } finally {
      if (active.current) setBusy(false);
    }
  };

  return <form className={css.page} onSubmit={submit}>
    <div className={css.body}>
      <p className={css.lead}>Hệ thống sẽ bắt đầu import từ dòng thứ 3. Các cột import của file excel bao gồm:</p>
      <p>Cột A: Số thứ tự của công import</p>
      <p>Cột B: Mã nhân sự cần import công ngày</p>
      <p>Cột C: Họ và tên nhân sự</p>
      <p>Cột D: Phòng ban nhân sự</p>
      <p>Cột E: Tháng của công (MM/YYYY)</p>
      <p>Cột F đến cột AJ: Công làm việc tương ứng của từng ngày 1 đến 31</p>
      <p>Bạn có thể tải file mẫu <button type="button" className={css.link} onClick={template}>tại đây</button></p>
      <p className={css.lead}>Những lưu ý khi import:</p>
      <p>1. Mã nhân sự là cột bắt buộc nhập, và phải tồn tại trong hệ thống, trong phạm vi bạn được sửa chấm công.</p>
      <p>2. Công của từng ngày làm việc chỉ được phép nhập số (0 đến 3), ký hiệu x hoặc bỏ trống. Trong đó:</p>
      <p>+ Nếu nhập số, hệ thống sẽ cập nhật số công ngày hôm đó tương ứng với số bạn nhập</p>
      <p>+ Nếu điền x, hệ thống sẽ hiểu ngày hôm đó nhân sự nghỉ không lý do</p>
      <p>+ Nếu để trống, hệ thống sẽ bỏ qua mà không cập nhật công của ngày hôm đó. Công ngày hôm đó vẫn giữ nguyên giá trị ở bảng chấm công.</p>
      <p>3. Công import được ghi như HR sửa tay: ô hiện dấu sửa tay, có thể “Bỏ sửa tay” từng ngày. Tháng đã chốt không import được.</p>
      <label className={css.file}><span>Đính kèm file excel .xlsx</span><input type="file" name="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required disabled={busy} /></label>
      {error ? <p className={css.error} role="alert">{error}</p> : null}
      {issues.length ? <ul className={css.issues}>{issues.slice(0, 50).map((issue, index) => <li key={index}>Dòng {issue.row}: {issue.message}</li>)}</ul> : null}
      {done ? <p className={css.done} role="status">Đã import {done.days ?? 0} ngày công của {done.people ?? 0} nhân sự; bảng chấm công đang được tính lại.</p> : null}
    </div>
    <footer className={css.footer}>
      <button type="submit" className={css.submit} disabled={busy}>{busy ? "ĐANG XỬ LÝ..." : "CẬP NHẬT"}</button>
      <Link className={css.cancel} href={back}>HỦY BỎ</Link>
    </footer>
  </form>;
}
