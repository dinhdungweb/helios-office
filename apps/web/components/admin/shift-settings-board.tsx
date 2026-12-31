"use client";

import { startTransition, useActionState, useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FormSwitch } from "@/components/ui/form-controls";
import { AssignmentMultiSelect } from "@/components/hcns/assignment-multi-select";
import { ModalDialog, StateBlock } from "@/components/ui/primitives";
import { archiveShiftAction, deleteShiftAction, restoreShiftAction, saveShiftAction, type ShiftActionResult } from "@/lib/shift-actions";
import { minuteToTime, timeToMinute, type AttendancePolicy, type ShiftRecord, type ShiftSettingsData } from "@/lib/shift-format";
import { Export, Plus, Trash, X } from "@/lib/icons";
import { shiftHours, overtimeUnits, mainShiftHours } from "@/lib/shift-duration";
import { ShiftImportMenu } from "./shift-import-menu";
import styles from "./shift-settings-board.module.css";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

const LATE_MODE_LABELS = { full: "Tính toàn bộ phút", excess: "Chỉ tính phần vượt ngưỡng" } as const;
const MISSING_LABELS = { pending: "0 công, chờ giải trình", half: "Nửa công", scheduled: "Lấy giờ chuẩn của ca" } as const;

type Target = { id: string; name: string };
type SegmentRow = { start: string; end: string; units: string };

const MID_OVERTIME_LABELS = { reject: "Không chấp nhận", auto: "Tự động tính", request: "Tính theo đơn làm thêm" } as const;

function initialSegments(shift: ShiftRecord | null): SegmentRow[] {
  if (shift?.segments?.length) return shift.segments.map((item) => ({ start: minuteToTime(item.startMinute), end: minuteToTime(item.endMinute), units: String(item.workUnits) }));
  return [{ start: "08:00", end: "12:00", units: "0.5" }, { start: "13:30", end: "17:30", units: "0.5" }];
}

// Minutes of a row, and whether it ends the next day (Qua ngày), as 1Office shows them.
function rowSpan(row: SegmentRow) {
  const start = timeToMinute(row.start);
  const end = timeToMinute(row.end);
  if (start === null || end === null || start === end) return null;
  return { minutes: (end - start + 1440) % 1440, overnight: end < start };
}

type OvertimeRow = { start: string; nextDay: boolean; end: string; mode: "work" | "leave"; units: string };

function initialOvertime(shift: ShiftRecord | null): OvertimeRow[] {
  return (shift?.overtimeSegments ?? []).map((item) => ({ start: minuteToTime(item.startMinute), nextDay: item.nextDay, end: minuteToTime(item.endMinute), mode: item.mode, units: item.workUnits === null ? "" : String(item.workUnits) }));
}

// AT-30 1Office "Ca làm thêm": Từ giờ (Hôm nay / Hôm sau), Đến giờ, Qua ngày, Kiểu, Số giờ, Số công.
function OvertimeTable({ rows, onChange }: { rows: OvertimeRow[]; onChange: (rows: OvertimeRow[]) => void }) {
  const set = (index: number, patch: Partial<OvertimeRow>) => onChange(rows.map((row, at) => {
    if (at !== index) return row;
    const next = { ...row, ...patch };
    if ("start" in patch || "end" in patch) {
      const span = rowSpan(next);
      next.units = span ? String(overtimeUnits(span.minutes)) : "";
    }
    return next;
  }));
  const hours = rows.reduce((sum, row) => sum + shiftHours(rowSpan(row)?.minutes ?? 0), 0);
  const units = rows.reduce((sum, row) => sum + (row.units === "" ? overtimeUnits(rowSpan(row)?.minutes ?? 0) : Number(row.units)), 0);
  return (
    <div className={styles.overtime}>
      <table>
        <thead>
          <tr>
            <th scope="col">Từ giờ *</th>
            <th scope="col"><span className="sr-only">Ngày</span></th>
            <th scope="col">Đến giờ *</th>
            <th scope="col">Qua ngày</th>
            <th scope="col">Kiểu</th>
            <th scope="col">Số giờ</th>
            <th scope="col">Số công</th>
            <th scope="col"><span className="sr-only">Xoá</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const span = rowSpan({ start: row.start, end: row.end, units: "" });
            return (
              <tr key={index}>
                <td><input aria-label={`Từ giờ làm thêm ${index + 1}`} required={!!row.end} type="time" value={row.start} onChange={(event) => set(index, { start: event.target.value })} /></td>
                <td>
                  <select aria-label={`Ngày của làm thêm ${index + 1}`} title={row.nextDay ? "Ngày kế tiếp sau ngày bắt đầu ca chính" : "Ngày bắt đầu của ca chính"} value={row.nextDay ? "next" : "same"} onChange={(event) => set(index, { nextDay: event.target.value === "next" })}>
                    <option value="same">Hôm nay</option>
                    <option value="next">Hôm sau</option>
                  </select>
                </td>
                <td><input aria-label={`Đến giờ làm thêm ${index + 1}`} required={!!row.start} type="time" value={row.end} onChange={(event) => set(index, { end: event.target.value })} /></td>
                <td><input readOnly aria-label={`Qua ngày làm thêm ${index+1}`} value={span?.overnight ? "Có" : "Không"}/></td>
                <td>
                  <select aria-label={`Kiểu làm thêm ${index + 1}`} value={row.mode} onChange={(event) => set(index, { mode: event.target.value === "leave" ? "leave" : "work" })}>
                    <option value="work">Tính công</option>
                    <option value="leave">Nghỉ bù</option>
                  </select>
                </td>
                <td><input aria-label={`Số giờ làm thêm ${index+1}`} placeholder="Số giờ" readOnly value={span ? shiftHours(span.minutes) : ""}/></td>
                <td><input aria-label={`Số công làm thêm ${index + 1}`} placeholder="Số công" readOnly type="number" value={row.units || (span ? overtimeUnits(span.minutes) : "")} /></td>
                <td>
                  <button aria-label={`Xoá làm thêm ${index + 1}`} className="shift-segment-remove" type="button" onClick={() => onChange(rows.filter((_, at) => at !== index))}>
                    <X aria-hidden="true" size={14} />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4}>
              <button aria-label="Thêm ca làm thêm" className="shift-segment-add" disabled={rows.length >= 6} type="button" onClick={() => onChange([...rows, { start: "", nextDay: false, end: "", mode: "work", units: "" }])}>
                <Plus aria-hidden="true" size={14} />
              </button>
            </td>
            <td>Tổng</td>
            <td><input aria-label="Tổng giờ làm thêm" readOnly value={hours ? Number(hours.toFixed(2)) : ""}/></td>
            <td><input aria-label="Tổng công làm thêm" readOnly value={Number(units.toFixed(5))}/></td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

// AT-30 1Office "Nhiều khoảng làm việc": Từ giờ, Đến giờ, Qua ngày, Số giờ, Số công per row.
function SegmentTable({ rows, onChange }: { rows: SegmentRow[]; onChange: (rows: SegmentRow[]) => void }) {
  const set = (index: number, patch: Partial<SegmentRow>) => onChange(rows.map((row, at) => (at === index ? { ...row, ...patch } : row)));
  const hours = rows.reduce((sum, row) => sum + (rowSpan(row)?.minutes ?? 0), 0) / 60;
  const units = rows.reduce((sum, row) => sum + (Number(row.units) || 0), 0);
  return (
    <div className="shift-segments">
      <table>
        <thead>
          <tr>
            <th scope="col">Từ giờ *</th>
            <th scope="col">Đến giờ *</th>
            <th scope="col">Qua ngày</th>
            <th scope="col">Số giờ</th>
            <th scope="col">Số công *</th>
            <th scope="col"><span className="sr-only">Xoá</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const span = rowSpan(row);
            return (
              <tr key={index}>
                <td><input aria-label={`Từ giờ khoảng ${index + 1}`} required type="time" value={row.start} onChange={(event) => set(index, { start: event.target.value })} /></td>
                <td><input aria-label={`Đến giờ khoảng ${index + 1}`} required type="time" value={row.end} onChange={(event) => set(index, { end: event.target.value })} /></td>
                <td>{span?.overnight ? "Có" : "Không"}</td>
                <td>{span ? Math.round((span.minutes / 60) * 100) / 100 : ""}</td>
                <td><input aria-label={`Số công khoảng ${index + 1}`} max="3" min="0.01" required step="0.01" type="number" value={row.units} onChange={(event) => set(index, { units: event.target.value })} /></td>
                <td>
                  <button aria-label={`Xoá khoảng ${index + 1}`} className="shift-segment-remove" disabled={rows.length <= 2} type="button" onClick={() => onChange(rows.filter((_, at) => at !== index))}>
                    <X aria-hidden="true" size={14} />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3}>
              <button className="shift-segment-add" disabled={rows.length >= 6} type="button" onClick={() => onChange([...rows, { start: rows[rows.length - 1]?.end ?? "08:00", end: "", units: "0.5" }])}>
                <Plus aria-hidden="true" size={14} /> Thêm khoảng
              </button>
            </td>
            <td><strong>Tổng: {Math.round(hours * 100) / 100}</strong></td>
            <td><strong>{Math.round(units * 100) / 100}</strong></td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function ShiftDialog({
  onClose,
  policy,
  shift,
  departments,
  positions,
  jobTitles,
  levels,
  scopeOptions,
  locations
}: {
  onClose: () => void;
  policy: AttendancePolicy;
  shift: ShiftRecord | null;
  departments: Target[];
  positions: Target[];
  jobTitles: Target[];
  levels: Target[];
  scopeOptions: {value:string;label:string}[];
  locations: Array<Target & { kind: "gps" | "wifi" }>;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [state, formAction, isPending] = useActionState(saveShiftAction, null);
  const [detect,setDetect] = useState(shift?.autoDetect ?? false);
  const [detectDepartments,setDetectDepartments] = useState(shift?.applyDepartmentIds ?? []);
  const [detectPositions,setDetectPositions] = useState(shift?.applyPositionIds ?? []);
  const [detectTitles,setDetectTitles] = useState(shift?.applyJobTitleIds ?? []);
  const detectionFields = [
    { name: "applyDepartmentIds", label: "Phòng ban", items: departments, ids: detectDepartments, update: setDetectDepartments },
    { name: "applyPositionIds", label: "Vị trí", items: positions, ids: detectPositions, update: setDetectPositions },
    { name: "applyJobTitleIds", label: "Chức vụ", items: jobTitles, ids: detectTitles, update: setDetectTitles },
  ];
  const [checkoutIds, setCheckoutIds] = useState(shift?.autoCheckoutPositionIds ?? []);
  const [scopeIds,setScopeIds]=useState(shift?.automationTargets ?? []);
  const [levelIds, setLevelIds] = useState(shift?.autoCheckoutLevelIds ?? []);
  const [checkoutEnabled, setCheckoutEnabled] = useState(checkoutIds.length + levelIds.length > 0);
  const [checkoutError, setCheckoutError] = useState(false);
  // Dispatched by hand: a form `action` makes React reset every field after the submit, so a
  // rejected save would wipe what HR typed (Mã ca, Tên ca…).
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (checkoutEnabled && !checkoutIds.length && !levelIds.length) {
      setCheckoutError(true);
      return;
    }
    if (!multi && inconsistent) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  };
  const [flex, setFlex] = useState<string>(shift?.flexMode ?? "none");
  const [type, setType] = useState(shift?.type ?? "fixed");
  const [sites, setSites] = useState(shift?.locationIds ?? []);
  const [midPunch, setMidPunch] = useState(shift?.midShiftPunchRequired ?? false);
  const [crossDay, setCrossDay] = useState(shift ? String(shift.endMinute < shift.startMinute) : "");
  const [times, setTimes] = useState({
    start: minuteToTime(shift?.startMinute),
    end: minuteToTime(shift?.endMinute),
    breakStart: minuteToTime(shift?.breakStartMinute),
    breakEnd: minuteToTime(shift?.breakEndMinute),
    punchBefore: minuteToTime(shift?.punchWindowBeforeMinutes),
    punchAfter: minuteToTime(shift?.punchWindowAfterMinutes),
    midIn: minuteToTime(shift?.midShiftCheckinWindowMinutes),
    midOut: minuteToTime(shift?.midShiftCheckoutWindowMinutes),
  });
  const clockField = (key: keyof typeof times) => ({
    name: key,
    value: times[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const next = {...times, [key]: event.target.value};
      setTimes(next);
      if (key === "start" || key === "end") {
        setCrossDay(next.start && next.end ? String(next.end < next.start) : "");
      }
    },
  });
  const start = timeToMinute(times.start), end = timeToMinute(times.end);
  const duration = mainShiftHours(start, end, timeToMinute(times.breakStart), timeToMinute(times.breakEnd));
  const inconsistent = start !== null && end !== null && crossDay !== String(end < start);
  const [multi, setMulti] = useState(Boolean(shift?.segments?.length));
  const [segments, setSegments] = useState<SegmentRow[]>(() => initialSegments(shift));
  const [overtime, setOvertime] = useState<OvertimeRow[]>(() => shift?.overtimeSegments?.length ? initialOvertime(shift) :
    [{start:"",end:"",nextDay:false,mode:"work",units:""}]);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    if (state?.ok) {
      router.refresh();
      onClose();
    }
  }, [onClose, router, state]);

  return (
    <ModalDialog className={styles.editor} ref={dialogRef} title={shift?.id ? "Sửa ca làm việc" : "Tạo mới ca làm việc"} onCloseRequest={onClose} onCancel={onClose}>
      <form className={styles.form} onSubmit={submit} onInvalid={event=>{
        const section = (event.target as HTMLElement).closest("details");
        if(section) section.open=true;
      }}>
        <input name="shiftId" type="hidden" value={shift?.id ?? ""} />
        <div className={styles.scroll}>
        <details open>
          <summary>Thông tin chung</summary>
          <div className={styles.identity}>
            <label><input defaultValue={shift?.code} maxLength={100} name="code" placeholder=" " required/><span>Mã ca <sup>*</sup></span></label>
            <label><input defaultValue={shift?.name} minLength={2} name="name" placeholder=" " required/><span>Tên ca <sup>*</sup></span></label>
          </div>
          <div className={styles.toggles}>
            <FormSwitch checked={multi} name="multiSegment" label="Nhiều khoảng làm việc" onChange={event=>{setMulti(event.target.checked); if(event.target.checked) setType("fixed");}}/>
            <input type="hidden" name="hasActiveControl" value="1"/>
            <FormSwitch name="active" label="Hoạt động" defaultChecked={shift?.status !== "archived"}/>
          </div>
          <div className={styles.caption}>Ca chính</div>
          {multi ? (
            <div className="shift-dialog-wide">
              <input name="segments" type="hidden" value={JSON.stringify(segments)} />
              <SegmentTable rows={segments} onChange={setSegments} />
            </div>
          ) : (
            <div className={styles.clocks}>
              <label><input {...clockField("start")} required type="time"/><span>Giờ vào</span></label>
              <label><input {...clockField("end")} required type="time"/><span>Giờ ra</span></label>
              <label><select required value={crossDay} onChange={e=>setCrossDay(e.target.value)}>
                <option value="" disabled></option><option value="false">Không</option><option value="true">Có</option>
              </select><span>Qua ngày <sup>*</sup></span></label>
              <label><input {...clockField("breakStart")} type="time"/><span>Giờ nghỉ</span></label>
              <label><input {...clockField("breakEnd")} type="time"/><span>Kết thúc nghỉ</span></label>
            </div>
          )}
          {!multi && inconsistent && <p role="alert">Qua ngày không khớp giờ vào và giờ ra.</p>}
          <div className={styles.hours}>
            <label><input type="time" {...clockField("punchBefore")} max="12:00"/><span>Check in trước</span></label>
            <label><input type="time" {...clockField("punchAfter")} max="12:00"/><span>Check out sau</span></label>
            {!multi && (type === "flexible" ?
              <label><input defaultValue={shift?.type === "flexible" ? shift.requiredMinutes / 60 : 8} min="0.5" name="requiredHours" step="0.5" type="number"/><span>Số giờ cần làm *</span></label> :
              <label><input readOnly value={duration ?? ""} placeholder=" "/><span>Tổng giờ</span></label>)}
            {!multi && <label><input defaultValue={shift?.workUnits ?? 1} max="3" min="0.25" name="workUnits" step="0.00001" required type="number"/><span>Tổng công <sup>*</sup></span></label>}
          </div>
          {type === "fixed" && <>
            <div className={styles.caption} title="Tính công cộng vào giờ làm thêm, Nghỉ bù cộng vào quỹ nghỉ bù">Ca làm thêm</div>
            <input name="overtimeSegments" type="hidden" value={JSON.stringify(overtime)}/>
            <OvertimeTable rows={overtime} onChange={setOvertime}/>
            {shift?.overtimeOnShiftDate != null && <input type="hidden" name="overtimeDateSpecified" value="1" />}
            <label className={styles.overtimeDate}><input defaultChecked={shift?.overtimeOnShiftDate ?? false} name="overtimeOnShiftDate" type="checkbox"/>Tính giờ ca làm thêm theo ngày của ca chính</label>
          </>}
        </details>
        <details open className={styles.flex}>
          <summary>Linh hoạt ca</summary>
          {type === "fixed" && !multi && <label className={styles.select}>
            <select name="flexMode" value={flex} onChange={e=>setFlex(e.target.value)}>
              <option value="none">Không áp dụng</option>
              <option value="with_break">Áp dụng cho giờ vào và giờ nghỉ của ca</option>
              <option value="shift">Chỉ áp dụng cho giờ vào của ca</option>
            </select><span>Áp dụng giờ linh hoạt</span>
          </label>}
          {type === "fixed" && !multi && flex !== "none" && <div className={styles.pair}>
            <label><input type="time" name="flexAfter" defaultValue={minuteToTime(shift?.flexAfterMinutes ?? 0)}/><span>Linh hoạt sau giờ vào</span></label>
            <label><input type="time" name="flexBefore" defaultValue={minuteToTime(shift?.flexBeforeMinutes ?? 0)}/><span>Linh hoạt trước giờ vào</span></label>
          </div>}
          <FormSwitch label="Tính toán lại phép dựa theo giờ linh hoạt" name="timeChangeLeave" defaultChecked={shift?.timeChangeLeave ?? false}/>
          <FormSwitch label="Linh hoạt giờ vào nửa ca còn lại khi nghỉ nửa ca đầu" name="flexAfterLeave" defaultChecked={shift?.flexAfterLeave ?? false}/>
        </details>
        <details className="shift-dialog-overrides" open>
          <summary>Tự động nhận biết ca và đối tượng áp dụng</summary>
          <div className={styles.automatic}>
          <FormSwitch name="autoDetect" label="Tự động nhận biết theo phòng ban, vị trí"
            checked={detect} onChange={event=>setDetect(event.target.checked)}/>
          {detect && <div className={styles.detection}>
            {detectionFields.map(field => <div key={field.name}>
              <AssignmentMultiSelect plainList label={field.label}
                options={field.items.map(item=>({value:item.id,label:item.name}))}
                value={field.ids} onChange={field.update}/>
              {field.ids.map(id=><input key={id} type="hidden" name={field.name} value={id}/>)}
            </div>)}
          </div>}
          <FormSwitch name="autoOnHoliday" label="Ca tự động áp dụng cho ngày nghỉ lễ" defaultChecked={shift?.autoOnHoliday ?? false} />
          <FormSwitch name="autoAttendance" label="Chấm công tự động" defaultChecked={shift?.autoAttendance ?? false} />
          <FormSwitch label="Checkout tự động áp dụng cho vị trí" checked={checkoutEnabled}
            onChange={event=>{setCheckoutEnabled(event.target.checked);setCheckoutError(false);}}/>
          <AssignmentMultiSelect label="Vị trí" disabled={!checkoutEnabled}
            options={positions.map(p=>({value:p.id,label:p.name}))}
            value={checkoutEnabled ? checkoutIds : []} onChange={ids=>{setCheckoutIds(ids);setCheckoutError(false);}}/>
          {checkoutEnabled && !levels.length && !levelIds.length ? (
            <small role="status">Chưa có cấp bậc để chọn. Chọn vị trí hoặc kiểm tra danh mục Cấp bậc trong cài đặt nhân sự.</small>
          ) : <AssignmentMultiSelect label="Cấp bậc" disabled={!checkoutEnabled}
            options={levels.map(level=>({value:level.id,label:level.name}))}
            value={checkoutEnabled ? levelIds : []} onChange={ids=>{setLevelIds(ids);setCheckoutError(false);}}/>}
          {checkoutEnabled && levelIds.map(id=><input key={id} type="hidden" name="autoCheckoutLevelIds" value={id}/>)}
          {checkoutEnabled && checkoutIds.map(id=><input key={id} type="hidden" name="autoCheckoutPositionIds" value={id}/>)}
          <AssignmentMultiSelect label="Đối tượng áp dụng" options={scopeOptions} value={scopeIds} onChange={setScopeIds}/>
          {scopeIds.map(id=><input type="hidden" key={id} name="automationTargets" value={id}/>)}
          {checkoutError && <span role="alert">Chọn ít nhất một vị trí hoặc cấp bậc để tự động chốt giờ ra.</span>}
        </div>

        </details>

        <details open className={styles.between}>
          <summary>Cài đặt giữa ca</summary>
          <FormSwitch checked={midPunch} onChange={e=>setMidPunch(e.target.checked)} label="Bắt buộc chốt giữa ca" name="midShiftPunchRequired"/>
          <fieldset>
            <legend>Giờ làm thêm giữa ca</legend>
            {(Object.keys(MID_OVERTIME_LABELS) as Array<keyof typeof MID_OVERTIME_LABELS>).map(mode=>(
              <label key={mode}><input defaultChecked={(shift?.midShiftOvertimeMode ?? "reject") === mode} name="midShiftOvertimeMode" type="radio" value={mode}/>{MID_OVERTIME_LABELS[mode]}</label>
            ))}
          </fieldset>
          <FormSwitch disabled={!midPunch} name="midShiftLateEarly" label="Tính thời gian đi muộn, về sớm giữa ca" defaultChecked={shift?.midShiftLateEarly ?? false}/>
          <div className={styles.pair}>
            <label><input disabled={!midPunch} {...clockField("midOut")} type="time" max="12:00"/><span>Check out cuối ca đầu</span></label>
            <label><input disabled={!midPunch} {...clockField("midIn")} type="time" max="12:00"/><span>Check in đầu ca sau</span></label>
          </div>
          <label className={styles.select}><input defaultValue={shift?.description ?? ""} maxLength={500} name="description" placeholder="Nhập ghi chú..."/><span>Ghi chú</span></label>
        </details>
        <details open>
          <summary>Chấm công qua ứng dụng</summary>
          <div className={styles.automatic}>
            {(["gps","wifi"] as const).map(kind=>{
              const options=locations.filter(item=>item.kind===kind).map(item=>({value:item.id,label:item.name}));
              const ids=new Set(options.map(item=>item.value));
              return <AssignmentMultiSelect key={kind} plainList label={kind==="gps"?"Chấm công qua GPS":"Chấm công qua wifi"}
                options={options} value={sites.filter(id=>ids.has(id))}
                onChange={next=>setSites(old=>[...old.filter(id=>!ids.has(id)),...next])}/>;
            })}
            {sites.map(id=><input type="hidden" name="locationIds" key={id} value={id}/>)}
          </div>
        </details>
        <details className="shift-dialog-overrides" open={Boolean(shift && (shift.lateGraceMinutes !== null || shift.earlyGraceMinutes !== null || shift.lateCountMode || shift.missingPunchMode))}>
          <summary>Quy tắc riêng của ca (để trống = theo chính sách chung)</summary>
          <div className="shift-dialog-grid">
          <label className="account-dialog-field">
            <span>Loại ca</span>
            <select disabled={multi} name="type" value={type} onChange={(event) => setType(event.target.value as typeof type)}>
              <option value="fixed">Cố định (giờ vào/ra cố định)</option>
              <option value="flexible">Linh hoạt (đủ số giờ trong khung)</option>
            </select>
          </label>
          <label className="account-dialog-field">
            <span>Màu trên lịch</span>
            <input defaultValue={shift?.color ?? "#2563eb"} name="color" type="color" />
          </label>

            <label className="account-dialog-field">
              <span>Cho phép đi muộn (phút) — chung: {policy.lateGraceMinutes}</span>
              <input defaultValue={shift?.lateGraceMinutes ?? ""} max="120" min="0" name="lateGraceMinutes" type="number" />
            </label>
            <label className="account-dialog-field">
              <span>Cho phép về sớm (phút) — chung: {policy.earlyGraceMinutes}</span>
              <input defaultValue={shift?.earlyGraceMinutes ?? ""} max="120" min="0" name="earlyGraceMinutes" type="number" />
            </label>
            <label className="account-dialog-field">
              <span>Muộn/sớm vượt ngưỡng</span>
              <select defaultValue={shift?.lateCountMode ?? ""} name="lateCountMode">
                <option value="">Theo chính sách ({LATE_MODE_LABELS[policy.lateCountMode]})</option>
                <option value="full">{LATE_MODE_LABELS.full}</option>
                <option value="excess">{LATE_MODE_LABELS.excess}</option>
              </select>
            </label>
            <label className="account-dialog-field">
              <span>Quên chấm vào/ra</span>
              <select defaultValue={shift?.missingPunchMode ?? ""} name="missingPunchMode">
                <option value="">Theo chính sách ({MISSING_LABELS[policy.missingPunchMode]})</option>
                <option value="pending">{MISSING_LABELS.pending}</option>
                <option value="half">{MISSING_LABELS.half}</option>
                <option value="scheduled">{MISSING_LABELS.scheduled}</option>
              </select>
            </label>
          </div>
        </details>

        </div>
        {state && !state.ok ? <p className="account-dialog-error" role="alert">{state.error}</p> : null}
        <div className="account-dialog-actions">
          <button className="secondary-button" type="button" onClick={onClose}>HỦY BỎ</button>
          <button className="primary-button" disabled={isPending || (!multi && inconsistent)} type="submit">{isPending ? "ĐANG LƯU..." : "CẬP NHẬT"}</button>
        </div>
      </form>
    </ModalDialog>
  );
}

// AT-05: shift catalogue. Shifts in use are archived rather than deleted.
const columns = [
  "Mã ca", "Tên ca", "Giờ vào", "Giờ ra", "Giờ nghỉ", "Kết thúc nghỉ", "Check in trước", "Check out sau",
  "Tổng giờ", "Tổng công", "Trạng thái", "Kiểu linh hoạt", "Linh hoạt sau checkin", "Linh hoạt trước checkin",
  "Qua ngày", "Tính thời gian đi muộn, về sớm giữa ca", "Giờ làm thêm giữa ca", "Bắt buộc chốt giữa ca",
  "Check in đầu ca sau", "Check out cuối ca đầu", "Ca tự động áp dụng cho nghỉ lễ", "Chấm công tự động",
  "Checkout tự động áp dụng cho vị trí", "Tự động nhận ca", "Nhiều khoảng làm việc", "Tính giờ ca làm thêm theo ngày của ca chính",
  "Vị trí định vị", "Địa chỉ chấm Wifi", "Đối tượng áp dụng ca", "Tính toán lại phép dựa theo giờ linh hoạt",
  "Linh hoạt giờ vào nửa ca còn lại khi nghỉ nửa ca đầu",
] as const;
const widths = [152,257,72,68,76,101,108,108,77,88,132,124,146,155,82,232,174,146,137,149,195,136,219,119,151,265,288,271,144,241,299];
const centered = new Set([2,3,4,5,6,7,10,12,13,18,19,28]);
type Catalog = Extract<ShiftSettingsData,{source:"api"}>;
const yesNo = (value?:boolean) => value ? "Có" : "Không";
function shiftScopes(data:Catalog) {
  const items=(kind:string,label:string,rows:Target[])=>rows.map(r=>({value:"@"+kind+":"+r.id,label:r.name+" · "+label}));
  return [...items("department","Phòng ban",data.departments),...items("position","Vị trí",data.positions),
    ...items("jobTitle","Chức vụ",data.jobTitles??[]),...items("level","Cấp bậc",data.levels??[])];
}
function shiftCells(shift: ShiftRecord, data: Catalog) {
  const clock = (value: number | null | undefined) => value == null ? "--" : minuteToTime(value);
  const duration = (value: number | null | undefined) => value ? clock(value) : "--";
  const names = (targets: Target[], ids: string[] = []) => targets.filter(t => ids.includes(t.id)).map(t => t.name);
  const places = (kind: "gps"|"wifi") => names(data.locations.filter(l => l.kind === kind),shift.locationIds).join(", ") || "--";
  const group = shift.automationTargets?.length ? shiftScopes(data).filter(o=>shift.automationTargets?.includes(o.value)).map(o=>o.label) : [];
  const detected = [...names(data.departments,shift.applyDepartmentIds),...names(data.positions,shift.applyPositionIds),...names(data.jobTitles??[],shift.applyJobTitleIds)];
  const checkout = [...names(data.positions,shift.autoCheckoutPositionIds),...names(data.levels ?? [],shift.autoCheckoutLevelIds)];
  const between = {auto:"Tự động tính",request:"Tính theo đơn làm thêm",reject:"Không chấp nhận"};
  const values = [
    shift.code,shift.name,clock(shift.startMinute),clock(shift.endMinute),clock(shift.breakStartMinute),clock(shift.breakEndMinute),
    duration(shift.punchWindowBeforeMinutes),
    duration(shift.punchWindowAfterMinutes),
    shiftHours(shift.requiredMinutes),Number(shift.workUnits.toFixed(2)),shift.status==="active"?"Hoạt động":"Không hoạt động",
    shift.flexMode==="with_break"?"Áp dụng cho giờ vào và giờ nghỉ của ca":shift.flexMode==="shift"?"Chỉ áp dụng cho giờ vào của ca":shift.type==="flexible"?"Linh hoạt":"Không áp dụng",
    duration(shift.flexAfterMinutes),duration(shift.flexBeforeMinutes),
    shift.importBlankOvernight ? "--" : yesNo(shift.endMinute<=shift.startMinute),
    yesNo(shift.midShiftLateEarly),
    shift.importBlankMidOvertime ? "--" : between[shift.midShiftOvertimeMode ?? "reject"],
    yesNo(shift.midShiftPunchRequired),duration(shift.midShiftCheckinWindowMinutes),duration(shift.midShiftCheckoutWindowMinutes),
    yesNo(shift.autoOnHoliday),yesNo(shift.autoAttendance),yesNo(Boolean(shift.autoCheckoutPositionIds?.length || shift.autoCheckoutLevelIds?.length)),
    shift.autoDetect ? detected.join(", ") || "Tất cả" : "--",yesNo(Boolean(shift.segments?.length)),shift.overtimeOnShiftDate == null ? "--" : yesNo(shift.overtimeOnShiftDate),
    places("gps"),places("wifi"),group.join(", "),yesNo(shift.timeChangeLeave),yesNo(shift.flexAfterLeave),
  ];
  const tips = new Map<number,string>([
    [1,[shift.usage.companyDefault && "Mặc định công ty",shift.usage.departmentDefaults && ("Mặc định "+shift.usage.departmentDefaults+" phòng ban"),
      shift.segments?.map(s=>clock(s.startMinute)+"–"+clock(s.endMinute)).join(", "),shift.overtimeSegments?.map(s=>"Làm thêm "+clock(s.startMinute)+"–"+clock(s.endMinute)).join(", ")].filter(Boolean).join(" · ")],
    [22,checkout.join(", ")],[28,group.join(", ")],
  ]);
  return {values,tips,group};
}

export async function exportShiftRows(data: Catalog) {
  const ExcelJS = await import("exceljs");
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Sheet1");
  const headers = [...columns.slice(0,23), "Tự động nhận biết theo phòng ban, vị trí", columns[23], "Ghi chú",
    "Vị trí áp dụng cho checkout tự động", "Cấp bậc áp dụng cho checkout tự động",
    ...columns.slice(24), "Các khoảng làm việc", "Các thời gian làm thêm"];
  const sizes = [20.4,38.4,8.4,7.2,9.6,15.6,16.8,15.6,9.6,10.8,18,16.8,25.2,27.6,9.6,45.6,26.4,25.2,22.8,25.2,36,20.4,42,48,18,8.4,42,43.2,25.2,50,46.8,42,50,49.2,50,22.8,50];
  sheet.columns = headers.map((header,i)=>({header,width:sizes[i]}));
  const names = (targets: Target[], ids: string[] = []) => targets.filter(t=>ids.includes(t.id)).map(t=>t.name).join("; ") || null;
  const blank = (v: string | number) => v === "--" || v === "" ? null : v;
  for(const shift of data.shifts) {
    const { values } = shiftCells(shift,data);
    const cells = values.map(blank);
    cells[9] = shift.workUnits;
    const periods = shift.segments ?? [];
    const intervals = periods.map(p=>{
      const hours = ((p.endMinute-p.startMinute+1440)%1440)/60;
      return "- "+minuteToTime(p.startMinute)+"-"+minuteToTime(p.endMinute)+
        " | Qua ngày: "+yesNo(p.endMinute<p.startMinute)+" | Tổng giờ: "+Number(hours.toFixed(4))+
        " | Số công: "+p.workUnits;
    }).join("\n");
    const overtime = (shift.overtimeSegments ?? []).map(p=>{
      const minutes = (p.endMinute - p.startMinute + 1440) % 1440;
      const units = p.workUnits ?? overtimeUnits(minutes);
      return "- "+minuteToTime(p.startMinute)+"-"+minuteToTime(p.endMinute)+" ("+(p.nextDay?"Hôm sau":"Hôm nay")+
        ") | Qua ngày: "+yesNo(p.endMinute < p.startMinute)+" | Loại: "+(p.mode==="leave"?"Nghỉ bù":"Tính công")+
        " | Tổng giờ: "+shiftHours(minutes, 5)+" | Số công: "+units;
    }).join("\n");
    const targets = shiftScopes(data).filter(item=>shift.automationTargets?.includes(item.value))
      .map(item=>item.label.split(" · ")[0]).join("; ");
    cells[28] = targets || null;
    sheet.addRow([...cells.slice(0,23),yesNo(shift.autoDetect),cells[23],shift.description || null,
      names(data.positions,shift.autoCheckoutPositionIds),names(data.levels??[],shift.autoCheckoutLevelIds),
      ...cells.slice(24),intervals || null,overtime || null]);
  }
  if (data.shifts.some(shift => shift.segments?.length)) sheet.getColumn(36).width = 50;
  const edge = { style: "thin" as const };
  sheet.eachRow((row,index)=>row.eachCell({includeEmpty:true},cell=>{
    cell.font = { name:"Arial",size:11,bold:index===1 };
    cell.border = { top:edge,bottom:edge,left:edge,right:edge };
    cell.alignment = { horizontal:index===1?"center":"left",vertical:"middle",wrapText:true };
  }));
  const url = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
  const link = document.createElement("a");
  link.href=url;
  link.download="Danh sách ca làm việc.xlsx";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function ShiftSettingsBoard({ data }: { data: ShiftSettingsData }) {
  const router = useRouter();
  const [selection, setSelection] = useState<string[]>([]);
  const [deleting, setDeleting] = useState<ShiftRecord[]>([]);
  const confirmation = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (deleting.length && !confirmation.current?.open) confirmation.current?.showModal();
  }, [deleting]);
  const [context, setContext] = useState<{row:ShiftRecord;x:number;y:number}|null>(null);
  const [editing, setEditing] = useState<ShiftRecord | "new" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (data.source === "unavailable") {
    return (
      <StateBlock tone="error" title="Chưa kết nối được API chấm công">
        {data.error}
      </StateBlock>
    );
  }

  const run = (action: () => Promise<ShiftActionResult>) =>
    startTransition(async () => {
      setMessage(null);
      const result = await action();
      if (result.ok) router.refresh();
      else setMessage(result.error);
    });

  const selected = data.shifts.filter(s=>selection.includes(s.id)).map(s=>s.id);
  const chosen = data.shifts.filter(s=>selection.includes(s.id));
  const blocked = chosen.some(s=>s.usage.companyDefault || s.usage.departmentDefaults > 0 || s.usage.assignments > 0);
  const remove = (shift: ShiftRecord) => setDeleting([shift]);
  const removeChosen = () => {
    if (!isPending && !blocked && chosen.length) setDeleting(chosen);
  };
  const confirmDeletion = () => {
    if (isPending || !deleting.length) return;
    setDeleting([]);
    startTransition(async () => {
      setMessage(null);
      const remaining = new Set(selected);
      try {
        for (const shift of deleting) {
          const result = await deleteShiftAction(shift.id);
          if (!result.ok) {
            setMessage(shift.code + ": " + result.error);
            break;
          }
          remaining.delete(shift.id);
        }
      } catch {
        setMessage("Không thể hoàn tất thao tác. Kiểm tra lại các ca còn được chọn.");
      } finally {
        setSelection([...remaining]);
        router.refresh();
      }
    });
  };
  const copy = (row:ShiftRecord) => setEditing({...row,id:""});
  const actions = (shift:ShiftRecord, inline = false) => {
    const isDefault = shift.usage.companyDefault || shift.usage.departmentDefaults > 0;
    return <>
      <button type="button" disabled={isPending} onClick={()=>setEditing(shift)}>Sửa</button>
      <button type="button" disabled={isPending || isDefault || shift.usage.assignments>0}
        title={shift.usage.assignments ? "Ca đã được xếp cho nhân sự, hãy lưu trữ" : undefined} onClick={()=>remove(shift)}>Xóa</button>
      <button type="button" onClick={()=>copy(shift)}>Nhân bản</button>
      {inline && (shift.status==="active" ?
        <button type="button" disabled={isPending || isDefault} onClick={()=>run(()=>archiveShiftAction(shift.id))}>Lưu trữ</button> :
        <button type="button" disabled={isPending} onClick={()=>run(()=>restoreShiftAction(shift.id))}>Khôi phục</button>)}
    </>;
  };

  return (
    <section className={`${styles.panel} ${styles.shiftPage}`} aria-label="Ca làm việc">
      <header className={styles.header}>
        {selected.length ? <button type="button" className={styles.tool} disabled={isPending || blocked}
          title={blocked ? "Ca mặc định hoặc đã phân công không thể xóa" : undefined}
          onClick={removeChosen}><Trash size={15} aria-hidden="true"/>Xóa</button> :
          <h2 id="shift-page-title" className={styles.tab}>Ca làm việc</h2>}
        <ToolbarMenu className={styles.tools}><button className={styles.tool} type="button" onClick={() => setEditing("new")}>
          <Plus size={15} aria-hidden="true" />
          Tạo mới
        </button>
        <button type="button" className={styles.tool} disabled={!data.shifts.length} onClick={()=>void exportShiftRows(data).catch(()=>setMessage("Không thể xuất danh sách ca."))}>
          <Export size={15} aria-hidden="true"/>Export
        </button><ShiftImportMenu/></ToolbarMenu>
      </header>
      {message ? <p className="personnel-catalog-message is-error" role="alert">{message}</p> : null}

      <div className={styles.tableShell} tabIndex={0} aria-label="Bảng ca làm việc có thể cuộn ngang">
        <table className={styles.table}>
          <thead><tr>
            <th scope="col" className={styles.check}><input type="checkbox" aria-label="Chọn tất cả ca" disabled={isPending || !data.shifts.length}
              checked={Boolean(selected.length && selected.length===data.shifts.length)}
              onChange={e=>setSelection(e.target.checked ? data.shifts.map(s=>s.id) : [])}/></th>
            {columns.map((label,i)=><th key={label} scope="col" style={{minWidth:widths[i]}} className={centered.has(i)?styles.center:undefined}>{label}</th>)}
          </tr></thead>
          <tbody>
            {data.shifts.map(shift=>{
              const {values,tips,group}=shiftCells(shift,data);
              const show = (x:number,y:number)=>setContext({row:shift,x:Math.max(4,Math.min(x,window.innerWidth-244)),y:Math.max(4,Math.min(y,window.innerHeight-142))});
              return <tr key={shift.id} tabIndex={0} aria-selected={selected.includes(shift.id)}
                className={shift.status==="archived"?styles.archived:undefined}
                onContextMenu={e=>{e.preventDefault();show(e.clientX,e.clientY);}}
                onKeyDown={e=>{if(e.target!==e.currentTarget)return;
                  if(e.key==="ContextMenu" || (e.key==="F10" && e.shiftKey)){e.preventDefault();const r=e.currentTarget.getBoundingClientRect();show(Math.max(8,r.left+40),r.bottom);}
                  if(e.key==="Enter" && !isPending)setEditing(shift);
                }}>
                <td className={styles.check}><input type="checkbox" aria-label={"Chọn "+shift.code} disabled={isPending} checked={selected.includes(shift.id)}
                  onChange={e=>setSelection(e.target.checked?[...selected,shift.id]:selected.filter(id=>id!==shift.id))}/></td>
                {columns.map((key,i)=><td key={key} className={centered.has(i)?styles.center:undefined}
                  title={values[i]===null ? "Chưa có cấu hình tương ứng" : tips.get(i)||undefined}>
                  {i===28 && group.length ? "+"+group.length : values[i]??"--"}
                  {i===31 && <div className={styles.actionBar}>{actions(shift,true)}</div>}
                </td>)}
              </tr>;
            })}
          </tbody>
        </table>
      </div>
      {context && <div className={styles.scrim} onPointerDown={e=>{if(e.target===e.currentTarget)setContext(null);}} onKeyDown={e=>{if(e.key==="Escape")setContext(null);}}>
        <div role="group" aria-label={"Thao tác ca "+context.row.code} className={styles.context} style={{left:context.x,top:context.y}}
          ref={node=>{node?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();}}
          onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setContext(null);}}
          onClick={()=>setContext(null)}>{actions(context.row)}</div></div>}
      <footer className={styles.footer} aria-live="polite">{selected.length ? "Đã chọn "+selected.length+" bản ghi" : <>Hiển thị {data.shifts.length ? `1 - ${data.shifts.length}` : "0"} / {data.shifts.length} bản ghi</>}</footer>

      {deleting.length > 0 && (
        <ModalDialog ref={confirmation} className={styles.deleteDialog} title="Xác nhận"
          aria-describedby="shift-delete-message" onCloseRequest={() => setDeleting([])}
          onCancel={() => setDeleting([])}>
          <form onSubmit={event => { event.preventDefault(); confirmDeletion(); }}>
            <p id="shift-delete-message">{deleting.length === 1
              ? "Bạn có chắc muốn xóa bản ghi này"
              : "Xóa " + deleting.length + " ca đã chọn? " + deleting.map(s => s.code).join(", ")}</p>
            <div>
              <button type="submit" disabled={isPending} className="primary-button">Đồng ý</button>
              <button type="button" autoFocus className="secondary-button" onClick={() => setDeleting([])}>Hủy bỏ</button>
            </div>
          </form>
        </ModalDialog>
      )}
      {editing ? <ShiftDialog jobTitles={data.jobTitles ?? []} scopeOptions={shiftScopes(data)} levels={data.levels ?? []} departments={data.departments} locations={data.locations} policy={data.policy} positions={data.positions} shift={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
    </section>
  );
}
