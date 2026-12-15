"use client";

import { useEffect, useRef, useState } from "react";
import { ModalDialog } from "@/components/ui/primitives";
import { FormCheckbox, FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { CaretDown, Plus, WarningCircle, X } from "@/lib/icons";
import styles from "./attendance-tab-bar.module.css";

// AT-57: 1Office "Thêm mới tab …": a name, the tab it starts from, and filter conditions. Conditions in a
// group must all hold; groups are joined with "Hoặc". Phòng ban "thuộc" includes sub-departments (API side).
// Each page passes its own fields and default rows, as Trial does (Công ăn: Phòng ban, Vị trí; Tự động: Bắt đầu, Chức danh).
export type TabFilterGroup = Record<string, string[] | string>;
export type CustomAttendanceTab = { key: string; label: string; base: string; filter: TabFilterGroup[] };
export type TabFilterFieldDef =
  | { field: string; label: string; kind: "set"; options: Array<{ id: string; name: string }>; placeholder?: string }
  | { field: string; label: string; kind: "text" | "date" };
export type TabFilterConfig = { menuDefault?: boolean; fields: TabFilterFieldDef[]; defaults: string[] };

const OPERATOR = { set: "thuộc", text: "chứa cụm từ", date: "bằng" } as const;
type Condition = { key: number; field: string; ids: string[]; text: string };
type GroupDraft = { key: number; conditions: Condition[] };

let counter = 1;
const nextKey = () => counter++;
const condition = (field: string): Condition => ({ key: nextKey(), field, ids: [], text: "" });
const fold = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function MultiPick({ label, placeholder, options, value, onChange }: { label: string; placeholder: string; options: Array<{ id: string; name: string }>; value: string[]; onChange: (ids: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  const names = value.map((id) => options.find((option) => option.id === id)?.name ?? id);
  return <div className={styles.pick} ref={root} onKeyDown={(event) => { if (event.key === "Escape" && open) { event.stopPropagation(); event.preventDefault(); setOpen(false); } }}>
    <button type="button" className={styles.pickTrigger} aria-label={`Chọn ${label}`} aria-expanded={open} onClick={() => { setSearch(""); setOpen(!open); }}>
      <span className={names.length ? undefined : styles.placeholder}>{names.length ? names.join(", ") : placeholder}</span>
      <CaretDown size={14} aria-hidden="true" />
    </button>
    {open ? <div className={styles.pickMenu}>
      <input autoFocus aria-label={`Tìm ${label}`} placeholder="Tìm kiếm" value={search} onChange={(event) => setSearch(event.target.value)} />
      <div>
        {options.filter((option) => fold(option.name).includes(fold(search))).map((option) => <FormCheckbox key={option.id} label={option.name} checked={value.includes(option.id)} onChange={(event) => onChange(event.target.checked ? [...value, option.id] : value.filter((id) => id !== option.id))} />)}
        {!options.length ? <p className={styles.pickEmpty}>Không có lựa chọn nào</p> : null}
      </div>
    </div> : null}
  </div>;
}

export function AttendanceTabForm({ title, tabs, config, onSave, onClose }: { title: string; tabs: ReadonlyArray<{ key: string; label: string }>; config: TabFilterConfig; onSave: (tab: CustomAttendanceTab) => Promise<string | null>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [label, setLabel] = useState("");
  const [menu, setMenu] = useState("");
  const [base, setBase] = useState(config.menuDefault ? "" : tabs[0]?.key ?? "");
  const [filterOpen, setFilterOpen] = useState(true);
  const {filter,editor}=useAttendanceConditions(config);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { dialog.current?.showModal(); }, []);

  const save = async () => {
    const name = label.trim();
    if (!name) return setError("Nhập tên tab.");
    setBusy(true);
    setError("");
    const failure = await onSave({ key: `custom-${Date.now().toString(36)}`, label: name, base: base || tabs.find(tab => tab.key === "all")?.key || tabs[0]?.key || "", filter });
    setBusy(false);
    if (failure) setError(failure);
    else onClose();
  };

  return <ModalDialog ref={dialog} className={config.menuDefault ? styles.templateDialog : styles.formDialog} title={`Thêm mới tab ${title}`} onCancel={onClose} onCloseRequest={onClose}>
    <form className={styles.form} onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <label className={styles.formField}>
        <span>Tên tab <b>*</b> <WarningCircle size={13} aria-label="Tên hiển thị trên thanh tab" /></span>
        <input aria-label="Tên tab" placeholder="Tên tab" value={label} maxLength={100} onChange={(event) => setLabel(event.target.value)} />
      </label>
      <button type="button" className={styles.filterToggle} aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}><CaretDown size={13} aria-hidden="true" />Bộ lọc</button>
      {filterOpen ? <div className={styles.filterBody}>
        <div className={config.menuDefault ? styles.sourceFields : undefined}>
          {config.menuDefault && <div className={styles.formField}>
            <span>Menu mặc định</span>
            <FormSelect ariaLabel="Menu mặc định" menuLabel="Menu mặc định" placeholder="Chọn menu"
              options={[{value:"all",label:"Tất cả"}]} value={menu} onValueChange={value=>{setMenu(value);setBase("");}} />
          </div>}
          <div className={styles.formField}>
            <span>Tab mặc định</span>
            <FormSelect ariaLabel="Tab mặc định" value={base} disabled={config.menuDefault && !menu}
              menuLabel="Tab mặc định" options={tabs.map((tab) => ({ value: tab.key, label: config.menuDefault ? tab.label.replace(/ \(\d+\)$/, "") : tab.label }))}
              placeholder="Chọn tab" onValueChange={setBase} />
          </div>
        </div>
        {editor}
      </div> : null}
      {error ? <p className="account-dialog-error" role="alert">{error}</p> : null}
      <div className={styles.formFooter}>
        <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>HỦY</button>
        <button type="submit" className="primary-button" disabled={busy}>{busy ? "ĐANG LƯU..." : "LƯU"}</button>
      </div>
    </form>
  </ModalDialog>;
}


export function useAttendanceConditions(config: TabFilterConfig, initial?:string){
 const FIELDS=config.fields;
 const [groups,setGroups]=useState<GroupDraft[]>(()=>{
   if(initial)try{
     const parsed:unknown=JSON.parse(initial);
     if(Array.isArray(parsed)&&parsed.length>0&&parsed.length<=10){
       return parsed.map(group=>({key:nextKey(),conditions:Object.entries(group).flatMap(([field,value])=>{
         const def=FIELDS.find(f=>f.field===field);
         if(!def)return [];
         return [{...condition(field),ids:Array.isArray(value)?value.filter(v=>typeof v==="string"):[],text:typeof value==="string"?value:""}];
       })}));
     }
   }catch{ /* Invalid URL filters are also rejected by the API. */ }
   return [{key:nextKey(),conditions:config.defaults.filter(field=>FIELDS.some(f=>f.field===field)).map(condition)}];
 });
  const [adding, setAdding] = useState<number | null>(null);
  const updateGroup = (key: number, change: (group: GroupDraft) => GroupDraft) => setGroups((list) => list.map((group) => (group.key === key ? change(group) : group)));
    const filter = groups
      .map((group) => group.conditions.reduce<TabFilterGroup>((result, item) => {
        const kind = FIELDS.find((entry) => entry.field === item.field)?.kind;
        if (kind === "set") return item.ids.length ? { ...result, [item.field]: [...new Set([...((result[item.field] as string[] | undefined) ?? []), ...item.ids])] } : result;
        return item.text.trim() ? { ...result, [item.field]: item.text.trim() } : result;
      }, {}))
      .filter((group) => Object.keys(group).length);
  const editor=<>
        {groups.map((group, groupIndex) => <div className={styles.filterGroup} key={group.key} role="group" aria-label={`Nhóm điều kiện ${groupIndex + 1}`}>
          {group.conditions.map((item) => {
            const meta = FIELDS.find((entry) => entry.field === item.field);
            if (!meta) return null;
            const change = (patch: Partial<Condition>) => updateGroup(group.key, (current) => ({ ...current, conditions: current.conditions.map((entry) => (entry.key === item.key ? { ...entry, ...patch } : entry)) }));
            return <div className={styles.condition} key={item.key}>
              <div className={styles.conditionHead}>
                <span>{meta.label} <small>{OPERATOR[meta.kind]}</small></span>
                <button type="button" className={styles.iconButton} aria-label={`Xóa điều kiện ${meta.label}`} onClick={() => updateGroup(group.key, (current) => ({ ...current, conditions: current.conditions.filter((entry) => entry.key !== item.key) }))}><X size={15} aria-hidden="true" /></button>
              </div>
              {meta.kind === "set" ? <MultiPick label={meta.label} placeholder={meta.placeholder ?? "Chọn nhiều"} options={meta.options} value={item.ids} onChange={(ids) => change({ ids })} />
                : meta.kind === "date" ? <FormDatePicker ariaLabel={meta.label} defaultValue={item.text} placeholder="dd/mm/yyyy" onValueChange={(text) => change({ text })} />
                : <input className={styles.textInput} aria-label={meta.label} placeholder="Từ khóa" maxLength={200} value={item.text} onChange={(event) => change({ text: event.target.value })} />}
            </div>;
          })}
          <div className={styles.groupActions}>
            <span className={styles.addCondition}>
              <button type="button" aria-expanded={adding === group.key} onClick={() => setAdding(adding === group.key ? null : group.key)}><Plus size={12} aria-hidden="true" />Điều kiện</button>
              {adding === group.key ? <span className={styles.addMenu} role="menu">
                {FIELDS.map((entry) => <button key={entry.field} type="button" role="menuitem" onClick={() => { updateGroup(group.key, (current) => ({ ...current, conditions: [...current.conditions, condition(entry.field)] })); setAdding(null); }}>{entry.label}</button>)}
              </span> : null}
            </span>
            <button type="button" onClick={() => setGroups((list) => [...list, { key: nextKey(), conditions: [] }])}>Hoặc</button>
            {groupIndex > 0 ? <button type="button" onClick={() => setGroups((list) => list.filter((entry) => entry.key !== group.key))}>Xóa</button> : null}
          </div>
        </div>)}
</>;
 return {editor,filter};
}
