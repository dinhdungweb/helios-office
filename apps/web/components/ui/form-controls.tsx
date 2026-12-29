"use client";

import {
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type RefObject
} from "react";
import { CalendarBlank, CaretDown, Check, Plus, X } from "@/lib/icons";

export type FormSelectOption = {
  searchTerms?: readonly string[];
  triggerLabel?: string;
  sectionLabel?: string;
  label: string;
  description?: string;
  value?: string;
  disabled?: boolean;
  accent?: boolean;
};

type FormSelectProps = {
  registeredOnly?:boolean;
  onCreateOption?: (search:string)=>void;
  createOptionLabel?:string;
  creatable?: boolean;
  clearable?: boolean;
  maxLength?: number;
  ariaLabel: string;
  className?: string;
  defaultValue?: string;
  disabled?: boolean;
  floating?: boolean;
  menuLabel: string;
  name?: string;
  onValueChange?: (value: string) => void;
  options: FormSelectOption[];
  placeholder: string;
  required?: boolean;
  value?: string;
};

type FormDatePickerProps = {
  ariaLabel?: string;
  defaultValue?: string;
  disabled?: boolean;
  floating?: boolean;
  min?: string;
  max?: string;
  // Without a name nothing is submitted (a value read through onValueChange instead).
  name?: string;
  onValueChange?: (value: string) => void;
  placeholder: string;
  required?: boolean;
  value?: string;
  yearRange?: { from: number; to: number };
};

type FormCheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "type"> & {
  className?: string;
  label: ReactNode;
};

type FormSwitchProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "type"> & {
  className?: string;
  label: ReactNode;
};

const weekdays = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function getOptionValue(option: FormSelectOption) {
  return option.value ?? option.label;
}

function joinClassNames(...classNames: Array<string | false | undefined>) {
  return classNames.filter(Boolean).join(" ");
}

export function formatDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function parseDateValue(value?: string) {
  if (!value) {
    return null;
  }

  const [year, month, day] = value.split("-").map(Number);

  if (!year || !month || !day) {
    return null;
  }

  return new Date(year, month - 1, day);
}

function formatDateLabel(value: string) {
  const date = parseDateValue(value);

  if (!date) {
    return "";
  }

  return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;
}

function getCalendarCells(year: number, month: number) {
  const firstDay = new Date(year, month, 1);
  const leadingEmptyCells = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  return [
    ...Array.from({ length: leadingEmptyCells }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1)
  ];
}

// A fixed menu stays inside the dialog for focus and outside its scrollable form for layout.
export function useFloatingMenu(
  open: boolean,
  anchorRef: RefObject<HTMLDivElement | null>,
  menuRef: RefObject<HTMLDivElement | null>,
  maxWidth?: number,
  preferredHeight?: number,
  { margin = 8, gap = 4 }: { margin?: number; gap?: number } = {}
) {
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const menu = menuRef.current;
    if (!open || !anchor || !menu) return;

    function position() {
      if (!anchor || !menu) return;
      const viewport = window.visualViewport;
      const leftEdge = (viewport?.offsetLeft ?? 0) + margin;
      const topEdge = (viewport?.offsetTop ?? 0) + margin;
      const rightEdge = leftEdge + (viewport?.width ?? document.documentElement.clientWidth) - margin * 2;
      const bottomEdge = topEdge + (viewport?.height ?? window.innerHeight) - margin * 2;
      const rect = anchor.getBoundingClientRect();
      const width = Math.min(maxWidth ?? rect.width, rightEdge - leftEdge);
      menu.style.width = `${width}px`;
      menu.style.left = `${Math.max(leftEdge, Math.min(rect.left, rightEdge - width))}px`;

      const below = Math.max(0, bottomEdge - rect.bottom - gap);
      const above = Math.max(0, rect.top - topEdge - gap);
      const naturalHeight = preferredHeight ?? Math.min(320, menu.scrollHeight + 2);
      const openAbove = naturalHeight > below && above > below;
      const height = Math.min(naturalHeight, openAbove ? above : below);
      menu.style.maxHeight = `${height}px`;
      menu.style.top = `${openAbove ? rect.top - gap - height : rect.bottom + gap}px`;
    }

    position();
    // Options found by a server search arrive after opening: size the menu again.
    const content = new MutationObserver(() => position());
    content.observe(menu, { childList: true, subtree: true });
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", position);
    viewport?.addEventListener("scroll", position);
    return () => {
      content.disconnect();
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
      viewport?.removeEventListener("resize", position);
      viewport?.removeEventListener("scroll", position);
    };
  }, [anchorRef, preferredHeight, maxWidth, menuRef, open, margin, gap]);
}

export function FormSelect({
  registeredOnly=false,
  onCreateOption,
  createOptionLabel="Tạo mới",
  creatable = false,
  clearable = false,
  maxLength = 1000,
  ariaLabel,
  className,
  defaultValue,
  disabled = false,
  floating = false,
  menuLabel,
  name,
  onValueChange,
  options,
  placeholder,
  required = false,
  value
}: FormSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [placement, setPlacement] = useState<"above" | "below">("below");
  const [internalValue, setInternalValue] = useState(defaultValue ?? "");
  const selectedValue = value ?? internalValue;
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useFloatingMenu(isOpen && floating, rootRef, menuRef);
  const selectedOption = options.find((option) => getOptionValue(option) === selectedValue);
  const [search, setSearch] = useState("");
  const customInput = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const query = search.trim().toLocaleLowerCase("vi");
  const choices = creatable ? options.filter(option =>
    option.label.toLocaleLowerCase("vi").includes(query) ||
    option.searchTerms?.some(term => term.toLocaleLowerCase("vi").includes(query))
  ) : options;
  // Filtering may drop the option that carries the section title, so every option remembers its section.
  const sections = new Map<FormSelectOption, string | undefined>();
  let section: string | undefined;
  for (const option of options) sections.set(option, section = option.sectionLabel ?? section);
  function selectCustom() {
    const next = search.trim();
    if (!next) return;
    if (value === undefined) setInternalValue(next);
    onValueChange?.(next);
    setIsOpen(false);
    trigger.current?.focus();
  }
  useEffect(() => { if (isOpen && creatable) customInput.current?.focus(); }, [isOpen, creatable]);

  function toggleMenu() {
    if (creatable && !isOpen) setSearch("");
    setIsOpen((current) => {
      const willOpen = !current;

      if (willOpen && !floating) {
        const rect = rootRef.current?.getBoundingClientRect();

        if (rect) {
          const spaceBelow = window.innerHeight - rect.bottom;
          const spaceAbove = rect.top;
          setPlacement(spaceBelow < 260 && spaceAbove > spaceBelow ? "above" : "below");
        }
      }

      return willOpen;
    });
  }

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const searchInput=creatable?<input ref={customInput} className="request-catalog-search" aria-label={`Tìm hoặc nhập ${ariaLabel.toLocaleLowerCase("vi")}`} placeholder="Tìm kiếm…" value={search} maxLength={maxLength} onChange={(event)=>setSearch(event.target.value)} onKeyDown={(event)=>{
    if(event.key==="Enter"){
      event.preventDefault();
      if(!onCreateOption&&!registeredOnly){selectCustom();return;}
      const match=choices.find(option=>!option.disabled && (option.label.toLocaleLowerCase("vi")===query ||
        option.searchTerms?.some(term=>term.toLocaleLowerCase("vi")===query)))??(registeredOnly&&query&&choices.length===1&&!choices[0].disabled?choices[0]:undefined);
      if(match){const next=getOptionValue(match);if(value===undefined)setInternalValue(next);onValueChange?.(next);setIsOpen(false);trigger.current?.focus();}
    }
    if(event.key==="Escape")trigger.current?.focus();
  }}/>:null;
  return (
    <div className={joinClassNames("form-select", "leave-reason-select", className)} ref={rootRef}>
      {name ? <input name={name} type="hidden" value={selectedValue} disabled={disabled} /> : null}
      <button
        className={joinClassNames("form-control", "leave-control", isOpen && "is-open", `is-${placement}`, (selectedOption || (creatable && !registeredOnly && selectedValue)) && "has-value")}
        ref={trigger}
        type="button"
        aria-controls={menuId}
        aria-expanded={isOpen}
        aria-haspopup={creatable ? "dialog" : "listbox"}
        aria-label={ariaLabel}
        aria-required={required}
        disabled={disabled}
        onClick={toggleMenu}
      >
        <span>{selectedOption?.triggerLabel ?? selectedOption?.label ?? (creatable && !registeredOnly && selectedValue ? selectedValue : placeholder)}</span>
        {clearable && selectedOption && !disabled ? null : <CaretDown size={16} weight="duotone" aria-hidden="true" />}
      </button>
      {clearable && selectedOption && !disabled ? <button type="button" className="form-select-clear" aria-label={`Bỏ chọn ${ariaLabel}`} onClick={() => {
        if (value === undefined) setInternalValue("");
        onValueChange?.("");
        trigger.current?.focus();
      }}><X size={14} aria-hidden="true" /></button> : null}

      {isOpen ? (
        <div className={joinClassNames("form-select-menu", "leave-reason-menu", floating && "form-menu-floating", `is-${placement}`)} ref={menuRef} id={menuId} role={creatable ? "dialog" : "listbox"} aria-label={menuLabel}>
          {onCreateOption?<div className="form-select-create-tools">{searchInput}<button type="button" className="icon-button" aria-label={createOptionLabel} title={createOptionLabel} onClick={()=>{setIsOpen(false);onCreateOption(search);}}><Plus size={16} aria-hidden="true"/></button></div>:searchInput}
          <div role={creatable ? "listbox" : undefined} aria-label={creatable ? menuLabel : undefined}>
          {choices.map((option, index) => (
            <Fragment key={getOptionValue(option)}>
            {sections.get(option) && (option.sectionLabel || !index || sections.get(option) !== sections.get(choices[index - 1])) &&
              <div className="form-select-section" role="presentation">{sections.get(option)}</div>}
            <button
              className={joinClassNames("form-select-option", "leave-reason-option", option.accent && "is-accent")}
              type="button"
              role="option"
              aria-selected={selectedValue === getOptionValue(option)}
              disabled={option.disabled}
              aria-disabled={option.disabled || undefined}
              onClick={() => {
                const nextValue = getOptionValue(option);
                if (value === undefined) setInternalValue(nextValue);
                onValueChange?.(nextValue);
                setIsOpen(false);
                if (creatable) trigger.current?.focus();
              }}
            >
              <span>{option.label}</span>
              {option.description ? <small>{option.description}</small> : null}
            </button>
            </Fragment>
          ))}
          {creatable && !registeredOnly && !onCreateOption && search.trim() && !options.some((option) => getOptionValue(option) === search.trim()) && <button className="form-select-option leave-reason-option" type="button" role="option" aria-selected={false} onClick={selectCustom}>Chọn “{search.trim()}”</button>}
          </div>
          {creatable && !choices.length && (registeredOnly||!search.trim()) && <p className="request-catalog-empty">{registeredOnly?"Không tìm thấy kết quả.":"Nhập giá trị để chọn."}</p>}
        </div>
      ) : null}
    </div>
  );
}

export function FormDatePicker({ ariaLabel, defaultValue = "", disabled = false, floating = false, min, max, name, onValueChange, placeholder, required = false, value, yearRange }: FormDatePickerProps) {
  const initialDate = parseDateValue(value ?? defaultValue) ?? parseDateValue(min) ?? parseDateValue(max) ?? new Date();
  const [isOpen, setIsOpen] = useState(false);
  const [placement, setPlacement] = useState<"above" | "below">("below");
  const [internalValue, setInternalValue] = useState(defaultValue);
  const selectedValue = value ?? internalValue;
  const [viewDate, setViewDate] = useState(() => new Date(initialDate.getFullYear(), initialDate.getMonth(), 1));
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useFloatingMenu(isOpen && floating, rootRef, menuRef, 300);
  const selectedDate = parseDateValue(selectedValue);
  const cells = useMemo(() => getCalendarCells(viewDate.getFullYear(), viewDate.getMonth()), [viewDate]);
  const monthStart = formatDateInputValue(viewDate);
  const monthEnd = formatDateInputValue(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 0));

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        if (value !== undefined) triggerRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, value]);

  function toggleMenu() {
    if (!isOpen && value !== undefined) {
      const boundedValue = min && value < min ? min : max && value > max ? max : value;
      const date = parseDateValue(boundedValue) ?? parseDateValue(max) ?? new Date();
      setViewDate(new Date(date.getFullYear(), date.getMonth(), 1));
    }
    setIsOpen((current) => {
      const willOpen = !current;

      if (willOpen && !floating) {
        const rect = rootRef.current?.getBoundingClientRect();

        if (rect) {
          const spaceBelow = window.innerHeight - rect.bottom;
          const spaceAbove = rect.top;
          setPlacement(spaceBelow < 320 && spaceAbove > spaceBelow ? "above" : "below");
        }
      }

      return willOpen;
    });
  }

  return (
    <div className="form-date-picker employee-date-picker" ref={rootRef}>
      {name ? <input name={name} type="hidden" value={selectedValue} disabled={disabled} /> : null}
      <button
        ref={triggerRef}
        className={joinClassNames(
          "form-control",
          "leave-control",
          "form-date-button",
          "employee-date-button",
          isOpen && "is-open",
          `is-${placement}`,
          selectedValue && "has-value"
        )}
        type="button"
        aria-controls={menuId}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={ariaLabel ?? placeholder}
        aria-required={required}
        disabled={disabled}
        onClick={toggleMenu}
      >
        <CalendarBlank size={16} weight="duotone" aria-hidden="true" />
        <span>{selectedValue ? formatDateLabel(selectedValue) : placeholder}</span>
        <CaretDown size={14} weight="duotone" aria-hidden="true" />
      </button>

      {isOpen ? (
        <div className={joinClassNames("form-date-menu", "employee-date-menu", floating && "form-menu-floating", `is-${placement}`)} ref={menuRef} id={menuId} role="dialog" aria-label={ariaLabel ?? placeholder}>
          <header>
            <button type="button" aria-label="Tháng trước" disabled={Boolean((min && monthStart <= min) || (yearRange && viewDate.getFullYear() <= yearRange.from && viewDate.getMonth() === 0))} onClick={() => setViewDate((date) => new Date(date.getFullYear(), date.getMonth() - 1, 1))}>
              <CaretDown size={18} weight="duotone" aria-hidden="true" />
            </button>
            {yearRange ? (
              <strong>
                {String(viewDate.getMonth() + 1).padStart(2, "0")}/
                <select
                  aria-label="Năm"
                  className="form-date-year"
                  value={viewDate.getFullYear()}
                  onChange={(event) => setViewDate(new Date(Number(event.target.value), viewDate.getMonth(), 1))}
                >
                  {Array.from({ length: yearRange.to - yearRange.from + 1 }, (_, index) => yearRange.to - index).map((year) => (
                    <option key={year} value={year}>{year}</option>
                  ))}
                </select>
              </strong>
            ) : <strong>{String(viewDate.getMonth() + 1).padStart(2, "0")}/{viewDate.getFullYear()}</strong>}
            <button type="button" aria-label="Tháng sau" disabled={Boolean((max && monthEnd >= max) || (yearRange && viewDate.getFullYear() >= yearRange.to && viewDate.getMonth() === 11))} onClick={() => setViewDate((date) => new Date(date.getFullYear(), date.getMonth() + 1, 1))}>
              <CaretDown size={18} weight="duotone" aria-hidden="true" />
            </button>
          </header>

          <div className="form-date-weekdays employee-date-weekdays" aria-hidden="true">
            {weekdays.map((weekday) => (
              <span key={weekday}>{weekday}</span>
            ))}
          </div>

          <div className="form-date-grid employee-date-grid">
            {cells.map((day, index) => {
              const nextValue = day === null ? "" : formatDateInputValue(new Date(viewDate.getFullYear(), viewDate.getMonth(), day));
              const isSelected =
                Boolean(day) &&
                selectedDate?.getFullYear() === viewDate.getFullYear() &&
                selectedDate.getMonth() === viewDate.getMonth() &&
                selectedDate.getDate() === day;

              return day ? (
                <button
                  className={isSelected ? "is-active" : undefined}
                  type="button"
                  key={`${viewDate.getFullYear()}-${viewDate.getMonth()}-${day}`}
                  disabled={Boolean((min && nextValue < min) || (max && nextValue > max))}
                  onClick={() => {
                    if (value === undefined) setInternalValue(nextValue);
                    onValueChange?.(nextValue);
                    setIsOpen(false);
                    if (value !== undefined) triggerRef.current?.focus();
                  }}
                >
                  {day}
                </button>
              ) : (
                <span key={`empty-${index}`} aria-hidden="true" />
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function FormCheckbox({ className, label, ...inputProps }: FormCheckboxProps) {
  return (
    <label className={joinClassNames("form-checkbox", className)}>
      <input {...inputProps} type="checkbox" />
      <span className="form-checkbox-box" aria-hidden="true">
        <Check size={13} weight="duotone" />
      </span>
      <span className="form-checkbox-label">{label}</span>
    </label>
  );
}

export function FormSwitch({ className, label, ...inputProps }: FormSwitchProps) {
  return (
    <label className={joinClassNames("form-switch", className)}>
      <input {...inputProps} type="checkbox" />
      <span className="form-switch-track" aria-hidden="true" />
      <span className="form-switch-label">{label}</span>
    </label>
  );
}
