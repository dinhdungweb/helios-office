"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { AssignmentMultiSelect } from "@/components/hcns/assignment-multi-select";
import {
  saveCompensationSettings,
  type SettingsData,
  type Rule,
  type FundSettings,
} from "@/lib/compensatory-actions";
import { FormSelect, FormSwitch } from "@/components/ui/form-controls";
import { Plus, X } from "@/lib/icons";
import s from "./days-off.module.css";
import f from "./days-off-form.module.css";

const expiry = [
  { value: "never", label: "Không hết hạn" },
  { value: "month", label: "Hết hạn trong tháng" },
  { value: "year", label: "Ngày cuối cùng trong năm" },
  ...[1, 2, 3, 6, 12].map((n) => ({ value: "after-" + n, label: n + " tháng" })),
  ...Array.from({ length: 12 }, (_, i) => ({ value: "next-" + (i + 1), label: "Tháng " + (i + 1) + " năm sau" })),
];
const levels = ["all", "company", "branch", "department"].map((value, i) => ({
  value,
  label: ["Quản lý tất cả", "Quản lý công ty", "Quản lý chi nhánh", "Quản lý phòng ban"][i],
}));
const targets = [
  ["departmentIds", "departments", "Phòng ban"],
  ["positionIds", "positions", "Vị trí"],
  ["jobTitleIds", "titles", "Chức vụ"],
  ["levelIds", "levels", "Cấp bậc"],
] as const;
function choices(items: SettingsData["types"]) {
  return items.map(({ id, name }) => ({ value: id, label: name }));
}
function Setting({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  return (
    <div className={f.setting}>
      <div>
        <strong>{title}</strong>
        {help && <em>{help}</em>}
      </div>
      <div>{children}</div>
    </div>
  );
}
function Select({
  label,
  value,
  options,
  change,
}: {
  label: string;
  value: string;
  options: { label: string; value: string }[];
  change: (value: string) => void;
}) {
  return (
    <FormSelect
      floating
      ariaLabel={label}
      menuLabel={label}
      placeholder={label}
      value={value}
      options={options}
      onValueChange={change}
    />
  );
}
export function CompensationSettings({ data }: { data: SettingsData }) {
  const router = useRouter();
  const [cfg, setCfg] = useState(data.settings),
    [index, setIndex] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const rule = cfg.rules[index];
  const patch = (values: Partial<FundSettings>) => setCfg({ ...cfg, ...values });
  const edit = (values: Partial<Rule>) =>
    patch({ rules: cfg.rules.map((r, i) => (i === index ? { ...r, ...values } : r)) });
  const path = "/user/attendance/compensatory";
  const numeric = (label: string, n: number, set: (v: number) => void, min: number, max: number, step = 1) => (
    <input
      className={f.input}
      type="number"
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={n || (min ? "" : 0)}
      required
      onChange={(e) => set(Number(e.target.value))}
    />
  );
  return (
    <form
      className={f.config}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || !data.admin) return;
        if (cfg.enabled && !cfg.leaveTypeId) return setError("Chọn loại nghỉ dùng cho quỹ nghỉ bù.");
        const invalid = cfg.rules.findIndex((r) => !(r.ratio > 0) || (r.advance && !r.maxHours));
        if (invalid >= 0) {
          setIndex(invalid);
          return setError("Kiểm tra tỷ lệ chuyển đổi và hạn mức ứng tại Cài đặt " + (invalid + 1));
        }
        setBusy(true);
        setError("");
        try {
          const result = await saveCompensationSettings(cfg);
          if (!result.ok) return setError(result.error);
          router.push(path);
        } catch {
          setError("Không thể lưu cài đặt nghỉ bù.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset disabled={busy || !data.admin}>
        <h3>CÀI ĐẶT NGHỈ BÙ</h3>
        <Setting title="Cho phép nghỉ bù" help="Quy đổi thời gian làm thêm thành thời gian nghỉ bù.">
          <FormSwitch
            aria-label="Cho phép nghỉ bù"
            label=""
            checked={cfg.enabled}
            onChange={(e) => patch({ enabled: e.target.checked })}
          />
        </Setting>
        {cfg.enabled && (
          <>
            <details open={!cfg.leaveTypeId}>
              <summary>Quỹ nghỉ bù</summary>
              <Setting title="Loại nghỉ">
                <Select
                  label="Loại nghỉ"
                  value={cfg.leaveTypeId}
                  options={choices(data.types)}
                  change={(leaveTypeId) => patch({ leaveTypeId })}
                />
              </Setting>
              <Setting title="Số phút một ngày công">
                {numeric(
                  "Số phút một ngày công",
                  cfg.minutesPerDay,
                  (minutesPerDay) => patch({ minutesPerDay }),
                  1,
                  1440,
                )}
              </Setting>
            </details>
            <h3>CHỐT QUỸ NGHỈ BÙ</h3>
            <Setting
              title="Người được phép chốt quỹ nghỉ bù"
              help="Áp dụng cho cả chốt và hoàn chốt trong phạm vi quản lý."
            >
              <Select
                label="Người được phép chốt quỹ nghỉ bù"
                options={levels}
                value={cfg.minimum}
                change={(minimum) => patch({ minimum })}
              />
            </Setting>
            <Setting title="Hình thức chốt quỹ nghỉ bù">
              <Select
                label="Hình thức chốt quỹ nghỉ bù"
                options={[
                  { value: "manual", label: "Thủ công" },
                  { value: "auto", label: "Tự động" },
                ]}
                value={cfg.automatic ? "auto" : "manual"}
                change={(v) => patch({ automatic: v === "auto" })}
              />
            </Setting>
            {cfg.automatic && (
              <Setting title="Tự động chốt sau bao nhiêu ngày" help="Ví dụ, nhập 5 để chốt vào ngày 5 của tháng sau.">
                {numeric("Tự động chốt sau bao nhiêu ngày", cfg.delay, (delay) => patch({ delay }), 0, 31)}
              </Setting>
            )}
            <div className={f.tabs} role="tablist">
              {cfg.rules.map((_, i) => (
                <div key={i} className={index === i ? f.current : ""}>
                  <button type="button" role="tab" aria-selected={i === index} onClick={() => setIndex(i)}>
                    Cài đặt {i + 1}
                  </button>
                  {cfg.rules.length > 1 && (
                    <button
                      type="button"
                      aria-label={"Xóa cài đặt " + (i + 1)}
                      onClick={() => {
                        patch({ rules: cfg.rules.filter((_, k) => k !== i) });
                        setIndex(i < index ? index - 1 : Math.min(index, cfg.rules.length - 2));
                      }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                aria-label="Thêm cài đặt"
                disabled={cfg.rules.length >= 50}
                onClick={() => {
                  setIndex(cfg.rules.length);
                  patch({
                    rules: [
                      ...cfg.rules,
                      {
                        departmentIds: [],
                        positionIds: [],
                        jobTitleIds: [],
                        levelIds: [],
                        ratio: 0,
                        expiry: "never",
                        advance: false,
                        maxHours: 0,
                      },
                    ],
                  });
                }}
              >
                <Plus size={16} />
              </button>
            </div>
            <details open>
              <summary>Đối tượng áp dụng</summary>
              {targets.map(([key, source, label]) => (
                <Setting key={key} title={label + " áp dụng"}>
                  <AssignmentMultiSelect
                    label={"Tất cả " + label.toLowerCase()}
                    options={choices(data[source])}
                    value={rule[key]}
                    onChange={(ids) => edit({ [key]: ids })}
                  />
                </Setting>
              ))}
            </details>
            <details open>
              <summary>Cài đặt khác</summary>
              <Setting
                title="Tỷ lệ chuyển đổi thời gian làm thêm và thời gian nghỉ bù"
                help="Ví dụ, tỷ lệ 1,5 quy đổi 1 giờ làm thêm thành 1 giờ 30 phút nghỉ bù."
              >
                {numeric("Tỷ lệ chuyển đổi", rule.ratio, (ratio) => edit({ ratio }), 0.0001, 100, 0.0001)}
              </Setting>
              <Setting title="Thời gian hết hạn">
                <Select
                  label="Thời gian hết hạn"
                  value={rule.expiry}
                  options={expiry}
                  change={(v) => edit({ expiry: v })}
                />
              </Setting>
              <Setting title="Ứng trước nghỉ bù">
                <FormSwitch
                  aria-label="Ứng trước nghỉ bù"
                  label=""
                  checked={rule.advance}
                  onChange={(e) => edit({ advance: e.target.checked })}
                />
              </Setting>
              {rule.advance && (
                <Setting title="Số giờ nghỉ bù tối đa được ứng">
                  {numeric(
                    "Số giờ nghỉ bù tối đa được ứng",
                    rule.maxHours,
                    (maxHours) => edit({ maxHours }),
                    0,
                    9999,
                    0.01,
                  )}
                </Setting>
              )}
            </details>
          </>
        )}
      </fieldset>
      <footer className={s.footer}>
        {data.admin && (
          <button type="submit" disabled={busy}>
            CẬP NHẬT
          </button>
        )}
        <Link href={path}>HỦY BỎ</Link>
        {error && (
          <span role="alert" className={s.error}>
            {error}
          </span>
        )}
      </footer>
    </form>
  );
}
