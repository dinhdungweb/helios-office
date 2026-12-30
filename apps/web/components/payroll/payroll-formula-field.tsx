"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { useFloatingMenu } from "@/components/ui/form-controls";
import { FormInput, FormTextarea } from "@/components/ui/primitives";
import { ArrowSquareOut, CaretLeft, CaretRight } from "@/lib/icons";
import {
  formatFormula, formulaCall, formulaGroups, formulaIncomplete, formulaOperators, formulaWord, insertFormulaItem, insertFormulaValue, parameterValues, searchFormula,
  type FormulaEdit, type FormulaFunction, type FormulaGroup, type FormulaItem, type FormulaKeyword, type FormulaPayroll
} from "@/lib/payroll-formula-editor";
import { PayrollHelp } from "./payroll-form-parts";
import styles from "./payroll-form-parts.module.css";

type FieldProps = {
  label: string; value: string; onChange: (value: string) => void; keywords: FormulaKeyword[]; payrolls: FormulaPayroll[];
  disabled?: boolean; required?: boolean; placeholder?: string; invalid?: boolean;
};

function Signature({ fn, current }: { fn: FormulaFunction; current?: number }) {
  return <span>{fn.name}({fn.parameters.map(({ name, required }, index) => <span key={name}>{index > 0 && ", "}
    {index === current ? <strong>{name}{required && "*"}</strong> : <span className={styles.parameter}>{name}{required && "*"}</span>}</span>)})</span>;
}

const itemKey = (item: FormulaItem) => item.kind === "operator" ? `o:${item.operator.symbol}` : item.kind === "keyword" ? `k:${item.keyword.value}` : `f:${item.fn.name}`;

function ItemText({ item }: { item: FormulaItem }) {
  if (item.kind === "function") return <span><Signature fn={item.fn} /><small>{item.fn.description}</small></span>;
  if (item.kind === "keyword") return <span>{item.keyword.value}<small>{item.keyword.label}</small></span>;
  return <span>{item.operator.symbol}<small>{item.operator.label}: {item.operator.example}</small></span>;
}

function FormulaEditor({ label, value, onChange, keywords, payrolls, disabled, required, placeholder, invalid, multiline = false, action }: FieldProps & { multiline?: boolean; action?: ReactNode }) {
  const root = useRef<HTMLDivElement>(null), menu = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [caret, setCaret] = useState(0);
  const [group, setGroup] = useState<FormulaGroup>();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<number>();
  const listId = useId();
  const typed = formulaWord(value, Math.min(caret, value.length)).word;
  const term = query || (group ? "" : typed);
  const choices = group || query ? [] : parameterValues(value, Math.min(caret, value.length), payrolls);
  const items = choices.length ? [] : group || term ? searchFormula(term, keywords, group) : [];
  // The first match of a typed word is ready for ENTER; browsing starts without a selection.
  const selected = active ?? ((term && items.length) || choices.length ? 0 : -1);
  const call = formulaCall(value, Math.min(caret, value.length));
  useFloatingMenu(open, root, menu, 910, 400);

  useLayoutEffect(() => {
    if (pendingCaret.current === null || !field.current) return;
    field.current.focus({ preventScroll: true });
    field.current.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  }, [value, caret]);
  useEffect(() => {
    if (open && selected >= 0) menu.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [open, selected]);

  function reset() { setGroup(undefined); setQuery(""); setActive(undefined); }
  function close() { setOpen(false); reset(); }
  const choose = (item: FormulaItem) => apply(insertFormulaItem(value, Math.min(caret, value.length), item));
  const chooseValue = (index: number) => apply(insertFormulaValue(value, Math.min(caret, value.length), choices[index]));
  function apply(next: FormulaEdit) {
    if (next.text.length > 500) return;
    pendingCaret.current = next.caret;
    setCaret(next.caret);
    onChange(next.text);
    reset();
  }
  function keyDown(event: KeyboardEvent) {
    if (event.key === " " && event.ctrlKey) { event.preventDefault(); setOpen(true); return; }
    if (event.key === "Escape" && open) {
      event.preventDefault(); event.stopPropagation(); field.current?.focus(); close(); return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (open && choices[selected]) chooseValue(selected);
      else if (open && items[selected]) choose(items[selected]);
      return;
    }
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && open && (items.length || choices.length)) {
      event.preventDefault();
      const count = choices.length || items.length;
      setActive(event.key === "ArrowDown" ? (selected + 1) % count : (selected <= 0 ? count : selected) - 1);
    }
  }
  const option = (item: FormulaItem) => {
    const index = items.indexOf(item);
    return <button type="button" role="option" tabIndex={-1} key={itemKey(item)} aria-selected={index === selected} onClick={() => choose(item)}><ItemText item={item} /></button>;
  };
  const current = formulaGroups.find(({ id }) => id === group);
  const shared = {
    ref: field as RefObject<never>, "aria-label": label, "aria-expanded": open, "aria-controls": listId, role: "combobox", "aria-autocomplete": "list" as const, autoComplete: "off", spellCheck: false,
    "aria-invalid": invalid || undefined, disabled, required, placeholder, maxLength: 500, value,
    className: formulaIncomplete(value) ? styles.incomplete : undefined,
    onFocus: () => { if (pendingCaret.current === null) setOpen(true); },
    onClick: () => setOpen(true)
  };
  const read = (element: HTMLInputElement | HTMLTextAreaElement) => { setCaret(element.selectionStart ?? element.value.length); };
  const change = (element: HTMLInputElement | HTMLTextAreaElement) => { reset(); setOpen(true); read(element); onChange(element.value); };

  return <div className={styles.formula} ref={root} onKeyDown={keyDown} onBlur={(event) => {
    if (event.relatedTarget && (event.relatedTarget === field.current || menu.current?.contains(event.relatedTarget))) return;
    close();
    const tidy = formatFormula(value);
    if (tidy !== value && tidy.length <= 500) onChange(tidy);
  }}>
    <div className={styles.formulaBox}>
      {multiline ? <FormTextarea {...shared} onSelect={(event) => read(event.currentTarget)} onChange={(event) => change(event.currentTarget)} />
        : <FormInput {...shared} onSelect={(event) => read(event.currentTarget)} onChange={(event) => change(event.currentTarget)} />}
      {action}
    </div>
    {open && !disabled && <div className={styles.suggestions} ref={menu} onMouseDown={(event) => { if (!(event.target instanceof HTMLInputElement)) event.preventDefault(); }}>
      {call && !query && <div className={styles.signature}><Signature fn={call.fn} current={call.index} /></div>}
      {current && <div className={styles.groupHead}><button type="button" aria-label="Quay lại" onClick={reset}><CaretLeft size={16} /></button>
        <span><strong>{current.label}</strong><small>{current.description}</small></span></div>}
      <FormInput type="search" aria-label="Tìm từ khóa, hàm, phép toán" placeholder="Tìm kiếm" value={query} maxLength={60}
        onChange={(event) => { setQuery(event.currentTarget.value); setActive(undefined); }} />
      <div className={styles.items} id={listId} role="listbox" aria-label="Gợi ý công thức">
        {choices.map((choice, index) => <button type="button" role="option" tabIndex={-1} key={choice.value} aria-selected={index === selected}
          onClick={() => chooseValue(index)}><span>{choice.label}<small>{choice.description}</small></span></button>)}
        {!choices.length && !group && !query && formulaGroups.map(({ id, label: name, description }) => <button type="button" role="option" tabIndex={-1} aria-selected={false} key={id}
          onClick={() => { reset(); setGroup(id); }}><span><strong>{name}</strong><small>{description}</small></span><CaretRight size={16} /></button>)}
        {group === "operators" ? formulaOperators.map((section) => {
          const rows = items.filter((item) => item.kind === "operator" && section.items.includes(item.operator));
          return rows.length > 0 && <div key={section.label}><div className={styles.operatorTitle}>{section.label}</div><div className={styles.operatorGrid}>{rows.map(option)}</div></div>;
        }) : items.map(option)}
        {(group || query) && !items.length && <p>Không tìm thấy kết quả.</p>}
      </div>
    </div>}
  </div>;
}

export function PayrollFormulaHelp() {
  return <>
    <strong>HƯỚNG DẪN GÕ CÔNG THỨC</strong>
    <strong>KIỂU DỮ LIỆU</strong>
    <span>Số nguyên và số thực, ví dụ: 199, 10.05</span>
    <span>Giá trị logic: TRUE, FALSE</span>
    <span>Chuỗi ký tự: sử dụng dấu &quot; hai đầu để gõ 1 giá trị chuỗi, ví dụ: &quot;Nhân viên&quot;</span>
    <span>Mảng nhiều giá trị: sử dụng cú pháp [value1, value2] để biểu thị một mảng các giá trị.</span>
    <span>Từ khóa: các từ khóa để biểu thị các giá trị cho trước từ hệ thống</span>
    <span>Hàm: bạn có thể sử dụng hàm và các tham số truyền vào để phục vụ các tính toán và thống kê phức tạp</span>
    <strong>PHÉP TOÁN</strong>
    <span>Các phép toán cơ bản: +, -, *, /, ^ (mũ số)</span>
    <span>Các phép toán logic: &amp;&amp;, ||</span>
    <span>Các phép toán dùng để so sánh thông thường: =, &gt;, &gt;=, &lt;=, &lt;, !=</span>
    <span>Các phép so sánh với chuỗi: start with, end with, contain</span>
    <span>Các phép so sánh với mảng: in, not in</span>
    <strong>GỢI Ý TỰ ĐỘNG</strong>
    <span>Bộ gõ sẽ tự động gợi ý danh sách từ khóa, hàm, phép tính, đối tượng, trường dữ liệu, ... thích hợp tùy theo vị trí con trỏ</span>
    <span>Sử dụng các phím UP/DOWN để di chuyển lựa chọn ở popup gợi ý, nhấn ENTER hay Click chuột để chọn</span>
    <span>Nhấn phím ESCAPE để tạm tắt popup gợi ý, để bật lại ngay có thể nhấn Ctrl SPACE</span>
  </>;
}

export function PayrollFormulaField(props: FieldProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    dialog.current?.showModal();
    dialog.current?.querySelector("textarea")?.focus();
  }, [expanded]);
  return <>
    <FormulaEditor {...props} action={<button type="button" aria-label={`Mở rộng ${props.label}`} disabled={props.disabled} onClick={() => setExpanded(true)}><ArrowSquareOut size={15} /></button>} />
    {expanded && <dialog ref={dialog} className={styles.expanded} aria-label={props.label} onClose={() => setExpanded(false)}
      onPointerDown={(event) => {
        if (event.target !== event.currentTarget) return;
        const box = event.currentTarget.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) {
          (document.activeElement as HTMLElement | null)?.blur();
          event.currentTarget.close();
        }
      }}>
      <div className={styles.expandedTitle}>Cách tính (công thức/hằng số)<PayrollHelp label="Cách tính" wide><PayrollFormulaHelp /></PayrollHelp></div>
      <FormulaEditor {...props} label={`${props.label} (mở rộng)`} multiline />
    </dialog>}
  </>;
}
