"use client";
import { useEffect, useState } from "react";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { IconButton, FormInput } from "@/components/ui/primitives";
import { Plus, X } from "@/lib/icons";
import { formatDay } from "@/lib/employee-records";
import type { WorkHistoryEntry } from "@/lib/work-history";
import { workChoices } from "@/lib/resume-actions";
import css from "./resume.module.css";

const labels = {
  date: "Từ ngày",
  status: "Trạng thái công việc",
  department: "Phòng ban",
  position: "Vị trí công việc",
  title: "Chức vụ",
  level: "Cấp bậc",
  mode: "Hình thức làm việc",
  reason: "Lý do nghỉ",
};
const keys = Object.keys(labels) as Array<keyof typeof labels>;
export type WorkRow = Record<keyof typeof labels, string> & { id: string };
export const workRow = (id: string, department: string, position: string): WorkRow => ({
  id,
  date: "",
  status: "",
  department,
  position: position === "--" ? "" : position,
  title: "",
  level: "",
  mode: "",
  reason: "",
});
export function workPayload(row: WorkRow) {
  const title = [row.status, row.department, row.position].join(" - ");
  const note = keys
    .slice(4)
    .filter((k) => row[k])
    .map((k) => labels[k] + ": " + row[k])
    .join("\n");
  const details = Object.fromEntries(keys.slice(1).map((key) => [key, row[key].trim()]));
  return { title, note, effectiveDate: row.date, details };
}
function PreviousWork({ entry }: { entry: WorkHistoryEntry }) {
  const manual = entry.after?.manualWork;
  if (!manual || typeof manual !== "object")
    return (
      <p>
        {formatDay(entry.effectiveDate)} · {entry.title}
      </p>
    );
  return (
    <div className={css.work}>
      {keys.map((k) => {
        const value = k === "date" ? formatDay(entry.effectiveDate) : (manual as Record<string, unknown>)[k];
        return (
          <div key={k}>
            <FormInput
              disabled
              aria-label={labels[k] + " đã lưu"}
              value={typeof value === "string" ? value : ""}
            />
          </div>
        );
      })}
    </div>
  );
}
export function WorkRows({
  employeeId,
  rows,
  change,
  department,
  position,
}: {
  employeeId: string;
  rows: WorkRow[];
  change: (rows: WorkRow[]) => void;
  department: string;
  position: string;
}) {
  const [options, setOptions] = useState<Partial<Record<keyof typeof labels, string[]>>>({});
  const [history, setHistory] = useState<WorkHistoryEntry[] | null>();
  useEffect(() => {
    let active = true;
    void workChoices(employeeId)
      .then((data) => {
        if (active) {
          setHistory(data.history);
          setOptions(data.options);
        }
      })
      .catch(() => {
        if (active) setHistory(null);
      });
    return () => {
      active = false;
    };
  }, [employeeId]);
  const choices = {
    ...options,
    status: options.status?.length
      ? options.status
      : [
          "Chờ nhận việc",
          "Đang làm việc",
          "Nghỉ thai sản",
          "Nghỉ không lương dài hạn",
          "Nghỉ đi nghĩa vụ quân sự",
          "Nghỉ đi học",
          "Nghỉ ốm đau",
          "Nghỉ việc",
        ],
    mode: [
      "Toàn thời gian",
      "Bán thời gian",
      "Cộng tác viên",
      "Chuyên gia",
      "Theo ca",
      "Khoán sản phẩm",
      "Khoán công việc",
    ],
  };
  return (
    <>
      <p>
        Mỗi dòng thêm một mốc vào Quá trình làm việc. Phòng ban và trạng thái hiện tại của nhân sự vẫn giữ
        nguyên.
      </p>
      <div className={css.scroller}>
        {rows.map((row) => (
          <div className={css.work} key={row.id}>
            {keys.map((k, i) => {
              const label = labels[k],
                value = row[k],
                update = (next: string) =>
                  change(
                    rows.map((item) =>
                      item === row
                        ? {
                            ...item,
                            [k]: next,
                            ...(k === "status" && next !== "Nghỉ việc" ? { reason: "" } : {}),
                          }
                        : item,
                    ),
                  );
              const values = [...new Set([value, ...(choices[k] ?? [])].filter(Boolean))];
              return (
                <div key={k} className="personnel-create-field">
                  <span>
                    {label}
                    {i < 4 ? " *" : ""}
                  </span>
                  {k === "date" ? (
                    <FormDatePicker
                      floating
                      ariaLabel={label}
                      value={value}
                      onValueChange={update}
                      placeholder="dd/mm/yyyy"
                    />
                  ) : !choices[k]?.length ? (
                    <FormInput
                      aria-label={label}
                      value={value}
                      onChange={(e) => update(e.target.value)}
                      maxLength={250}
                      disabled={k === "reason" && row.status !== "Nghỉ việc"}
                    />
                  ) : (
                    <FormSelect
                      floating
                      disabled={k === "reason" && row.status !== "Nghỉ việc"}
                      menuLabel={label}
                      ariaLabel={label}
                      placeholder={"Chọn " + label.toLowerCase()}
                      options={values.map((v) => ({ value: v, label: v }))}
                      value={value}
                      onValueChange={update}
                    />
                  )}
                </div>
              );
            })}
            {rows.length > 1 && (
              <IconButton label="Xóa dòng" onClick={() => change(rows.filter((item) => item !== row))}>
                <X size={16} />
              </IconButton>
            )}
          </div>
        ))}
        {history === null && <p role="alert">Không tải được các mốc cũ.</p>}
        {history?.map((entry) => (
          <PreviousWork entry={entry} key={entry.id} />
        ))}
      </div>
      <IconButton
        label="Thêm mốc công việc"
        onClick={() => change([...rows, workRow(crypto.randomUUID(), department, position)])}
      >
        <Plus size={16} />
      </IconButton>
    </>
  );
}
