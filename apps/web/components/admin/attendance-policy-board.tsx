"use client";

import { GpsExceptions } from "@/components/attendance/location-picker";
import { FormTimePicker } from "@/components/ui/form-time-picker";
import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { bindAssignmentPickerDismissal } from "@/components/hcns/assignment-picker-dismissal";
import { X } from "@/lib/icons";
import { FormSwitch, useFloatingMenu } from "@/components/ui/form-controls";
import { useAttendanceToolsMenu } from "@/components/attendance/attendance-tools-menu";
import { StateBlock } from "@/components/ui/primitives";
import { updateCheckInPolicyAction } from "@/lib/device-auth-actions";
import type { CheckInPolicy } from "@/lib/device-auth-api";
import { runMissingPunchReminderAction, updateAttendancePolicyAction } from "@/lib/shift-actions";
import type { AttendancePolicy, ReminderRun, ShiftSettingsData } from "@/lib/shift-format";

const WEEKDAYS = [
  { value: 1, label: "T2" },
  { value: 2, label: "T3" },
  { value: 3, label: "T4" },
  { value: 4, label: "T5" },
  { value: 5, label: "T6" },
  { value: 6, label: "T7" },
  { value: 7, label: "CN" }
];

function Row({ children, hint, label }: { children: ReactNode; hint?: string; label: string }) {
  return (
    <div className="system-settings-row">
      <div>
        <span className="system-settings-label">{label}</span>
        {hint ? <p>{hint}</p> : null}
      </div>
      {children}
    </div>
  );
}

// 1Office's "Chấm công GPS" / "Chấm công Wifi" blocks: each method is turned on and ruled on its own.
const METHOD = {
  gps: {
    title: "Chấm công theo định vị GPS",
    on: "requireGpsForAttendance",
    hint: "Chấm trên web / app khi ở trong phạm vi một điểm GPS (Cài đặt chung → Chấm công GPS/Wifi).",
    place: "vị trí được phép"
  },
  wifi: {
    title: "Chấm công theo địa chỉ Wifi",
    on: "requireWifiForOffice",
    hint: "Chấm khi ở trong mạng văn phòng: wifi trên app, dải IP trên trình duyệt. Bật cả GPS và Wifi thì đạt một trong hai là được.",
    place: "địa chỉ wifi được phép"
  }
} as const;

function CheckInMethodCard({ method, onChange, rules }: { method: "gps" | "wifi"; onChange: (rules: CheckInPolicy) => void; rules: CheckInPolicy }) {
  const info = METHOD[method];
  const on = rules[info.on];
  const option = (key: "AllowWithoutShift" | "RequireApprovedDevice" | "RequirePhoto" | "CheckEntities", label: string, hint?: string) => {
    const field = `${method}${key}` as const;
    return (
      <Row label={label} hint={hint}>
        <FormSwitch
          checked={rules[field]}
          className="system-settings-switch"
          disabled={!on}
          label={<span className="sr-only">{`${info.title}: ${label}`}</span>}
          onChange={(event) => onChange({ ...rules, [field]: event.target.checked })}
        />
      </Row>
    );
  };
  return (
    <section className="system-settings-card" aria-labelledby={`policy-check-in-${method}`}>
      <header><h2 id={`policy-check-in-${method}`}>{info.title}</h2></header>
      <Row label={method==="gps" ? "Sử dụng GPS" : "Sử dụng địa chỉ Wifi"} hint={info.hint}>
        <FormSwitch checked={on} className="system-settings-switch" label={<span className="sr-only">{info.title}</span>} onChange={(event) => onChange({ ...rules, [info.on]: event.target.checked })} />
      </Row>
      <Row label="Chấm công GPS/Wifi"><a className="text-button" href={`/user/attendance/settings/locations?tab=${method}`}>Chấm công GPS/Wifi</a></Row>
      {option("AllowWithoutShift", method==="gps" ? "Cho phép chấm GPS tại các địa điểm được phép mà chưa có phân ca hoặc đơn làm thêm" : "Cho phép chấm Wifi khi chưa có phân ca hoặc đơn làm thêm",
        method==="gps" ? "Khi không có ca hoặc đơn làm thêm, chỉ nhận điểm GPS đã chọn trong hồ sơ nhân sự." : "Cho phép chấm tại mạng hợp lệ ngay cả khi chưa có ca hoặc đơn làm thêm.")}
      {option("RequireApprovedDevice", "Không cho chấm công trên thiết bị chưa xác thực", "Nhân viên phải đăng ký thiết bị và được duyệt ở Xác thực thiết bị.")}
      {method==="gps" && on && rules.gpsRequireApprovedDevice ? <Row label="Danh sách nhân sự không cần xác thực thiết bị" hint="Nhân sự hoặc phòng ban đã chọn được miễn xác thực khi chấm GPS. Để trống để yêu cầu tất cả xác thực thiết bị.">
        <GpsExceptions value={{employeeIds:rules.gpsExemptEmployeeIds??[],departmentIds:rules.gpsExemptDepartmentIds??[]}} onChange={next=>onChange({...rules,gpsExemptEmployeeIds:next.employeeIds,gpsExemptDepartmentIds:next.departmentIds})}/>
      </Row>:null}
      {option("RequirePhoto", "Bắt buộc chụp ảnh khi chấm công")}
      {option("CheckEntities", `Kiểm tra quyền chấm công ${method==="gps"?"GPS":"WIFI"} theo đối tượng áp dụng`, "Khi có ca, chỉ nhận điểm gắn với ca hoặc đơn làm thêm đã duyệt trong khung giờ. Khi bật, điểm còn phải áp dụng cho nhân sự hoặc phòng ban.")}
    </section>
  );
}

function Choice<T extends string | number>({
  label,
  onChange,
  options,
  value
}: {
  label: string;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: string }>;
  value: T;
}) {
  return (
    <div className="system-settings-select-wrap">
      <select aria-label={label} value={String(value)} onChange={(event) => onChange(options.find((option) => String(option.value) === event.target.value)!.value)}>
        {options.map((option) => (
          <option key={String(option.value)} value={String(option.value)}>{option.label}</option>
        ))}
      </select>
    </div>
  );
}

// Empty means "no limit" (null).
function OptionalDays({ label, max, onChange, value }: { label: string; max: number; onChange: (value: number | null) => void; value: number | null }) {
  // 1Office: an empty box with "Ngày" inside it; empty means no limit.
  return (
    <span className="policy-optional-days">
      <input
        aria-label={label}
        className="system-settings-number-input"
        max={max}
        min={0}
        type="number"
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value === "" ? null : Math.min(max, Math.max(0, Math.round(Number(event.target.value) || 0))))}
      />
      <span aria-hidden="true">Ngày</span>
    </span>
  );
}

// 1Office "Tách dòng chấm công của nhân sự": a tag box; the list opens below it.
const SPLIT_OPTIONS: Array<{ value: AttendancePolicy["timesheetSplit"][number]; label: string }> = [
  { value: "none", label: "Không tách dòng" },
  { value: "standard", label: "Theo công chuẩn" },
  { value: "department_position", label: "Theo vị trí, phòng ban" },
  { value: "position_salary", label: "Theo lương vị trí" },
  { value: "salary", label: "Lương phụ cấp" },
  { value: "contract", label: "Theo hợp đồng lao động" },
  { value: "job_standard", label: "Thay đổi chức vụ và công chuẩn" },
  { value: "level", label: "Theo cấp bậc" },
  { value: "work_form", label: "Theo hình thức làm việc" },
  { value: "shift_type", label: "Theo loại ca" }
];

type PolicySplits = AttendancePolicy["timesheetSplit"];
function PolicySplitPicker({value,onChange}:{value:PolicySplits;onChange:(next:PolicySplits)=>void}){
  const label="Tách dòng chấm công của nhân sự";
  const [open,setOpen]=useState(false);
  const anchor=useRef<HTMLDivElement>(null),menu=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
  useFloatingMenu(open,anchor,menu,280,430);
  useEffect(()=>{
    if(open&&anchor.current)return bindAssignmentPickerDismissal(document,anchor.current,()=>setOpen(false),()=>trigger.current?.focus());
  },[open]);
  const toggle=(key:PolicySplits[number])=>{
    const keys=new Set(value);
    if(keys.has(key))keys.delete(key);else keys.add(key);
    onChange(SPLIT_OPTIONS.map(option=>option.value).filter(v=>keys.has(v)));
  };
  return <div className="policy-split" ref={anchor}>
    <div className="policy-split-field">
      <button type="button" ref={trigger} aria-label={label} aria-expanded={open} className="policy-split-open"
        onClick={()=>setOpen(!open)}>{value.length===0?"Không tách dòng":null}</button>
      {SPLIT_OPTIONS.filter(o=>value.includes(o.value)).map(o=>
        <span className="policy-split-tag" key={o.value}>{o.label}
          <button type="button" aria-label={"Bỏ "+o.label} onClick={()=>{toggle(o.value);trigger.current?.focus();}}><X size={12}/></button>
        </span>)}
      {value.length>0&&<button className="policy-split-clear" type="button" aria-label="Xóa hết"
        onClick={()=>{onChange([]);trigger.current?.focus();}}><X size={14}/></button>}
    </div>
    {open&&<div ref={menu} className="policy-split-menu" role="group" aria-label={label}>
      {SPLIT_OPTIONS.map(option=><button key={option.value} type="button" aria-pressed={value.includes(option.value)}
        onClick={()=>toggle(option.value)}>{option.label}</button>)}
    </div>}
  </div>;
}

function MultiChoice<T extends string>({ emptyLabel, label, onChange, options, value }: {
  emptyLabel: string;
  label: string;
  onChange: (value: T[]) => void;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T[];
}) {
  const { ref } = useAttendanceToolsMenu();
  const toggle = (option: T) => onChange(value.includes(option) ? value.filter((item) => item !== option) : [...value, option]);
  return (
    <details className="policy-multi" ref={ref}>
      <summary aria-label={label}>
        {value.length ? options.filter((option) => value.includes(option.value)).map((option) => (
          <span className="policy-chip" key={option.value}>
            {option.label}
            <button aria-label={`Bỏ ${option.label}`} type="button" onClick={(event) => { event.preventDefault(); toggle(option.value); }}>×</button>
          </span>
        )) : <span className="policy-multi-empty">{emptyLabel}</span>}
      </summary>
      <div className="policy-multi-menu" role="group" aria-label={label}>
        <button className={value.length === 0 ? "is-selected" : undefined} type="button" onClick={() => onChange([])}>{emptyLabel}</button>
        {options.map((option) => (
          <label key={option.value}><input checked={value.includes(option.value)} type="checkbox" onChange={() => toggle(option.value)} />{option.label}</label>
        ))}
      </div>
    </details>
  );
}

// AT-48: 1Office "Quyền được tạo mới Quản lý ngày nghỉ".
const HOLIDAY_CREATE_OPTIONS = [
  { value: "all", label: "Quản lý tất cả" },
  { value: "company", label: "Quản lý công ty" },
  { value: "branch", label: "Quản lý chi nhánh" },
  { value: "department", label: "Quản lý phòng ban" }
] as const;

function NumberInput({ label, max, min, onChange, value }: { label: string; max: number; min: number; onChange: (value: number) => void; value: number }) {
  return (
    <input
      aria-label={label}
      className="system-settings-number-input"
      max={max}
      min={min}
      type="number"
      value={value}
      onChange={(event) => onChange(Math.min(max, Math.max(min, Number(event.target.value) || 0)))}
    />
  );
}

function vnDateTime(value: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(value));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("hour")}:${get("minute")} ${get("day")}/${get("month")}`;
}

// AT-23: the last reminder passes and a button to send yesterday's reminders now.
function ReminderStatus({ runs }: { runs: ReminderRun[] }) {
  const router = useRouter();
  const [isSending, setIsSending] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const last = runs[0];

  const sendNow = async () => {
    setMessage(null);
    setIsSending(true);
    const result = await runMissingPunchReminderAction();
    setIsSending(false);
    if (!result.ok) {
      setMessage({ text: result.error, error: true });
      return;
    }
    const day = result.data.workDate.split("-").reverse().slice(0, 2).join("/");
    setMessage({
      text: result.data.skipped === "locked" ? `Kỳ công của ngày ${day} đã chốt, không gửi nhắc.` : result.data.notified ? `Đã nhắc ${result.data.notified} người quên chấm ngày ${day}.` : `Ngày ${day} không ai quên chấm.`,
      error: false
    });
    router.refresh();
  };

  return (
    <div className="system-settings-row reminder-status">
      <div>
        <span className="system-settings-label">Lần nhắc gần nhất</span>
        <p>
          {last
            ? last.error
              ? `Ngày ${last.workDate.split("-").reverse().slice(0, 2).join("/")}: ${last.error}`
              : `Ngày ${last.workDate.split("-").reverse().slice(0, 2).join("/")} — ${last.finishedAt ? `nhắc ${last.notified} người` : "đang gửi"} (${last.trigger === "auto" ? "tự động" : "gửi tay"} lúc ${vnDateTime(last.startedAt)})`
            : "Chưa gửi lần nào."}
        </p>
        {message ? <p className={message.error ? "reminder-status-message is-error" : "reminder-status-message"} role="status">{message.text}</p> : null}
      </div>
      <button className="secondary-button" disabled={isSending} type="button" onClick={sendNow}>
        {isSending ? "Đang gửi..." : "Gửi nhắc cho hôm qua"}
      </button>
    </div>
  );
}

// AT-06: every rule the engine uses is set here; shifts may override some of them. Defaults follow
// common Vietnamese practice and the 2019 Labour Code (docs/design/attendance-engine.md §4, §10).
export function AttendancePolicyBoard({ data, reminderRuns = [], checkIn = null }: { data: ShiftSettingsData; reminderRuns?: ReminderRun[]; checkIn?: CheckInPolicy | null }) {
  const router = useRouter();
  const [policy, setPolicy] = useState<AttendancePolicy | null>(data.source === "api" ? data.policy : null);
  const [isSaving, startSaving] = useTransition();
  const [feedback, setFeedback] = useState<{ message: string; error: boolean } | null>(null);
  // GPS / Wifi check-in rules (DV-06, AT-14) live in the device policy; 1Office shows them here.
  const [rules, setRules] = useState<CheckInPolicy | null>(checkIn);

  if (data.source === "unavailable" || !policy) {
    return (
      <StateBlock tone="error" title="Chưa kết nối được API chấm công">
        {data.source === "unavailable" ? data.error : "Không có dữ liệu chính sách."}
      </StateBlock>
    );
  }

  const set = <Key extends keyof AttendancePolicy,>(key: Key, value: AttendancePolicy[Key]) => {
    setPolicy((current) => (current ? { ...current, [key]: value } : current));
    setFeedback(null);
  };

  const toggleWeekday = (day: number) => {
    const next = policy.workWeekdays.includes(day) ? policy.workWeekdays.filter((item) => item !== day) : [...policy.workWeekdays, day];
    if (next.length > 0) set("workWeekdays", next.sort((a, b) => a - b));
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startSaving(async () => {
      if (rules && checkIn && JSON.stringify(rules) !== JSON.stringify(checkIn)) {
        const saved = await updateCheckInPolicyAction(rules);
        if (!saved.ok) {
          setFeedback({ message: saved.error, error: true });
          return;
        }
      }
      const result = await updateAttendancePolicyAction(policy);
      setFeedback(result.ok ? { message: "Đã lưu. Nếu quy tắc tính công thay đổi, công từ đầu tháng trước đến hôm nay được tính lại (theo dõi ở Bảng chấm công → Lịch sử).", error: false } : { message: result.error, error: true });
      if (result.ok) router.refresh();
    });
  };

  const activeShifts = data.shifts.filter((shift) => shift.status === "active");

  return (
    <form className="system-settings-form attendance-policy-form" aria-busy={isSaving} onSubmit={save}>
      <div className="system-settings-content">
        <section className="system-settings-card" aria-labelledby="policy-general">
          <header><h2 id="policy-general">Lịch làm việc</h2></header>
          <Row label="Ngày làm việc trong tuần" hint="Người chưa được xếp ca làm ca mặc định vào các ngày này, các ngày còn lại là ngày nghỉ.">
            <div className="attendance-weekdays" role="group" aria-label="Ngày làm việc trong tuần">
              {WEEKDAYS.map((day) => (
                <button
                  aria-pressed={policy.workWeekdays.includes(day.value)}
                  className={policy.workWeekdays.includes(day.value) ? "is-selected" : undefined}
                  key={day.value}
                  type="button"
                  onClick={() => toggleWeekday(day.value)}
                >
                  {day.label}
                </button>
              ))}
            </div>
          </Row>
          <Row label="Ca mặc định của công ty" hint="Dùng khi một người chưa được xếp ca và phòng ban cũng chưa có ca mặc định.">
            <Choice
              label="Ca mặc định"
              value={policy.defaultShiftId ?? ""}
              options={[{ value: "", label: "Không có (chỉ tính ngày được xếp ca)" }, ...activeShifts.map((shift) => ({ value: shift.id, label: `${shift.code} — ${shift.name}` }))]}
              onChange={(value) => set("defaultShiftId", value || null)}
            />
          </Row>
          <Row label="Múi giờ công ty" hint="Mọi ngày công và giờ chấm tính theo múi giờ này.">
            <Choice
              label="Múi giờ"
              value={policy.timezone}
              options={[...new Set([policy.timezone, "Asia/Ho_Chi_Minh", "Asia/Bangkok", "Asia/Singapore", "Asia/Tokyo"])].map((zone) => ({ value: zone, label: zone }))}
              onChange={(value) => set("timezone", value)}
            />
          </Row>
        </section>

        <section className="system-settings-card" aria-labelledby="policy-late">
          <header><h2 id="policy-late">Đi muộn, về sớm</h2></header>
          <Row label="Cho phép đi muộn (phút)" hint="Muộn trong khoảng này không bị tính là đi muộn.">
            <NumberInput label="Cho phép đi muộn" max={120} min={0} value={policy.lateGraceMinutes} onChange={(value) => set("lateGraceMinutes", value)} />
          </Row>
          <Row label="Cho phép về sớm (phút)">
            <NumberInput label="Cho phép về sớm" max={120} min={0} value={policy.earlyGraceMinutes} onChange={(value) => set("earlyGraceMinutes", value)} />
          </Row>
          <Row label="Muộn/sớm vượt ngưỡng thì tính" hint="Ví dụ ngưỡng 5 phút, vào muộn 12 phút: tính 12 phút hay 7 phút.">
            <Choice
              label="Cách tính muộn"
              value={policy.lateCountMode}
              options={[{ value: "full", label: "Toàn bộ số phút muộn" }, { value: "excess", label: "Chỉ phần vượt ngưỡng" }]}
              onChange={(value) => set("lateCountMode", value)}
            />
          </Row>
        </section>

        <section className="system-settings-card" aria-labelledby="policy-punches">
          <header><h2 id="policy-punches">Ghi nhận giờ chấm</h2></header>
          <Row label="Nhiều lần chấm trong ngày" hint="Lần đầu + lần cuối hợp với văn phòng; ghép cặp vào–ra trừ được thời gian ra ngoài giữa ca.">
            <Choice
              label="Ghép lần chấm"
              value={policy.punchPairing}
              options={[{ value: "first_last", label: "Lần đầu là vào, lần cuối là ra" }, { value: "pairs", label: "Ghép từng cặp vào–ra" }]}
              onChange={(value) => set("punchPairing", value)}
            />
          </Row>
          <Row label="Làm tròn giờ vào/ra">
            <Choice
              label="Làm tròn giờ"
              value={policy.roundingMinutes}
              options={[{ value: 0, label: "Không làm tròn" }, { value: 5, label: "5 phút" }, { value: 15, label: "15 phút" }, { value: 30, label: "30 phút" }]}
              onChange={(value) => set("roundingMinutes", value)}
            />
          </Row>
          <Row label="Nhận log trước giờ vào / sau giờ ra (giờ)" hint="Lần chấm ngoài khoảng này không được tính cho ca.">
            <div className="attendance-pair-inputs">
              <NumberInput label="Trước giờ vào (giờ)" max={12} min={0} value={policy.punchWindowBeforeMinutes / 60} onChange={(value) => set("punchWindowBeforeMinutes", Math.round(value * 60))} />
              <NumberInput label="Sau giờ ra (giờ)" max={12} min={0} value={policy.punchWindowAfterMinutes / 60} onChange={(value) => set("punchWindowAfterMinutes", Math.round(value * 60))} />
            </div>
          </Row>
          <Row label="Ca qua đêm tính công cho">
            <Choice
              label="Ca qua đêm"
              value={policy.overnightAttribution}
              options={[{ value: "shift_start", label: "Ngày bắt đầu ca" }, { value: "shift_end", label: "Ngày kết thúc ca" }]}
              onChange={(value) => set("overnightAttribution", value)}
            />
          </Row>
        </section>

        <section className="system-settings-card" aria-labelledby="policy-units">
          <header><h2 id="policy-units">Tính công</h2></header>
          <Row label="Cách tính số công" hint="Theo giờ thực tế: vào muộn 4 phút được 0,99 công. Đủ công nếu có mặt: có đủ vào và ra là đủ công.">
            <Choice
              label="Cách tính công"
              value={policy.workUnitMode}
              options={[{ value: "actual", label: "Theo giờ làm thực tế" }, { value: "presence", label: "Đủ công nếu có đủ vào và ra" }]}
              onChange={(value) => set("workUnitMode", value)}
            />
          </Row>
          <Row label="Làm tròn số công">
            <Choice
              label="Làm tròn công"
              value={policy.workUnitRoundingHundredths}
              options={[{ value: 1, label: "0,01 công" }, { value: 25, label: "0,25 công" }, { value: 50, label: "0,5 công" }]}
              onChange={(value) => set("workUnitRoundingHundredths", value)}
            />
          </Row>
          <Row label="Quên chấm vào hoặc ra">
            <Choice
              label="Quên chấm"
              value={policy.missingPunchMode}
              options={[
                { value: "pending", label: "0 công, chờ giải trình / HR sửa" },
                { value: "half", label: "Tính nửa công" },
                { value: "scheduled", label: "Lấy giờ chuẩn của ca" }
              ]}
              onChange={(value) => set("missingPunchMode", value)}
            />
          </Row>
          <Row label="Giờ làm ngoài ca" hint="Chỉ thành OT khi có đơn OT được duyệt.">
            <Choice
              label="Giờ ngoài ca"
              value={policy.outsideShiftMode}
              options={[{ value: "record", label: "Ghi nhận để tham khảo" }, { value: "ignore", label: "Bỏ qua" }]}
              onChange={(value) => set("outsideShiftMode", value)}
            />
          </Row>
        </section>

        <section className="system-settings-card" aria-labelledby="policy-ot">
          <header><h2 id="policy-ot">Làm thêm giờ, ngày lễ</h2></header>
          <Row label="Hệ số OT ngày thường / ngày nghỉ tuần / ngày lễ (%)" hint="Mặc định theo Bộ luật Lao động 2019, Điều 98.">
            <div className="attendance-pair-inputs">
              <NumberInput label="OT ngày thường" max={1000} min={100} value={policy.overtimeWeekdayPercent} onChange={(value) => set("overtimeWeekdayPercent", value)} />
              <NumberInput label="OT ngày nghỉ tuần" max={1000} min={100} value={policy.overtimeRestDayPercent} onChange={(value) => set("overtimeRestDayPercent", value)} />
              <NumberInput label="OT ngày lễ" max={1000} min={100} value={policy.overtimeHolidayPercent} onChange={(value) => set("overtimeHolidayPercent", value)} />
            </div>
          </Row>
          <Row label="Phụ cấp làm đêm 22:00–06:00 (%)">
            <NumberInput label="Phụ cấp làm đêm" max={200} min={0} value={policy.nightAllowancePercent} onChange={(value) => set("nightAllowancePercent", value)} />
          </Row>
          <Row label="Ngày lễ không đi làm vẫn hưởng công">
            <FormSwitch
              checked={policy.holidayPaid}
              className="system-settings-switch"
              label={<span className="sr-only">Ngày lễ hưởng công</span>}
              onChange={(event) => set("holidayPaid", event.target.checked)}
            />
          </Row>
          <Row label="Bắt buộc nhân viên xác nhận công trước khi chốt">
            <FormSwitch
              checked={policy.requireTimesheetConfirmation}
              className="system-settings-switch"
              label={<span className="sr-only">Bắt buộc xác nhận công</span>}
              onChange={(event) => set("requireTimesheetConfirmation", event.target.checked)}
            />
          </Row>
        </section>

        {rules ? (
          <>
            <CheckInMethodCard method="gps" rules={rules} onChange={setRules} />
            <CheckInMethodCard method="wifi" rules={rules} onChange={setRules} />
          </>
        ) : null}

        {/* 1Office Cài đặt → Chấm công: "Cài đặt chung" then "Cài đặt khác", same order and labels. */}
        <section className="system-settings-card policy-1office-card" aria-labelledby="policy-general-1office">
          <header><h2 id="policy-general-1office">Cài đặt chung</h2></header>
          <Row label="Mã chấm công lấy theo" hint="Mã chấm công có thể lấy theo mã nhân sự hoặc mã độc lập, tốt nhất nên lấy theo mã nhân sự. Lấy theo mã nhân sự: mã trên máy chấm công trùng mã nhân sự là nhận đúng người. Nhập mã chấm công: dùng mã chấm công nhập trong hồ sơ nhân sự (theo từng máy).">
            <Choice
              label="Mã chấm công lấy theo"
              value={policy.attendanceCodeSource ?? "manual"}
              options={[
                { value: "employee_code", label: "Lấy theo mã nhân sự" },
                { value: "manual", label: "Nhập mã chấm công" }
              ]}
              onChange={(value) => set("attendanceCodeSource", value)}
            />
          </Row>
          <Row label="Thời gian được phép sửa bảng phân ca" hint="Ví dụ: khi cài 5 ngày, bạn chỉ được sửa phân ca trong 5 ngày tính từ lúc tạo; quá thời gian này không sửa được bảng phân ca nữa. Để trống là không giới hạn.">
            <OptionalDays label="Thời gian được phép sửa bảng phân ca" max={365} value={policy.shiftEditWindowDays} onChange={(value) => set("shiftEditWindowDays", value)} />
          </Row>
          <Row label="Số ngày tối đa được phép tạo phân ca cho nhân sự" hint="Ví dụ: cài 5 ngày, tạo phân ca cho nhân sự từ ngày 04/07/2024 thì ngày phân ca muộn nhất là 09/07/2024 (tính từ ngày nhỏ nhất trong phân ca). Để trống là không giới hạn.">
            <OptionalDays label="Số ngày tối đa được phép tạo phân ca cho nhân sự" max={366} value={policy.shiftCreateAheadDays} onChange={(value) => set("shiftCreateAheadDays", value)} />
          </Row>
          <Row label="Khoảng thời gian rỗi được phép miễn chốt" hint="Ví dụ: chọn 00:15, nhân sự làm 2 ca cách nhau 10 phút thì không cần chốt ra ca trước và vào ca sau, hệ thống tự hiểu là làm nối tiếp. 00:00 là tắt.">
            <div className="policy-time-box">
              <FormTimePicker
                ariaLabel="Khoảng thời gian rỗi được phép miễn chốt"
                value={policy.shiftGapExemptMinutes ? `${String(Math.floor(policy.shiftGapExemptMinutes / 60)).padStart(2, "0")}:${String(policy.shiftGapExemptMinutes % 60).padStart(2, "0")}` : ""}
                onValueChange={(value) => { const [hours = 0, minutes = 0] = value ? value.split(":").map(Number) : []; set("shiftGapExemptMinutes", Math.min(720, hours * 60 + minutes)); }}
              />
            </div>
          </Row>
          <Row label="Hiển thị trên bảng chấm công" hint="Chọn số liệu hiển thị trong ô ngày của bảng chấm công theo mục đích sử dụng. Trên bảng chấm công vẫn đổi được Số công / Số giờ / Số phút ở Xem theo.">
            <Choice
              label="Hiển thị trên bảng chấm công"
              value={policy.timesheetDisplay}
              options={[
                { value: "total_units", label: "Tổng công làm việc (bao gồm làm thêm)" },
                { value: "total_hours", label: "Tổng giờ làm việc (bao gồm làm thêm)" },
                { value: "total_minutes", label: "Tổng phút làm việc (bao gồm làm thêm)" },
                { value: "shift_minutes", label: "Phút làm việc của ca" },
                { value: "shift_hours", label: "Giờ làm việc của ca" },
                { value: "shift_units", label: "Công làm việc của ca" }
              ]}
              onChange={(value) => set("timesheetDisplay", value)}
            />
          </Row>
          <Row label="Thời gian tối đa cho phép nhân sự xem bảng chấm công cá nhân đã chốt" hint={"Lưu ý: Nếu chọn \"Tất cả\" bạn có thể xem được những bảng chấm công chưa chốt và đã chốt.\nVí dụ: Nếu bạn chọn 2 tháng, nhân sự sẽ chỉ được xem bảng chấm công cá nhân đã chốt của 2 tháng gần nhất trước tháng hiện tại."}>
            <Choice
              label="Thời gian tối đa cho phép nhân sự xem bảng chấm công cá nhân đã chốt"
              value={policy.personalTimesheetMonths ?? 0}
              options={[{ value: 0, label: "Tất cả" }, ...Array.from({ length: 12 }, (_, index) => ({ value: index + 1, label: `${index + 1} tháng` }))]}
              onChange={(value) => set("personalTimesheetMonths", value)}
            />
          </Row>
        </section>

        <section className="system-settings-card policy-1office-card" aria-labelledby="policy-other-1office">
          <header><h2 id="policy-other-1office">Cài đặt khác</h2></header>
          <Row label="Tách dòng chấm công của nhân sự" hint="Trong 1 tháng, nhân sự có thể ở phòng ban, vị trí hoặc mức lương khác nhau. Mỗi giá trị như vậy cần thể hiện trên 1 dòng. Vì vậy việc tách dòng là cần thiết để quản lý có cái nhìn trực quan.">
            <PolicySplitPicker value={policy.timesheetSplit ?? []} onChange={(value) => set("timesheetSplit", value)} />
          </Row>
          <Row label="Hệ số làm tròn phép, nghỉ bù" hint="Ví dụ: chọn 1 chữ số thập phân thì đơn nghỉ theo giờ ra 0,375 ngày được làm tròn thành 0,4. Áp dụng cho đơn nghỉ theo giờ.">
            <Choice
              label="Hệ số làm tròn phép, nghỉ bù"
              value={policy.leaveRoundingDecimals}
              options={[
                { value: 0, label: "Làm tròn đến số nguyên" },
                { value: 1, label: "1 chữ số thập phân" },
                { value: 2, label: "2 chữ số thập phân" }
              ]}
              onChange={(value) => set("leaveRoundingDecimals", value)}
            />
          </Row>
          <Row label="Ứng trước ngày công" hint="Sẽ có những công ty ngày 30 mới kết thúc tháng chấm công nhưng ngày 20 đã phát lương, nhân sự hoàn toàn có thể chấp nhận tạm ứng cho nhân viên công từ ngày 20 – 30 để tính lương. Khi bật, bảng công cá nhân hiện thêm Công tạm tính đến cuối tháng (công đã làm + công các ca còn lại trong tháng).">
            <FormSwitch
              checked={policy.advanceWorkdays ?? false}
              className="system-settings-switch"
              label={<span className="sr-only">Ứng trước ngày công</span>}
              onChange={(event) => set("advanceWorkdays", event.target.checked)}
            />
          </Row>
          <Row label="Cho phép quyền quản lý phòng ban có thể sửa chấm công" hint="Khi bật, trưởng phòng ban sửa được chấm công của nhân sự phòng ban mình (và phòng ban con): thêm chốt vân tay, sửa công ngày, tính toán lại công.">
            <FormSwitch
              checked={policy.departmentHeadCanEditAttendance}
              className="system-settings-switch"
              label={<span className="sr-only">Cho phép quyền quản lý phòng ban có thể sửa chấm công</span>}
              onChange={(event) => set("departmentHeadCanEditAttendance", event.target.checked)}
            />
          </Row>
          <Row label="Quyền được tạo mới Quản lý ngày nghỉ" hint="Chỉ những người có quyền quản lý chấm công tương ứng mới được tạo mới Quản lý ngày nghỉ. Bỏ trống thì ai có quyền Tạo mới đều tạo được.">
            <MultiChoice emptyLabel="Chọn quyền tạo" label="Quyền được tạo mới Quản lý ngày nghỉ" options={HOLIDAY_CREATE_OPTIONS} value={policy.holidayCreateScopes ?? []} onChange={(value) => set("holidayCreateScopes", value)} />
          </Row>
          <Row label="Lương theo phòng ban kiêm nhiệm" hint="Khi bật cài đặt này, nhân sự kiêm nhiệm sẽ được tính lương và phụ cấp của chính phòng ban/vị trí kiêm nhiệm trên bảng công lọc theo phòng ban đó, thay vì lấy lương phòng ban chính. Cài đặt chỉ có hiệu lực khi bật “Tách dòng chấm công theo vị trí, phòng ban”.">
            <FormSwitch
              checked={policy.concurrentSalaryByDepartment ?? false}
              className="system-settings-switch"
              label={<span className="sr-only">Lương theo phòng ban kiêm nhiệm</span>}
              onChange={(event) => set("concurrentSalaryByDepartment", event.target.checked)}
            />
          </Row>
          <div className="system-settings-row policy-row-with-sub">
            <div>
              <span className="system-settings-label">Chốt đơn từ</span>
              <p>Chốt đơn không cho nhân viên tạo đơn từ trong tháng đó nữa, tránh sai sót khi tính bảng chấm công. Có 2 cách: tự động theo ngày cố định hàng tháng, hoặc chốt bằng tay trên bảng chấm công.</p>
            </div>
            <Choice
              label="Chốt đơn từ"
              value={policy.requestsLockMode}
              options={[{ value: "manual", label: "Thủ công" }, { value: "auto", label: "Tự động" }]}
              onChange={(value) => set("requestsLockMode", value)}
            />
            {policy.requestsLockMode === "auto" ? (
              <div className="system-settings-row policy-sub-row">
                <div>
                  <span className="system-settings-label">Ngày chốt tự động công sau kỳ công số ngày là</span>
                  <p>Trường hợp chọn chốt tự động thì chọn số ngày sau kỳ công muốn chốt (10: đơn từ tháng 11 chốt vào ngày 10/12).</p>
                </div>
                <NumberInput label="Ngày chốt tự động công sau kỳ công số ngày là" max={31} min={1} value={policy.requestsLockAfterDays} onChange={(value) => set("requestsLockAfterDays", value)} />
              </div>
            ) : null}
          </div>
          <Row label="Định dạng thời gian" hint="Định dạng thời gian hiển thị trên bảng chấm công của người dùng">
            <Choice
              label="Định dạng thời gian"
              value={policy.timeFormat ?? "24h"}
              options={[{ value: "24h", label: "24 giờ" }, { value: "12h", label: "12 giờ" }]}
              onChange={(value) => set("timeFormat", value)}
            />
          </Row>
          <Row label="Số ngày liên tiếp cho phép không cần checkin/out" hint="Ví dụ: khi cài 5 ngày, chỉ cần chấm ngày đầu tiên và ngày cuối cùng trong 5 ngày đó, các ngày 2, 3, 4 không cần chấm. Mặc định 2 ngày, tối đa 30 ngày liên tiếp.">
            <NumberInput label="Số ngày liên tiếp cho phép không cần checkin/out" max={30} min={1} value={policy.continuousShiftMaxDays} onChange={(value) => set("continuousShiftMaxDays", value)} />
          </Row>
          <Row label="Cho phép tách giờ làm việc qua ngày sang ngày hôm sau" hint="Tách giờ qua ngày: giờ làm sau 0h tính công cho ngày hôm sau. Tách giờ qua ngày (tính đủ giờ ca): vẫn tách nhưng ghi nhận đủ tổng giờ làm việc của ca.">
            <Choice
              label="Cho phép tách giờ làm việc qua ngày sang ngày hôm sau"
              value={policy.overnightSplit}
              options={[
                { value: "none", label: "Không áp dụng tách giờ" },
                { value: "split", label: "Tách giờ qua ngày" },
                { value: "split_full", label: "Tách giờ qua ngày (tính đủ giờ ca)" }
              ]}
              onChange={(value) => set("overnightSplit", value)}
            />
          </Row>
          <Row label="Tính thời gian ra ngoài trong ca theo chốt vào/ra" hint="Thời gian từ chốt Ra đến chốt Vào tiếp theo trong ca được trả về từ khóa OUTSIDE_MINUTE ở bảng Ca của bảng công mẫu. Chiều Vào/Ra lấy theo phân loại của chốt (chấm trên web/app) hoặc máy chấm công loại Chỉ checkin/Chỉ checkout. Chốt Vào không có chốt Ra trước đó, hoặc chốt Ra không có chốt Vào sau đó sẽ được bỏ qua.">
            <FormSwitch
              checked={policy.outsidePunchGaps ?? false}
              className="system-settings-switch"
              label={<span className="sr-only">Tính thời gian ra ngoài trong ca theo chốt vào/ra</span>}
              onChange={(event) => set("outsidePunchGaps", event.target.checked)}
            />
          </Row>
          <Row label="Cho phép giờ làm thêm qua ngày tính vào ngày hôm trước" hint="VD: Làm thêm từ 22:00 01/01/2025 - 07:00 02/01/2025 thì sẽ cộng 9h làm thêm vào ngày 01/01/2025. Khi tắt, 2h tính vào ngày 01/01/2025 và 7h tính vào ngày 02/01/2025.">
            <FormSwitch
              checked={policy.overtimeOvernightToStartDay ?? true}
              className="system-settings-switch"
              label={<span className="sr-only">Cho phép giờ làm thêm qua ngày tính vào ngày hôm trước</span>}
              onChange={(event) => set("overtimeOvernightToStartDay", event.target.checked)}
            />
          </Row>
          <Row label="Cho phép lấy thời gian của đơn làm thêm (không yêu cầu chốt) để tính giờ chấm công cho ca chính" hint="Khi bật cài đặt này, với đơn làm thêm không yêu cầu chấm công, hệ thống sẽ sử dụng thời gian bắt đầu/kết thúc làm thêm để tính log chấm công cho ca chính.">
            <FormSwitch
              checked={policy.overtimeRequestPunches ?? false}
              className="system-settings-switch"
              label={<span className="sr-only">Cho phép lấy thời gian của đơn làm thêm (không yêu cầu chốt) để tính giờ chấm công cho ca chính</span>}
              onChange={(event) => set("overtimeRequestPunches", event.target.checked)}
            />
          </Row>
          <Row label="Tự động lấy lương lưu động bằng lương chính của nhân sự" hint="Khi tắt cài đặt này, bạn cần cấu hình giá trị lương lưu động trong hồ sơ nhân sự. Nếu không cấu hình, hệ thống sẽ mặc định lương lưu động = 0">
            <FormSwitch
              checked={policy.mobileSalaryFromMain ?? true}
              className="system-settings-switch"
              label={<span className="sr-only">Tự động lấy lương lưu động bằng lương chính của nhân sự</span>}
              onChange={(event) => set("mobileSalaryFromMain", event.target.checked)}
            />
          </Row>
          <Row label="Tính đi muộn / về sớm theo giây" hint="Khi bật, đi muộn, về sớm được tính theo giây. Khi tắt, tính theo phút (bỏ qua giây: vào 08:00:59 vẫn đúng giờ).">
            <FormSwitch
              checked={policy.lateEarlyUnit === "second"}
              className="system-settings-switch"
              label={<span className="sr-only">Tính đi muộn / về sớm theo giây</span>}
              onChange={(event) => set("lateEarlyUnit", event.target.checked ? "second" : "minute")}
            />
          </Row>
          <Row label="Ưu tiên tính theo đơn xin nghỉ khi trùng ngày với đơn công tác" hint="Khi bật, nếu nhân sự có đơn công tác và phát sinh thêm đơn xin nghỉ trong cùng ngày thì hệ thống ưu tiên tính công theo đơn xin nghỉ, không ghi nhận công công tác của ngày đó. Chỉ áp dụng khi không cho phép xin nghỉ theo giờ">
            <FormSwitch
              checked={policy.leaveOverridesBusinessTrip ?? false}
              className="system-settings-switch"
              label={<span className="sr-only">Ưu tiên tính theo đơn xin nghỉ khi trùng ngày với đơn công tác</span>}
              onChange={(event) => set("leaveOverridesBusinessTrip", event.target.checked)}
            />
          </Row>
          <Row label="Đơn xin nghỉ Không lương vào ngày lễ thì sẽ không ghi nhận công lễ" hint="Khi bật, nếu nhân sự phân ca hành chính có đơn xin nghỉ không tính công phủ hết ca vào ngày nghỉ lễ thì hệ thống không ghi nhận công lễ cho ngày đó mà tính theo đơn xin nghỉ (giống ca kíp). Đơn nghỉ chỉ một phần ca hoặc đơn nghỉ có tính công vẫn giữ công lễ như cũ">
            <FormSwitch
              checked={policy.unpaidLeaveCancelsHoliday ?? false}
              className="system-settings-switch"
              label={<span className="sr-only">Đơn xin nghỉ Không lương vào ngày lễ thì sẽ không ghi nhận công lễ</span>}
              onChange={(event) => set("unpaidLeaveCancelsHoliday", event.target.checked)}
            />
          </Row>
        </section>

        <section className="system-settings-card" aria-labelledby="policy-reminder">
          <header><h2 id="policy-reminder">Nhắc quên chấm công</h2></header>
          <Row label="Nhắc người quên chấm" hint="Mỗi sáng gửi thông báo cho người ngày hôm trước thiếu giờ vào hoặc giờ ra. Không nhắc ngày nghỉ, ngày lễ và tháng đã chốt.">
            <FormSwitch
              checked={policy.missingPunchReminder}
              className="system-settings-switch"
              label={<span className="sr-only">Nhắc quên chấm công</span>}
              onChange={(event) => set("missingPunchReminder", event.target.checked)}
            />
          </Row>
          <Row label="Giờ gửi" hint="Theo múi giờ công ty, cho dữ liệu của ngày hôm trước.">
            <input
              aria-label="Giờ gửi nhắc"
              className="system-settings-number-input reminder-time-input"
              disabled={!policy.missingPunchReminder}
              required
              type="time"
              value={policy.missingPunchReminderTime}
              onChange={(event) => event.target.value && set("missingPunchReminderTime", event.target.value)}
            />
          </Row>
          <ReminderStatus runs={reminderRuns} />
        </section>
      </div>

      <footer className="system-settings-submit-bar">
        <button className="system-settings-submit is-accent" disabled={isSaving} type="submit">{isSaving ? "ĐANG CẬP NHẬT..." : "CẬP NHẬT"}</button>
        <span className={feedback?.error ? "system-settings-feedback is-error" : "system-settings-feedback"} role="status" aria-live="polite">
          {feedback?.message}
        </span>
      </footer>
    </form>
  );
}
