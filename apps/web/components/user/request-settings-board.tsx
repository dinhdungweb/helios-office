"use client";

import Link from "next/link";
import { useMemo, useState, useTransition, type ReactNode } from "react";
import { FieldHint } from "@/components/ui/field-hint";
import { FormSelect, FormSwitch } from "@/components/ui/form-controls";
import { ArrowSquareOut, Clock, Plus, X } from "@/lib/icons";
import { requestSettingsHistoryAction, saveRequestSettingsAction } from "@/lib/request-actions";
import type { LeaveType, OvertimeLimitRow, OvertimePunchMode, RequestRule, RequestRules, RequestSettings, RuledRequestType } from "@/lib/request-format";
import { EmploymentReasonHistoryDialog } from "./employment-reason-history";
import css from "./employment-reasons.module.css";

// Names, explanations and order follow 1Office → Đơn từ → Cài đặt chung.
type Section = { type: RuledRequestType; title: string; use: string; time: string; wish: string; describe: string; longLeave?: string; catalog?: { label: string; href: "/user/requests/settings/leave-types" | "/user/requests/settings/absence-reasons" | "/user/requests/settings/overtime-reasons" | "/user/requests/settings/work-regime-reasons" | "/user/requests/settings/employment-reasons" } };
const sections: Section[] = [
  { type: "leave", title: "Đơn xin nghỉ", use: "xin nghỉ", time: "nghỉ", wish: "muốn xin nghỉ", describe: "xin nghỉ", longLeave: "xin nghỉ", catalog: { label: "Lý do xin nghỉ", href: "/user/requests/settings/leave-types" } },
  { type: "absence", title: "Đơn vắng mặt", use: "vắng mặt", time: "vắng mặt", wish: "muốn vắng mặt", describe: "vắng mặt", longLeave: "vắng mặt", catalog: { label: "Lý do vắng mặt", href: "/user/requests/settings/absence-reasons" } },
  { type: "overtime", title: "Đơn làm thêm", use: "làm thêm", time: "làm thêm", wish: "làm thêm", describe: "làm thêm", longLeave: "làm thêm", catalog: { label: "Lý do làm thêm", href: "/user/requests/settings/overtime-reasons" } },
  { type: "checkin_out", title: "Đơn checkin/out", use: "check inout", time: "quên checkin/out", wish: "", describe: "check inout", longLeave: "checkin/out" },
  { type: "shift_change", title: "Đơn đổi ca", use: "đổi ca", time: "đổi ca", wish: "muốn đổi ca", describe: "đổi ca", longLeave: "đổi ca" },
  { type: "shift_extension", title: "Đơn tăng ca", use: "tăng ca", time: "tăng ca", wish: "muốn tăng ca", describe: "tăng ca", longLeave: "tăng ca" },
  { type: "shift_registration", title: "Đơn đăng ký ca", use: "đăng ký ca", time: "đăng ký ca", wish: "muốn đăng ký ca", describe: "đăng ký ca", longLeave: "đăng ký ca" },
  { type: "business_trip", title: "Đơn công tác", use: "công tác", time: "công tác", wish: "công tác", describe: "công tác", longLeave: "công tác" },
  { type: "work_regime", title: "Đơn theo chế độ", use: "theo chế độ", time: "nghỉ chế độ", wish: "nghỉ chế độ", describe: "chế độ", longLeave: "theo chế độ", catalog: { label: "Lý do đơn theo chế độ", href: "/user/requests/settings/work-regime-reasons" } },
  { type: "resignation", title: "Đơn thôi việc", use: "thôi việc", time: "thôi việc", wish: "muốn thôi việc", describe: "thôi việc", catalog: { label: "Lý do đơn thôi việc", href: "/user/requests/settings/employment-reasons" } }
];
const minimumHint = ({ type, wish }: Section) => type === "resignation"
  ? "VD: Nếu bạn cài đặt số ngày là 30, nhân sự muốn thôi việc từ ngày 31/07/2020 thì nhân sự đó phải tạo đơn trước 30 ngày là ngày 01/07/2020"
  : `VD: Nếu bạn cài đặt số ngày là 2, nhân sự ${wish} từ ngày 04/07/2020 thì nhân sự đó phải tạo đơn trước 2 ngày là ngày 02/07/2020`;
const maximumHint = ({ type, wish }: Section) => type === "checkin_out"
  ? "VD: Nếu cài đặt số ngày là 3, nhân sự muốn tạo đơn checkin/out vào ngày 01/07/2020 thì nhân sự đó phải tạo đơn trước ngày 04/07/2020"
  : `VD: Nếu bạn cài đặt số ngày là 2, nhân sự ${wish} từ ngày 04/07/2020 thì nhân sự đó chỉ có thể tạo đơn muộn nhất là ngày 06/07/2020${type === "resignation" ? ". Cài đặt 0 để không cho tạo đơn có ngày thôi việc trước ngày hôm nay" : ""}`;

const punchModes: { value: OvertimePunchMode; label: string }[] = [
  { value: "default_yes", label: "Có chốt vân tay" },
  { value: "default_no", label: "Không cần chốt vân tay" },
  { value: "always", label: "Chốt bắt buộc phải có" },
  { value: "never", label: "Chốt không bắt buộc có" },
  { value: "by_reason", label: "Chốt vân tay theo lý do làm thêm" }
];
const punchHint = `VD: Khi chọn "Có chốt vân tay" thì mặc định đơn khi tạo mới, trường "Chốt" sẽ là "Có" và có thể thay đổi thành "Không"
Khi chọn "Không cần chốt vân tay" thì mặc định đơn khi tạo mới, trường "Chốt" sẽ là "Không" và có thể thay đổi thành "Có"
Khi chọn "Chốt bắt buộc phải có" thì mặc định đơn khi tạo mới, trường "Chốt" sẽ là "Có" và không thể thay đổi trường này
Khi chọn "Chốt không bắt buộc có" thì mặc định đơn khi tạo mới, trường "Chốt" sẽ là "Không" và không thể thay đổi trường này
Khi chọn "Chốt vân tay theo lý do làm thêm" thì bắt buộc phải chọn lý do làm thêm khi tạo đơn, trạng thái chốt được áp dụng tự động theo cấu hình của từng lý do`;
const extensionHint = `VD: Khi chọn "Yêu cầu chốt vân tay" thì mặc định đơn khi tạo mới sẽ là yêu cầu chốt,
Khi chọn "Yêu cầu chốt bắt buộc" thì đơn sẽ yêu cầu bắt buộc là phải chốt và đơn sẽ tự động là yêu cầu chốt.
Chú ý khi chọn 2 lựa chọn yêu cầu chốt, hoặc không thì chỉ là mặc định khi tạo mới, người tạo đơn có thể chọn lại nếu muốn`;
const limitHint = `Cài đặt này cho phép bạn thiết lập số giờ tối đa nhân viên được phép làm thêm trong ngày, tuần, tháng hoặc năm.
VD: Nếu bạn cài đặt số giờ là 300 giờ theo năm, nhân sự làm thêm sẽ không vượt quá 300 giờ làm thêm trong một năm (Có thể áp dụng cho từng phòng ban cụ thể).`;
const departmentHint = "Nhân sự sẽ theo giới hạn giờ làm thêm của phòng ban. Nếu chưa thiết lập, áp dụng theo quy định của phòng ban cấp trên gần nhất.";
const limitFields = [
  { key: "year", label: "Giờ trong năm", max: 8784 }, { key: "month", label: "Giờ trong tháng", max: 744 }, { key: "week", label: "Giờ trong tuần", max: 168 },
  { key: "weekday", label: "Giờ/ngày thường", max: 24 }, { key: "dayOff", label: "Giờ/ngày nghỉ tuần", max: 24 }
] as const;
type LimitRow = { key: number; departmentId: string } & Record<(typeof limitFields)[number]["key"], string>;
const wholeCompany = "company";
const toHours = (minutes?: number) => minutes ? String(Math.round(minutes / 60 * 10000) / 10000) : "";
const limitRow = (key: number, row?: OvertimeLimitRow): LimitRow => ({
  key, departmentId: row ? row.departmentId ?? wholeCompany : "",
  year: toHours(row?.year), month: toHours(row?.month), week: toHours(row?.week), weekday: toHours(row?.weekday), dayOff: toHours(row?.dayOff)
});

type Department = { id: string; name: string; parentId?: string | null };
function departmentOptions(departments: Department[]) {
  const ids = new Set(departments.map(({ id }) => id));
  const options = [{ value: wholeCompany, label: "Toàn công ty" }];
  const add = (parent: string | null, depth: number) => {
    for (const { id, name, parentId } of departments) {
      if ((parentId && ids.has(parentId) ? parentId : null) !== parent) continue;
      options.push({ value: id, label: "— ".repeat(depth) + name });
      add(id, depth + 1);
    }
  };
  add(null, 0);
  return options;
}

function Row({ label, hint, kind, children }: { label: string; hint?: string; kind?: "choice" | "number"; children: ReactNode }) {
  return <div className={`system-settings-row ${kind ? css[kind] : css.toggle}`}><div><span className="system-settings-label">{label}</span>{hint && <p>{hint}</p>}</div>{children}</div>;
}

function Toggle({ label, hint, checked, disabled, onChange }: { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) {
  return <Row label={label} hint={hint}><FormSwitch className="system-settings-switch" label={<span className="sr-only">{label}</span>} checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} /></Row>;
}

function Days({ label, hint, placeholder, value, onChange }: { label: string; hint: string; placeholder: string; value: number | null; onChange: (value: number | null) => void }) {
  return <Row label={label} hint={hint} kind="number"><input type="number" min={0} max={3650} step={1} aria-label={label} placeholder={placeholder} value={value ?? ""}
    onChange={event => onChange(event.target.value === "" ? null : Math.trunc(Number(event.target.value)))} /></Row>;
}

export function RequestSettingsBoard({ initial, leaveTypes, departments }: { initial: RequestSettings; leaveTypes: LeaveType[]; departments: Department[] }) {
  const [general, setGeneral] = useState<RequestRules>(initial.general);
  const [rules, setRules] = useState(initial.rules);
  const [enabled, setEnabled] = useState(Boolean(initial.policy));
  const [leaveTypeId, setLeaveTypeId] = useState(initial.policy?.leaveTypeId ?? "");
  const [minutesPerDay, setMinutesPerDay] = useState(String(initial.policy?.minutesPerDay ?? ""));
  const [countExtensions, setCountExtensions] = useState(initial.limits.countExtensions);
  const [rows, setRows] = useState<LimitRow[]>(() => initial.limits.rows.length ? initial.limits.rows.map((row, key) => limitRow(key, row)) : [limitRow(0)]);
  const [history, setHistory] = useState(false);
  const [saving, startSaving] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const places = useMemo(() => departmentOptions(departments), [departments]);

  const setRule = (type: RuledRequestType, patch: Partial<RequestRule>) =>
    setGeneral(current => ({ ...current, types: { ...current.types, [type]: { ...current.types[type], ...patch } } }));
  const setRow = (key: number, patch: Partial<LimitRow>) => setRows(current => current.map(row => row.key === key ? { ...row, ...patch } : row));

  const save = () => {
    if (enabled && !leaveTypeId) return setMessage({ ok: false, text: "Hãy chọn quỹ nghỉ bù." });
    const filled = rows.filter(row => limitFields.some(({ key }) => row[key]));
    if (filled.some(row => !row.departmentId)) return setMessage({ ok: false, text: "Hãy chọn Áp dụng cho ở từng dòng giới hạn làm thêm." });
    if (new Set(filled.map(row => row.departmentId)).size !== filled.length) return setMessage({ ok: false, text: "Mỗi phòng ban chỉ có một dòng giới hạn làm thêm." });
    const limits = {
      countExtensions,
      // Limits are kept in minutes.
      rows: filled.map((row): OvertimeLimitRow => ({
        departmentId: row.departmentId === wholeCompany ? null : row.departmentId,
        ...Object.fromEntries(limitFields.flatMap(({ key }) => row[key] ? [[key, Math.round(Number(row[key]) * 60)]] : []))
      }))
    };
    startSaving(async () => {
      const result = await saveRequestSettingsAction({ policy: enabled ? { leaveTypeId, minutesPerDay: Number(minutesPerDay) } : null, limits, rules, general });
      setMessage(result.ok ? { ok: true, text: "Cập nhật thành công." } : { ok: false, text: result.error });
    });
  };

  const overtime = <>
    <Toggle label="Bắt buộc chọn lý do khi tạo đơn làm thêm" hint="Khi bật cài đặt này, nhân sự phải chọn lý do cho từng khoảng thời gian làm thêm."
      checked={rules.reasonRequired || rules.punchMode === "by_reason"} disabled={rules.punchMode === "by_reason"} onChange={reasonRequired => setRules({ ...rules, reasonRequired })} />
    <Row label="Đơn làm thêm yêu cầu chốt" hint={punchHint} kind="choice">
      <FormSelect floating registeredOnly ariaLabel="Đơn làm thêm yêu cầu chốt" menuLabel="Đơn làm thêm yêu cầu chốt" placeholder="Chọn" value={rules.punchMode} options={punchModes}
        onValueChange={value => setRules({ ...rules, punchMode: value as OvertimePunchMode })} />
    </Row>
    <div className={css.limitRow}>
      <div><span className="system-settings-label">Số giờ tối đa nhân viên được phép làm thêm</span><p>{limitHint}</p></div>
      <div className={css.limitTable} role="group" aria-label="Số giờ tối đa nhân viên được phép làm thêm">
        <div className={css.limitHead}><span>Áp dụng cho<FieldHint label="Áp dụng cho" text={departmentHint} /></span>{limitFields.map(({ key, label }) => <span key={key}>{label}</span>)}</div>
        {rows.map((row, index) => <div className={css.limits} key={row.key}>
          <FormSelect floating registeredOnly creatable ariaLabel={`Áp dụng cho, dòng ${index + 1}`} menuLabel="Áp dụng cho" placeholder="Áp dụng cho" value={row.departmentId}
            options={row.departmentId && !places.some(({ value }) => value === row.departmentId) ? [...places, { value: row.departmentId, label: "Không còn hoạt động" }] : places}
            onValueChange={departmentId => setRow(row.key, { departmentId })} />
          {limitFields.map(({ key, label, max }) => <input key={key} type="number" min={0.02} max={max} step="any" placeholder="Số giờ" aria-label={`${label}, dòng ${index + 1}`} value={row[key]} onChange={event => setRow(row.key, { [key]: event.target.value })} />)}
          <button type="button" className="icon-button" aria-label={`Xóa dòng giới hạn ${index + 1}`} onClick={() => setRows(current => current.filter(({ key }) => key !== row.key))}><X size={16} /></button>
        </div>)}
      </div>
      <button type="button" className={css.addBreak} aria-label="Thêm dòng giới hạn làm thêm" onClick={() => setRows(current => [...current, limitRow(Math.max(-1, ...current.map(({ key }) => key)) + 1)])}><Plus size={14} /></button>
    </div>
    <Toggle label="Cho phép cộng dồn giờ tăng ca vào giới hạn làm thêm" checked={countExtensions} onChange={setCountExtensions}
      hint="Khi bật cài đặt này, giờ tăng ca sẽ được cộng vào giới hạn giờ làm thêm đã thiết lập ở cài đặt trên. Khi tạo đơn tăng ca, hệ thống sẽ không chặn nếu tạo vượt quá giới hạn làm thêm." />
    <Toggle label="Cho phép chọn nghỉ bù" hint="Khi bật, đơn làm thêm và đơn tăng ca chọn được kiểu Nghỉ bù. Thời gian được duyệt cộng vào quỹ nghỉ bù." checked={enabled} onChange={setEnabled} />
    {enabled && <>
      <Row label="Quỹ nghỉ bù" hint="Loại nghỉ có theo dõi quỹ, nhận số ngày quy đổi từ làm thêm." kind="choice">
        <FormSelect floating registeredOnly ariaLabel="Quỹ nghỉ bù" menuLabel="Quỹ nghỉ bù" placeholder="Chọn loại nghỉ" value={leaveTypeId}
          options={leaveTypes.map(type => ({ value: type.id, label: type.name }))} onValueChange={setLeaveTypeId} />
      </Row>
      <Row label="Số phút làm thêm để được một ngày nghỉ bù" kind="number">
        <input aria-label="Số phút làm thêm để được một ngày nghỉ bù" type="number" min={1} max={1440} required value={minutesPerDay} onChange={event => setMinutesPerDay(event.target.value)} />
      </Row>
    </>}
  </>;
  const extension = <Row label="Đơn tăng ca yêu cầu chốt" hint={extensionHint} kind="choice">
    <FormSelect floating registeredOnly ariaLabel="Đơn tăng ca yêu cầu chốt" menuLabel="Đơn tăng ca yêu cầu chốt" placeholder="Chọn" value={general.extensionPunchMode}
      options={punchModes.filter(({ value }) => value !== "by_reason")} onValueChange={value => setGeneral({ ...general, extensionPunchMode: value as RequestRules["extensionPunchMode"] })} />
  </Row>;

  // The history has its own filter form, so it stays outside this one.
  return <>
    <form className="system-settings-form is-short" aria-busy={saving} onSubmit={event => { event.preventDefault(); save(); }}>
      <div className={`system-settings-content ${css.general}`}>
        <button type="button" className={css.historyLink} onClick={() => setHistory(true)}><Clock size={14} />Lịch sử hoạt động</button>
        {sections.map(section => {
          const { type, title, use, time, describe, longLeave, catalog } = section;
          const rule = general.types[type];
          return <section className="system-settings-card" aria-labelledby={`settings-${type}`} key={type}>
            <header><h2 id={`settings-${type}`}>{title}</h2></header>
            <Toggle label={`Sử dụng đơn ${use}`} hint={type === "shift_registration" ? "Khi tắt, nhân viên sẽ không tạo được đơn đăng ký ca" : "Hãy tắt nó nếu công ty bạn không sử dụng đơn này"}
              checked={rule.enabled} onChange={value => setRule(type, { enabled: value })} />
            {rule.enabled && <div className={css.indented}>
              {type !== "checkin_out" && <Days label={`Số ngày tối thiểu tính đến thời điểm ${time}, nhân viên có thể làm đơn`} hint={minimumHint(section)} placeholder="Số ngày tối thiểu"
                value={rule.minDays} onChange={minDays => setRule(type, { minDays })} />}
              <Days label={`Số ngày tối đa tính từ thời điểm ${time}, nhân viên được phép làm đơn`} hint={maximumHint(section)} placeholder="Số ngày"
                value={rule.maxDays} onChange={maxDays => setRule(type, { maxDays })} />
              <Toggle label={`Mô tả đơn ${describe}${type === "checkin_out" ? "" : " khi tạo đơn"}`} hint="Khi bật cài đặt này, nhân sự tạo đơn cần phải nhập nội dung mô tả thì hệ thống mới ghi nhận tạo mới thành công"
                checked={rule.descriptionRequired} onChange={descriptionRequired => setRule(type, { descriptionRequired })} />
              {longLeave && <Toggle label={`Không cho phép tạo đơn ${longLeave} khi nhân sự đang nghỉ dài hạn`}
                hint={`Khi bật, nhân sự không thể tạo đơn ${longLeave} có ngày rơi vào thời gian đang Nghỉ không lương dài hạn, Nghỉ đi nghĩa vụ quân sự, Nghỉ đi học hoặc Nghỉ ốm đau (xác định theo Quá trình công tác). Không áp dụng cho trạng thái Nghỉ thai sản`}
                checked={rule.blockLongLeave} onChange={blockLongLeave => setRule(type, { blockLongLeave })} />}
              {type === "overtime" && overtime}
              {type === "shift_extension" && extension}
              {catalog && <Row label={catalog.label}><Link className={`icon-button ${css.openCatalog}`} href={catalog.href} aria-label={`Mở danh mục ${catalog.label}`}><ArrowSquareOut size={18} /></Link></Row>}
            </div>}
          </section>;
        })}
        <section className="system-settings-card" aria-labelledby="settings-other">
          <header><h2 id="settings-other">Cài đặt khác</h2></header>
          <Toggle label="Không cho phép người dùng sửa đơn khi đã quá thời gian tạo đơn" hint="Khi bật cài đặt này, nhân sự không thể sửa lại đơn mà mình đã tạo nếu như thời điểm sửa nằm ngoài thời gian được phép tạo đơn."
            checked={general.blockLateEdit} onChange={blockLateEdit => setGeneral({ ...general, blockLateEdit })} />
        </section>
      </div>
      <footer className="system-settings-submit-bar">
        <button className="primary-button" disabled={saving}>{saving ? "ĐANG LƯU…" : "CẬP NHẬT"}</button>
        {message && <span role={message.ok ? "status" : "alert"} className={message.ok ? undefined : css.error}>{message.text}</span>}
      </footer>
    </form>
    {history && <EmploymentReasonHistoryDialog item={{ id: "general", name: "Cài đặt chung" }} load={requestSettingsHistoryAction} onClose={() => setHistory(false)} />}
  </>;
}
