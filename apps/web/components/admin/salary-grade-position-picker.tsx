"use client";

import { useEffect, useId, useMemo, useRef, useState, useTransition, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import { bindAssignmentPickerDismissal } from "@/components/hcns/assignment-picker-dismissal";
import { useFloatingMenu } from "@/components/ui/form-controls";
import { FormInput, IconButton } from "@/components/ui/primitives";
import { CaretDown, Plus, X } from "@/lib/icons";
import { getGradePositionOptions } from "@/lib/personnel-grade-actions";
import type { GradePosition } from "./salary-grade-settings-dialog";
import { GradePositionCreate } from "./salary-grade-position-create";
import css from "./salary-grade-position.module.css";

export type PositionOptions = Extract<Awaited<ReturnType<typeof getGradePositionOptions>>, { ok: true }>["data"];
export type SalaryInput = ComponentType<{ label: string; value: string; change: (value: string) => void }>;
type Props = {
  positions: GradePosition[];
  value: string[];
  onChange: (ids: string[]) => void;
  AmountInput: SalaryInput;
};

const normalize = (text: string) => text.trim().toLocaleLowerCase("vi").normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");
const labelOf = ({ code, name }: GradePosition) => [code, name].filter(Boolean).join(" - ");

// Keep every active position available, even if an ancestor has been archived.
function positionTree(positions: Map<string, GradePosition>, parents: PositionOptions["parents"]) {
  const links = new Map(parents.map(p => [p.id, p.parentId]));
  const branches = new Map<string | null, GradePosition[]>();
  for (const item of positions.values()) {
    const parent = links.get(item.id);
    const key = parent && positions.has(parent) ? parent : null;
    const children = branches.get(key) ?? [];
    children.push(item);
    branches.set(key, children);
  }
  const seen = new Set<string>();
  const rows: { id: string; label: string; depth: number; search: string }[] = [];
  const visit = (item: GradePosition, depth: number) => {
    if (seen.has(item.id)) return;
    seen.add(item.id);
    const label = labelOf(item);
    rows.push({ id: item.id, label, depth: Math.min(10, depth), search: normalize(label) });
    for (const child of branches.get(item.id) ?? []) visit(child, depth + 1);
  };
  for (const root of branches.get(null) ?? []) visit(root, 0);
  for (const item of positions.values()) if (!seen.has(item.id)) visit(item, 0);
  return rows;
}

export function GradePositionPicker({ positions, value, onChange, AmountInput }: Props) {
  const router = useRouter();
  const anchor = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState("");
  const [catalog, setCatalog] = useState<PositionOptions>();
  const [added, setAdded] = useState<GradePosition[]>([]);
  const [loading, load] = useTransition();
  const [error, setError] = useState("");
  const byId = useMemo(() => new Map([...added, ...positions].map(p => [p.id, p])), [added, positions]);
  const tree = useMemo(() => positionTree(byId, catalog?.parents ?? []), [byId, catalog]);
  const query = normalize(search);
  const options = query ? tree.filter(row => row.search.includes(query)) : tree;
  useFloatingMenu(open, anchor, menu);

  useEffect(() => {
    if (!open || !anchor.current) return;
    return bindAssignmentPickerDismissal(document, anchor.current, () => setOpen(false), () => trigger.current?.focus());
  }, [open]);

  const loadOptions = () => {
    setError("");
    load(async () => {
      try {
        const result = await getGradePositionOptions();
        if (result.ok) setCatalog(result.data);
        else setError(result.error);
      } catch {
        setError("Không tải được danh mục để tạo vị trí.");
      }
    });
  };
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter(current => current !== id) : [...value, id]);
  const saved = (position: GradePosition, parentId: string | null) => {
    setAdded(current => [position, ...current]);
    setCatalog(current => current && { ...current, parents: [...current.parents, { id: position.id, parentId }] });
    onChange([...new Set([...value, position.id])]);
    setCreating(false);
    router.refresh();
  };

  return <div ref={anchor}>
    <div className={css.control}>
      <button ref={trigger} type="button" aria-label="Chọn vị trí áp dụng" className={css.trigger}
        aria-expanded={open} aria-controls={menuId} onClick={() => {
          if (!open) {
            setSearch("");
            if (!catalog && !loading) loadOptions();
          }
          setOpen(!open);
        }}>
        {!value.length && "Chọn vị trí áp dụng"}<CaretDown size={15} aria-hidden="true"/>
      </button>
      {!!value.length && <>
        <div className={css.chips}>
          {value.map(id => {
            const item = byId.get(id);
            const label = item ? labelOf(item) : id;
            return <span key={id} className={css.chip}>{label}
              <button type="button" aria-label={"Bỏ " + label} onClick={() => toggle(id)}><X size={12}/></button>
            </span>;
          })}
        </div>
        <IconButton className={css.clear} label="Bỏ chọn tất cả vị trí" onClick={() => onChange([])}><X size={14}/></IconButton>
      </>}
    </div>
    {open && <div className={css.menu} role="group" aria-label="Chọn vị trí áp dụng" ref={menu} id={menuId}>
      <div className={css.search}>
        <FormInput autoFocus type="search" aria-label="Tìm vị trí" placeholder="Tìm kiếm..." value={search}
          onChange={event => setSearch(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Enter" && options.length === 1) {
              event.preventDefault();
              toggle(options[0].id);
            }
          }}/>
        <IconButton label="Tạo nhanh" disabled={!catalog} onClick={() => {
          trigger.current?.focus();
          setOpen(false);
          setCreating(true);
        }}><Plus size={18}/></IconButton>
      </div>
      {error && <p role="alert">{error} <button type="button" onClick={loadOptions}>Thử lại</button></p>}
      {options.map(row => <button type="button" className={css.option} key={row.id}
        aria-pressed={value.includes(row.id)} onClick={() => toggle(row.id)}
        style={{ paddingLeft: 12 + row.depth * 16 }}>{row.label}</button>)}
      {!options.length && <p>Không tìm thấy kết quả.</p>}
    </div>}
    {creating && catalog && <GradePositionCreate catalog={catalog} tree={tree} AmountInput={AmountInput}
      close={() => setCreating(false)} saved={saved}/>}
  </div>;
}
