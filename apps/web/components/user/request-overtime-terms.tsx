"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { requestSettingsAction } from "@/lib/request-actions";
import type { OvertimeCompensationPolicy } from "@/lib/request-format";
import { RequestSelectField } from "./request-fields";

type Terms = { compensationMode: "work" | "leave"; attendanceCloseRequested: boolean };

export function RequestOvertimeTerms({ value, onChange, fixedPunches = false, inline = false, closeLabel = "Chốt" }: { value: Terms; onChange: (value: Terms) => void; inline?: boolean; fixedPunches?: boolean; closeLabel?: string }) {
  const [settings, setSettings] = useState<{ policy: OvertimeCompensationPolicy | null; canManage: boolean }>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    requestSettingsAction().then((result) => {
      if (!active) return;
      if (result.ok) setSettings(result.data);
      else setError(result.error);
    });
    return () => { active = false; };
  }, []);
  const modes = [{ value: "work", label: "Tính công" }];
  if (settings?.policy || value.compensationMode === "leave") modes.push({ value: "leave", label: "Nghỉ bù" });

  return (
    <div className={inline ? "request-overtime-terms-inline" : "leave-create-section leave-create-section--compact"}>
      <div className={inline ? "request-overtime-terms-fields" : "leave-create-grid leave-create-grid--pair"}>
        <RequestSelectField label="Kiểu" required={inline} value={value.compensationMode} options={modes} placeholder="Chọn cách tính" outlined onValueChange={(mode) =>
          onChange({ ...value, compensationMode: mode === "leave" ? "leave" : "work" })
        } />
        <RequestSelectField label={closeLabel} required={closeLabel === "Yêu cầu chốt"} disabled={fixedPunches} value={value.attendanceCloseRequested ? "yes" : "no"} placeholder="Chọn yêu cầu chốt" outlined
          options={[{ value: "no", label: "Không" }, { value: "yes", label: "Có" }]}
          onValueChange={(next) => onChange({ ...value, attendanceCloseRequested: next === "yes" })}
        />
      </div>
      {value.compensationMode === "leave" && settings?.policy && <p className="request-limit-note">{settings.policy.minutesPerDay} phút làm thêm tương ứng một ngày nghỉ bù.</p>}
      {value.attendanceCloseRequested && <p className="request-limit-note">Yêu cầu được ghi trên đơn để người phụ trách chấm công xử lý.</p>}
      {!inline && settings?.canManage && <Link className="request-settings-link" href={{ pathname: "/user/requests/settings/general" }}>Cấu hình làm thêm</Link>}
      {error && <p role="alert" className="leave-preview-error">{error}</p>}
    </div>
  );
}
