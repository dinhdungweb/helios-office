"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { OvertimeCompensationPolicy } from "@/lib/request-format";
import { saveCompensationPolicyAction } from "@/lib/request-actions";
import { FormSelect } from "@/components/ui/form-controls";
import s from "./days-off.module.css";

export function CompensationSettings({
  initial,
  canManage,
  types,
}: {
  initial: OvertimeCompensationPolicy | null;
  canManage: boolean;
  types: { label: string; value: string }[];
}) {
  const [enabled, setEnabled] = useState(!!initial),
    [leaveTypeId, setType] = useState(initial?.leaveTypeId ?? "");
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <div className={s.panel}>
      <form
        className={s.form}
        onSubmit={async (event) => {
          event.preventDefault();
          if (!canManage || busy) return;
          if (enabled && !leaveTypeId) return setError("Chọn quỹ nghỉ bù.");
          const minutesPerDay = Number(new FormData(event.currentTarget).get("minutes"));
          setBusy(true);
          try {
            const result = await saveCompensationPolicyAction(enabled ? { leaveTypeId, minutesPerDay } : null);
            if (!result.ok) return setError(result.error);
            router.push("/user/attendance/compensatory");
          } catch {
            setError("Không lưu được cấu hình.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <h3>CÀI ĐẶT NGHỈ BÙ</h3>
        <div>
          <input
            type="checkbox"
            id="enable-compensation"
            checked={enabled}
            disabled={!canManage}
            onChange={(e) => setEnabled(e.target.checked)}
          />{" "}
          <label style={{ display: "inline" }} htmlFor="enable-compensation">
            Cho phép nghỉ bù
          </label>
        </div>
        <span className={s.small}>
          Khi bật, nhân sự có thể chọn nghỉ bù trong đơn làm thêm và tăng ca. Số giờ được duyệt sẽ được cộng vào quỹ
          đã chọn.
        </span>
        {enabled && (
          <>
            <h3>CHỐT QUỸ NGHỈ BÙ</h3>
            <dl className={s.details}>
              <div>
                <dt>Người được phép chốt quỹ nghỉ bù</dt>
                <dd>Quản lý tất cả</dd>
              </div>
              <div>
                <dt>Hình thức chốt quỹ nghỉ bù</dt>
                <dd>Thủ công</dd>
              </div>
            </dl>
            <h3>Cài đặt khác</h3>
            <div className={s.fields}>
              <div className={s.field}>
                <span className={s.small}>Quỹ nghỉ bù</span>
                <FormSelect
                  floating
                  registeredOnly
                  ariaLabel="Quỹ nghỉ bù"
                  menuLabel="Quỹ nghỉ bù"
                  placeholder="Chọn loại nghỉ"
                  value={leaveTypeId}
                  options={types}
                  onValueChange={setType}
                  disabled={!canManage}
                />
              </div>
              <label>
                Số phút làm thêm để được một ngày nghỉ bù
                <input
                  type="number"
                  name="minutes"
                  min={1}
                  max={1440}
                  required
                  defaultValue={initial?.minutesPerDay ?? ""}
                  disabled={!canManage}
                />
              </label>
            </div>
          </>
        )}
        {error && (
          <span role="alert" className={s.error}>
            {error}
          </span>
        )}
        <footer className={s.footer}>
          {canManage && (
            <button type="submit" disabled={busy}>
              CẬP NHẬT
            </button>
          )}
          <Link href="/user/attendance/compensatory">{canManage ? "HỦY BỎ" : "Quay lại"}</Link>
        </footer>
      </form>
    </div>
  );
}
