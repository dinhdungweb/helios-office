"use client";

import { useEffect, useState } from "react";
import { overtimeAllowanceAction } from "@/lib/request-actions";
import { formatHours, type OvertimeAllowance } from "@/lib/request-format";
import { useRequestTargets } from "./request-creation-targets";

const periods = [
  { id: "day", label: "Giờ còn/ ngày" }, { id: "week", label: "Giờ còn/ tuần" },
  { id: "month", label: "Giờ còn/ tháng" }, { id: "year", label: "Giờ còn/ năm" }
] as const;

export function RequestOvertimeAllowance({ date, inline = false }: { date: string; inline?: boolean }) {
  const targets = useRequestTargets();
  const employeeId = targets?.selected.length === 1 ? targets.selected[0].id : undefined;
  const key = date && (!targets || employeeId) ? `${date}:${employeeId ?? "self"}` : "";
  const [result, setResult] = useState<{ key: string; remaining: OvertimeAllowance } | null>(null);
  useEffect(() => {
    if (!key) return;
    let active = true;
    const wait = window.setTimeout(async () => {
      const response = await overtimeAllowanceAction(date, employeeId);
      if (active && response.ok) setResult({ key, remaining: response.data });
    }, 180);
    return () => { active = false; window.clearTimeout(wait); };
  }, [date, employeeId, key]);
  if (inline) return <div className="request-overtime-limits-inline" aria-label="Giờ làm thêm còn lại">{periods.map(({id, label}) => {
    const minutes = result?.key === key ? result.remaining[id] : undefined;
    return <label key={id} className="leave-field leave-field--readonly"><span>{label}</span><input readOnly value={minutes === undefined ? "—" : String(Math.round(minutes / 60 * 100) / 100)} title={minutes === undefined ? "Chưa cấu hình hạn mức" : `${formatHours(Math.round(minutes / 60 * 100) / 100)} còn lại`} /></label>;
  })}</div>;
  if (!result || result.key !== key || !Object.keys(result.remaining).length) return null;
  return (
    <dl className="request-overtime-allowance" aria-label="Giờ làm thêm còn lại">
      {periods.flatMap(({ id, label }) => {
        const minutes = result.remaining[id];
        return minutes === undefined ? [] : [
          <div key={id}><dt>{label}</dt><dd>{formatHours(Math.round(minutes / 60 * 100) / 100)}</dd></div>
        ];
      })}
    </dl>
  );
}
