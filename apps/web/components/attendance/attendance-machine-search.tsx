"use client";
import { RelativeDayInput } from "./relative-day-input";
import type { TabFilterConfig } from "./attendance-tab-form";
import {type ReactNode} from "react";
import {machineColumns} from "./machine-tools";
import {MachineSelect} from "./attendance-machine-select";
import Link from "next/link";
import type { Route } from "next";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FormCheckbox, FormDatePicker } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import { CaretDown, List, MagnifyingGlass, SlidersHorizontal, X } from "@/lib/icons";
import type { DeviceFilterOptions } from "@/lib/attendance-device-api";
import { MACHINE_TYPES, PUNCH_MODES } from "@/lib/attendance-device-format";
import styles from "./attendance-machines.module.css";

type Condition = { relativeTo?:string;sign?:string;offset?:string; field: string; op: string; value?: string | string[]; to?: string };
type Shortcut = { name: string; href: string };
const SCOPE = "/api/user-preferences/attendance.machine.shortcuts";
const FIELDS = [
  ["machineType","Loại máy","set"],["createdById","Người tạo","set"],["createdAt","Ngày tạo","date"],["syncFromDate","Tải từ ngày","date"],["deviceName","Tên máy","phrase"],["deviceId","Mã máy","phrase"],["locationName","Tên địa điểm","phrase"],["storeCode","Mã địa điểm","phrase"],["ipAddress","IP/Domain máy chấm công","phrase"],["connection","Tình trạng","set"],["allowedPunches","Cho phép","set"],["status","Trạng thái","set"],["logCount","Số log","number"],["employeeCount","Số nhân sự","number"],["employeeNames","Nhân sự","phrase"],["employeeId","Nhân sự","set"],["lastSyncAt","Thời gian tải cuối","date"],["today","Ngày hiện tại","relative"]
];
// Keep the ID picker for saved links only. Trial uses a phrase for new searches.
const MACHINE_SEARCH_FIELDS = FIELDS.filter(([key]) => key !== "employeeId");
const EMPTY = [["empty","để trống"],["not_empty","không trống"]];
const OPS: Record<string,string[][]> = {
  relative:[["gte","lớn hơn hoặc bằng"],["lte","nhỏ hơn hoặc bằng"],["gt","lớn hơn"],["lt","nhỏ hơn"],["eq","bằng"]],
  person:[["in","thuộc"],["not_in","không thuộc"]],
  phrase:[["contains","chứa cụm từ"],["not_contains","không chứa cụm từ"]],
  set:[["in","thuộc"],["not_in","không thuộc"],...EMPTY],
  text:[["contains","chứa"],["not_contains","không chứa"],["eq","bằng"],["ne","khác"],...EMPTY],
  number:[["eq","bằng"],["gt","lớn hơn"],["gte","lớn hơn hoặc bằng"],["lt","nhỏ hơn"],["lte","nhỏ hơn hoặc bằng"],["between","thuộc khoảng"],...EMPTY,["ne","khác"]],
  date:[["eq","bằng","Ngày cụ thể"],["before","trước ngày"],["after","sau ngày"],["between","trong khoảng"],["before_today","trước hiện tại","So với hôm nay"],["is_today","là hôm nay"],["after_today","sau ngày hiện tại"],["eq_today","bằng hôm nay"],["prev_week","trong tuần trước","Tuần"],["this_week","trong tuần hiện tại"],["next_week","trong tuần sau"],["prev_month","trong tháng trước","Tháng"],["this_month","trong tháng hiện tại"],["next_month","trong tháng sau"],["prev_year","trong năm trước","Năm"],["this_year","trong năm hiện tại"],["next_year","trong năm sau"],["none","không áp dụng"]]
};
const fold = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[đĐ]/g,"d").toLowerCase();
const automaticColumns = [
 ["code","Mã NV","code"],["name","Họ và tên","fullName"],["start","Bắt đầu","startDate"],["end","Kết thúc","endDate"],["department","Phòng ban","department"],["position","Vị trí","position"],["title","Chức danh","jobTitle"]
];
function readAutomatic(raw: string | null, fields: string[][]): Condition[][] {
  const defaults = [
    [
      { field: "startDate", op: "eq" },
      { field: "jobTitleName", op: "contains" },
    ],
  ];
  if (!raw) return defaults;
  try {
    const input = JSON.parse(raw);
    if (!Array.isArray(input) || !input.length) return defaults;
    return input.map((g) =>
      Array.isArray(g)
        ? g.filter(
            (c) =>
              c &&
              fields.some((f) => f[0] === c.field) &&
              typeof c.op === "string",
          )
        : Object.entries(g).flatMap(([field, value]) => {
            const kind = fields.find((f) => f[0] === field)?.[2];
            if (!kind) return [];
            return [{ field, value, op: OPS[kind][0][0] }];
          }),
    );
  } catch {
    return defaults;
  }
}
function filledCondition(c: Condition) {
  if (c.field === "today" && c.relativeTo !== undefined) return !!c.relativeTo;
  if (
    [
      "is_today",
      "eq_today",
      "before_today",
      "after_today",
      "empty",
      "not_empty",
    ].includes(c.op) ||
    /_(week|month|year)$/.test(c.op)
  )
    return true;
  if (c.op === "none") return false;
  return Array.isArray(c.value) ? c.value.length > 0 : !!c.value?.trim();
}
function readGroups(raw: string | null): Condition[][] {
  try {
    const data: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(data) &&
      data.every(
        (g) =>
          Array.isArray(g) &&
          g.every(
            (c) =>
              c &&
              FIELDS.some((f) => f[0] === c.field) &&
              typeof c.op === "string",
          ),
      )
      ? (data as Condition[][])
      : [[]];
  } catch {
    return [[]];
  }
}
function ChoiceMenu({ label, entries, onSelect, selected, searchable = false }: { label: string; entries: string[][]; selected?: string; onSelect: (value: string)=>void; searchable?: boolean }) {
  const [open,setOpen]=useState(false); const [search,setSearch]=useState(""); const [position,setPosition]=useState({left:0,top:0,maxHeight:400}); const root=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};document.addEventListener("pointerdown",outside);return()=>document.removeEventListener("pointerdown",outside);},[open]);
  return <div className={styles.choice} ref={root} onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();setOpen(false);}}}><button type="button" className={styles.choiceTrigger} aria-label={label} aria-expanded={open} onClick={e=>{const r=e.currentTarget.getBoundingClientRect();const top=Math.min(r.bottom+10,window.innerHeight-200);setPosition({left:Math.max(12,Math.min(r.left,window.innerWidth-280)),top,maxHeight:window.innerHeight-top-12});setSearch("");setOpen(!open);}}>{label}</button>{open ? <div className={styles.choiceMenu} style={position} role="menu" aria-label={label}>{searchable ? <div className={styles.choiceSearch}><input aria-label={`Tìm ${label}`} placeholder="Tìm kiếm" value={search} onChange={e=>setSearch(e.target.value)} /><MagnifyingGlass size={17}/></div> : null}<div>{entries.filter(e=>fold(e[1]).includes(fold(search))).map(e=><div key={e[0]}>{e[2] && ["Ngày cụ thể","So với hôm nay","Tuần","Tháng","Năm"].includes(e[2]) ? <strong>{e[2]}</strong> : null}<button type="button" role="menuitem" className={selected===e[0] ? styles.chosen : ""} onClick={()=>{onSelect(e[0]);setOpen(false);}}>{e[1]}</button></div>)}</div></div> : null}</div>;
}
function MultiChoice({ value, options, onChange, label }: { value: string[]; options: Array<{value:string;label:string}>; onChange:(values:string[])=>void; label:string }) {
  const [open,setOpen]=useState(false);const [search,setSearch]=useState("");const [position,setPosition]=useState({left:0,top:0,width:280});const root=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};document.addEventListener("pointerdown",outside);return()=>document.removeEventListener("pointerdown",outside);},[open]);
  return <div className={styles.multiChoice} ref={root} onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();setOpen(false);}}}><button type="button" className={styles.multiTrigger} aria-label={`Chọn ${label}`} aria-expanded={open} onClick={e=>{const r=e.currentTarget.getBoundingClientRect();setPosition({left:r.left,top:Math.min(r.bottom+8,window.innerHeight-280),width:r.width});setOpen(!open);}}><span>{value.length ? value.map(v=>options.find(o=>o.value===v)?.label ?? v).join(", ") : "Chọn nhiều"}</span><CaretDown size={16}/></button>{open ? <div className={styles.multiMenu} style={position}><input aria-label={`Tìm ${label}`} placeholder="Tìm kiếm" value={search} onChange={e=>setSearch(e.target.value)}/><div>{options.filter(o=>fold(o.label).includes(fold(search))).map(o=><FormCheckbox key={o.value} label={o.label} checked={value.includes(o.value)} onChange={e=>onChange(e.target.checked ? [...value,o.value] : value.filter(v=>v!==o.value))}/>)}</div></div> : null}</div>;
}
function SaveShortcut({href,onClose,children,automatic=false}:{automatic?:boolean;href:string;onClose:()=>void;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);
 const [name,setName]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [urlOnly,toggle]=useState(false),[address,setAddress]=useState(href);
 const params=new URLSearchParams(href.split("?")[1]);
 const [columns,select]=useState((params.get("fields")||"").split(",").filter(Boolean));
 const [sort,sortBy]=useState(params.get("sort")||""),[order,orderBy]=useState(params.get("order")||""),[group,groupBy]=useState(params.get("group")||"");
 const options=automatic?automaticColumns.map(([value,label])=>({value,label})):machineColumns.map(c=>({value:c.key,label:c.label}));
 const sortOptions=automatic?automaticColumns.map(([,label,value])=>({value,label})):options;
 useEffect(()=>{ref.current?.showModal()},[]);
 const save=async()=>{
 setBusy(true);setError("");
 try{
 const url=new URL(urlOnly?address:href,window.location.origin);
 if(url.origin!==window.location.origin||url.pathname!==(automatic?"/user/attendance/timesheet/automatic":"/user/attendance/devices")){setError("Chọn đường dẫn danh sách hiện tại của Helios.");return;}
 if(!urlOnly)for(const [key,v] of Object.entries({...automatic?{...(columns.length?{hide:automaticColumns.slice(2).filter(([key])=>!columns.includes(key)).map(([key])=>key).join(",")}:{})}:{fields:columns.join(",")},sort,order:sort?order||"asc":"",group:automatic?"":group})){if(v)url.searchParams.set(key,v);else url.searchParams.delete(key)}
 const response=await fetch(SCOPE,{cache:"no-store"});if(!response.ok)throw new Error();
 const previous=await response.json();const list:Shortcut[]=Array.isArray(previous.value)?previous.value:[];
 const saved=await fetch(SCOPE,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({value:[...list.filter(s=>s.name!==name.trim()),{name:name.trim(),href:url.pathname+"?"+url.searchParams}].slice(-50)})});
 if(!saved.ok)throw new Error();window.dispatchEvent(new Event("machine-shortcuts"));onClose();
 }catch{setError("Không lưu được lối tắt. Thử lại.")}finally{setBusy(false)}
 };
 return <ModalDialog ref={ref} title="Lưu thông tin tìm kiếm" className={styles.editorDialog+" "+styles.shortcut} onCancel={onClose} onCloseRequest={onClose}>
 <form onSubmit={e=>{e.preventDefault();void save()}}><div className={styles.shortcutBody}>
 <label className={styles.field}><span>Tên lối tắt <b>*</b></span><input required aria-label="Tên lối tắt" value={name} maxLength={100} onChange={e=>setName(e.target.value)}/></label>
 <span>Kiểu lối tắt</span><div className={styles.shortcutTypes}>{["URL","Danh sách đối tượng"].map((s,i)=><label key={s}><input type="radio" name="mode" checked={urlOnly===(i===0)} onChange={()=>toggle(i===0)}/> {s}</label>)}</div>
 {urlOnly?<label className={styles.field}><span>Đường dẫn</span><input required value={address} onChange={e=>setAddress(e.target.value)}/></label>:<>
 <label className={styles.field}><span>Đối tượng <b>*</b></span><input readOnly value={automatic?"Tự động chấm công":"Máy chấm công"}/></label>
 {children}
 <div className={styles.field}><span>Trường hiển thị</span><MultiChoice label="Trường hiển thị" value={columns} onChange={select} options={options}/></div>
 <span>Sắp xếp</span>
 <div className={styles.shortcutSort}><MachineSelect value={sort} label="Theo trường" onChange={sortBy} options={sortOptions}/><MachineSelect value={order} label="Thứ tự" options={[{value:"asc",label:"Tăng dần"},{value:"desc",label:"Giảm dần"}]} onChange={orderBy}/></div>
 <MachineSelect value={automatic?"":group} label="Nhóm theo" options={automatic?[]:options} onChange={groupBy}/>
 </>}
 {error&&<p role="alert" className={styles.error}>{error}</p>}</div>
 <footer className={styles.editorFooter}><button type="button" className="secondary-button" onClick={onClose} disabled={busy}>HỦY BỎ</button><button type="submit" className="primary-button" disabled={busy||!name.trim()}>CẬP NHẬT</button></footer></form></ModalDialog>
}
export function AttendanceMachineViewMenu() {
  const [open,setOpen]=useState(false); const [shortcuts,setShortcuts]=useState<Shortcut[]>([]);
  useEffect(()=>{if(!open)return;const load=()=>void fetch(SCOPE).then(r=>r.ok?r.json():null).then((d:{value?:Shortcut[]}|null)=>setShortcuts(Array.isArray(d?.value)?d.value.filter(s=>typeof s?.name==="string" && typeof s?.href==="string" && s.href.startsWith("/user/attendance/devices?")):[])).catch(()=>{});load();window.addEventListener("machine-shortcuts",load);return()=>window.removeEventListener("machine-shortcuts",load);},[open]);
  return <details className={styles.viewMenu} onToggle={e=>setOpen(e.currentTarget.open)}><summary aria-label="Lối tắt danh sách máy"><List size={17}/></summary><div>{shortcuts.map((s,i)=><Link key={i} href={s.href as Route}>{s.name}</Link>)}</div></details>;
}
export function AttendanceDeviceSearch({
  options,
  automatic,
}: {
  options: DeviceFilterOptions;
  automatic?: TabFilterConfig;
}) {
  const fields = automatic
    ? [
        ...automatic.fields.map((f) =>
          f.field === "positionIds"
            ? ["positionName", f.label, "phrase"]
            : [
                f.field,
                f.label,
                f.kind === "set"
                  ? "person"
                  : f.kind === "text"
                    ? "phrase"
                    : "date",
              ],
        ),
        ["today", "Ngày hiện tại", "relative"],
      ]
    : MACHINE_SEARCH_FIELDS;
  const param = automatic ? "criteria" : "filter";
  const router = useRouter();
  const params = useSearchParams();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState(params.get("q") ?? "");
  const [groups, setGroups] = useState<Condition[][]>(() => {
    if (automatic) return readAutomatic(params.get(param), fields);
    const result = readGroups(params.get("filter"));
    return result.length
      ? result
      : params.get("status")
        ? [[{ field: "status", op: "in", value: [params.get("status")!] }]]
        : [[]];
  });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const href = () => {
    const next = new URLSearchParams(params.toString());
    next.delete("page");
    next.delete("status");
    next.delete("view");
    if (q.trim()) next.set("q", q.trim());
    else next.delete("q");
    next.delete("new");
    if (automatic) next.delete("propertyFilter");
    const current = groups
      .map((g) => g.filter(filledCondition))
      .filter((g) => g.length);
    if (current.length) next.set(param, JSON.stringify(current));
    else next.delete(param);
    return `/user/attendance/${automatic ? "timesheet/automatic" : "devices"}?${next}` as Route;
  };
  const apply = () => {
    setOpen(false);
    router.push(href(), { scroll: false });
  };
  const legacyParams = ["departmentId", "jobTitleId", "from", "to", "match"];
  const resetLegacy = () => {
    const next = new URLSearchParams(params.toString());
    for (const key of [...legacyParams, "page", "q", "criteria", "propertyFilter"])
      next.delete(key);
    setQ("");
    setGroups(readAutomatic(null, fields));
    setOpen(false);
    router.push(`/user/attendance/timesheet/automatic?${next}`, {
      scroll: false,
    });
  };
  const change = (g: number, c: number, patch: Partial<Condition>) =>
    setGroups((prev) =>
      prev.map((group, gi) =>
        gi === g
          ? group.map((condition, ci) =>
              ci === c ? { ...condition, ...patch } : condition,
            )
          : group,
      ),
    );
  const automaticOptions = (field: string) => {
    const def = automatic?.fields.find((f) => f.field === field);
    return def?.kind === "set"
      ? def.options.map((o) => ({ value: o.id, label: o.name }))
      : [];
  };
  const setOptions = (field: string) =>
    automatic
      ? automaticOptions(field)
      : field === "machineType"
        ? MACHINE_TYPES
        : field === "createdById"
          ? options.creators
          : field === "employeeId"
            ? options.employees
            : field === "allowedPunches"
              ? PUNCH_MODES
              : field === "status"
                ? [
                    { value: "active", label: "Hoạt động" },
                    { value: "inactive", label: "Tạm dừng" },
                  ]
                : field === "connection"
                  ? [{ value: "syncing", label: "Đang đồng bộ" }, { value: "synced", label: "Đã đồng bộ" }]
                  : [];
  const rules = (
    <>
      {groups.map((group, gi) => (
        <div className={styles.filterGroup} key={gi}>
          {group.map((c, ci) => {
            const meta = (automatic ? fields : FIELDS).find((f) => f[0] === c.field)!;
            const kind =
              c.field === "today" && c.relativeTo === undefined
                ? "date"
                : meta[2];
            const operators =
              !automatic && kind === "phrase" && !OPS.phrase.some(([op]) => op === c.op)
                ? OPS.text
                : OPS[kind];
            const hasValue = !(
              [
                "empty",
                "not_empty",
                "none",
                "is_today",
                "eq_today",
                "before_today",
                "after_today",
              ].includes(c.op) ||
              c.op.endsWith("_week") ||
              c.op.endsWith("_month") ||
              c.op.endsWith("_year")
            );
            return (
              <div className={styles.condition} key={`${c.field}-${ci}`}>
                <div className={styles.conditionHeader}>
                  <ChoiceMenu
                    label={meta[1]}
                    entries={fields}
                    searchable
                    onSelect={(field) =>
                      change(gi, ci, {
                        field,
                        op: OPS[fields.find((f) => f[0] === field)![2]][0][0],
                        value: undefined,
                        to: undefined,
                        relativeTo: field === "today" ? "" : undefined,
                        sign: "+",
                        offset: "0",
                      })
                    }
                  />
                  <ChoiceMenu
                    label={operators.find((o) => o[0] === c.op)?.[1] ?? c.op}
                    entries={operators}
                    selected={c.op}
                    onSelect={(op) =>
                      change(gi, ci, {
                        op,
                        ...(kind === "date" || (!automatic && kind === "phrase" && op !== c.op)
                          ? { value: undefined, to: undefined }
                          : {}),
                      })
                    }
                  />
                  <button
                    type="button"
                    className={styles.removeCondition}
                    aria-label={`Xóa điều kiện ${meta[1]}`}
                    onClick={() =>
                      setGroups((prev) =>
                        prev.map((g, i) =>
                          i === gi ? g.filter((_, j) => j !== ci) : g,
                        ),
                      )
                    }
                  >
                    <X size={16} />
                  </button>
                </div>
                {kind === "relative" ? (
                  <div className={styles.relativeDate}>
                    <select
                      aria-label="Ngày đối chiếu"
                      value={c.relativeTo ?? ""}
                      onChange={(e) =>
                        change(gi, ci, { relativeTo: e.target.value })
                      }
                    >
                      <option value="">Chọn một</option>
                      {fields
                        .filter((f) => f[2] === "date")
                        .map((f) => (
                          <option key={f[0]} value={f[0]}>
                            {f[1]}
                          </option>
                        ))}
                    </select>
                    <select
                      aria-label="Cộng hoặc trừ"
                      value={c.sign ?? "+"}
                      onChange={(e) => change(gi, ci, { sign: e.target.value })}
                    >
                      <option>+</option>
                      <option>-</option>
                    </select>
                    <label>
                      <input
                        aria-label="Số ngày"
                        type="number"
                        min="0"
                        max="99999"
                        value={c.offset ?? "0"}
                        onChange={(e) =>
                          change(gi, ci, { offset: e.target.value })
                        }
                        onBlur={() => {
                          if (!c.offset) change(gi, ci, { offset: "0" });
                        }}
                      />
                      <span>ngày</span>
                    </label>
                  </div>
                ) : c.op === "before_today" || c.op === "after_today" ? (
                  <RelativeDayInput
                    before={c.op === "before_today"}
                    value={c.value}
                    onChange={(value) => change(gi, ci, { value })}
                  />
                ) : hasValue ? (
                  kind === "set" || kind === "person" ? (
                    <MultiChoice
                      label={meta[1]}
                      value={
                        Array.isArray(c.value)
                          ? c.value
                          : c.value
                            ? [c.value]
                            : []
                      }
                      options={setOptions(c.field)}
                      onChange={(value) => change(gi, ci, { value })}
                    />
                  ) : (
                    <div
                      className={c.op === "between" ? styles.pair : undefined}
                    >
                      {kind === "date" ? (
                        <FormDatePicker
                          floating
                          ariaLabel={`Lọc ${meta[1]}`}
                          placeholder="dd/mm/yyyy"
                          value={typeof c.value === "string" ? c.value : ""}
                          onValueChange={(value) => change(gi, ci, { value })}
                        />
                      ) : (
                        <input
                          className={styles.conditionInput}
                          aria-label={`Giá trị ${meta[1]}`}
                          placeholder={kind === "phrase" ? "Từ khóa" : undefined}
                          type={meta[2] === "number" ? "number" : "text"}
                          value={typeof c.value === "string" ? c.value : ""}
                          onChange={(e) =>
                            change(gi, ci, { value: e.target.value })
                          }
                        />
                      )}{" "}
                      {c.op === "between" ? (
                        kind === "date" ? (
                          <FormDatePicker
                            floating
                            ariaLabel={`Đến ngày ${meta[1]}`}
                            placeholder="dd/mm/yyyy"
                            value={c.to ?? ""}
                            onValueChange={(to) => change(gi, ci, { to })}
                          />
                        ) : (
                          <input
                            className={styles.conditionInput}
                            aria-label={`Đến ${meta[1]}`}
                            type="number"
                            value={c.to ?? ""}
                            onChange={(e) =>
                              change(gi, ci, { to: e.target.value })
                            }
                          />
                        )
                      ) : null}
                    </div>
                  )
                ) : null}
              </div>
            );
          })}
          <div className={styles.groupActions}>
            <ChoiceMenu
              label="+ Điều kiện"
              entries={fields}
              searchable
              onSelect={(field) =>
                setGroups((prev) =>
                  prev.map((g, i) =>
                    i === gi
                      ? [
                          ...g,
                          {
                            field,
                            op: OPS[
                              fields.find((f) => f[0] === field)![2]
                            ][0][0],
                            ...(field === "today"
                              ? { relativeTo: "", sign: "+", offset: "0" }
                              : {}),
                          },
                        ]
                      : g,
                  ),
                )
              }
            />
            <button
              type="button"
              onClick={() => setGroups((prev) => [...prev, []])}
            >
              Hoặc
            </button>
            {gi > 0 ? (
              <button
                type="button"
                onClick={() =>
                  setGroups((prev) => prev.filter((_, i) => i !== gi))
                }
              >
                Xóa
              </button>
            ) : null}
          </div>
        </div>
      ))}
    </>
  );
  return (
    <div className={styles.searchWrap} ref={root}>
      <form
        className="user-top-search"
        role="search"
        aria-label={
          automatic ? "Tìm nhân sự tự động chấm công" : "Tìm kiếm máy chấm công"
        }
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <MagnifyingGlass size={17} />
        <input
          aria-label={
            automatic ? "Tìm nhân sự tự động chấm công" : "Tìm máy chấm công"
          }
          placeholder="Tìm kiếm"
          value={q}
          maxLength={200}
          onChange={(e) => setQ(e.target.value)}
        />
        <button
          type="button"
          className="icon-button"
          aria-label={
            automatic
              ? "Tìm kiếm nâng cao tự động chấm công"
              : "Bộ lọc máy chấm công"
          }
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <SlidersHorizontal size={17} />
        </button>
      </form>
      {open ? (
        <form
          className={automatic ? styles.filters : `${styles.filters} ${styles.deviceFilters}`}
          onSubmit={(e) => {
            e.preventDefault();
            apply();
          }}
        >
          <header>
            <h2>Tìm kiếm</h2>
            <button
              className="icon-button"
              type="button"
              aria-label="Đóng bộ lọc"
              onClick={() => setOpen(false)}
            >
              <X size={19} />
            </button>
          </header>
          <div className={styles.filterBody}>
            <label className={styles.field}>
              <span>Từ khóa</span>
              <input
                aria-label={automatic ? "Nhập từ khóa" : "Từ khóa máy chấm"}
                placeholder="Từ khóa"
                maxLength={200}
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            {!saving && rules}
          </div>
          <footer>
            {automatic &&
              legacyParams.slice(0, 4).some((name) => params.has(name)) && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={resetLegacy}
                >
                  Bỏ lọc
                </button>
              )}
            <button type="submit" className="primary-button">
              TÌM KIẾM
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={() => setSaving(true)}
            >
              LƯU VÀO LỐI TẮT
            </button>
          </footer>
        </form>
      ) : null}
      {saving ? (
        <SaveShortcut
          automatic={!!automatic}
          href={href()}
          onClose={() => setSaving(false)}
        >
          <label className={styles.field}>
            <span>Từ khóa</span>
            <input
              value={q}
              maxLength={200}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <span>Bộ lọc *</span>
          {rules}
        </SaveShortcut>
      ) : null}
    </div>
  );
}
