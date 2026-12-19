"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { bindAssignmentPickerDismissal } from "@/components/hcns/assignment-picker-dismissal";
import { useFloatingMenu } from "@/components/ui/form-controls";
import { Button, FormInput, IconButton } from "@/components/ui/primitives";
import { MagnifyingGlass, X } from "@/lib/icons";
import {
  addressSelection, findPersonnelAddresses, indexVietnameseAddresses, issuingPlaceOptions, nationalityOptions, type PersonnelAddress
} from "@/lib/personnel-addresses";
import { convertPersonnelAddress, type PersonnelAddressConversion } from "@/lib/personnel-address-conversion";
import editor from "./personnel-profile-edit.module.css";
import css from "./personnel-address-field.module.css";

let addresses: Promise<PersonnelAddress[]> | undefined;
let issuingPlaces: Promise<PersonnelAddress[]> | undefined;
function addressOptions(issuedPlace: boolean) {
  if (issuedPlace) return issuingPlaces ??= import("@/lib/personnel-addresses-vn.json")
    .then(data => issuingPlaceOptions(data.default))
    .catch(error => { issuingPlaces = undefined; throw error; });
  return addresses ??= import("@/lib/personnel-addresses-vn.json")
    .then(data => indexVietnameseAddresses(data.default))
    .catch(error => { addresses = undefined; throw error; });
}

const batch = 40;

type AddressProps = {label: string; value: string; wide?: boolean} & ({
  name: "birthPlace" | "hometown" | "nationality" | "permanentWard" | "currentWard";
  compact?: false;
  onSelection?: never;
} | {
  name: "issuedPlace";
  compact: true;
  onSelection: (value: string) => void;
});

function LegacyAddress({ original, onApply }: { original: string; onApply: (label: string) => void }) {
  const [result, setResult] = useState<PersonnelAddressConversion>();
  const marked = /\(dữ liệu cũ\)\s*$/i.test(original);
  useEffect(() => {
    let active = true;
    void convertPersonnelAddress(original).then(data => { if (active) setResult(data); });
    return () => { active = false; };
  }, [original]);

  // A stored free-text field may contain the street as well. Only replace a
  // commune selection here. OCR handles the separate street and commune inputs.
  if (!result || result.street || result.status === "current" || (!marked && !result.options.length)) return null;
  return <details className={css.conversion}>
    <summary>Đổi sang địa chỉ mới</summary>
    {result.options.length === 0
      ? <p>Chưa xác định được địa chỉ mới. Vui lòng chọn đủ xã, phường và tỉnh, thành phố.</p>
      : <>
        <p>{result.status === "ambiguous"
          ? "Đơn vị cũ được chia tách. Chọn địa chỉ mới theo nơi cư trú."
          : "Địa chỉ sau sáp nhập"}</p>
        {result.options.map(({ ward }) =>
          <Button key={ward} onClick={() => onApply(ward)}>{ward}</Button>)}
      </>}
  </details>;
}

export function PersonnelAddressField({ name, label, value, wide, compact, onSelection }: AddressProps) {
  const id = useId();
  const anchor = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [localValue, setLocalValue] = useState(value);
  const selected = compact ? value : localValue;
  const setSelected = onSelection ?? setLocalValue;
  const [query, setQuery] = useState<string | null>(null);
  const [options, setOptions] = useState<PersonnelAddress[]>();
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(-1);
  const [limit, setLimit] = useState(batch);
  const searching = query !== null;
  const open = !!query?.trim();
  const matches = useMemo(() => open && options
    ? findPersonnelAddresses(options, query ?? "", compact ? "issuedPlace" : undefined) : [],
    [open, options, query, compact]);

  useFloatingMenu(open, anchor, menu);
  function close() {
    setQuery(null);
    setActive(-1);
  }
  useEffect(() => {
    if (searching && anchor.current) {
      return bindAssignmentPickerDismissal(document, anchor.current, close, () => input.current?.focus());
    }
  }, [searching]);

  function load() {
    if (options) return;
    setFailed(false);
    if (name === "nationality") setOptions(nationalityOptions());
    else void addressOptions(!!compact).then(setOptions, () => setFailed(true));
  }
  function search(text: string) {
    if (!options && (query === null || failed)) load();
    setQuery(text);
    setActive(-1);
    setLimit(batch);
    if (menu.current) menu.current.scrollTop = 0;
  }
  function choose(result: PersonnelAddress) {
    setSelected(addressSelection(result));
    close();
    input.current?.focus();
  }
  function navigate(next: number) {
    setActive(next);
    setLimit(n => Math.max(n, next + 1));
    requestAnimationFrame(() => menu.current?.children[next]?.scrollIntoView({block:"nearest"}));
  }

  return <>
    {/* Only committed selections enter FormData. Text being searched never overwrites a saved address. */}
    {!compact && <input type="hidden" name={name} value={selected}/>}
    <div ref={anchor} data-compact={compact} className={[editor.field, wide && editor.wide, editor.search, css.control].filter(Boolean).join(" ")}>
      {!compact && <label htmlFor={id} className={editor.caption}>{label}</label>}
      <FormInput id={id} ref={input} aria-label={compact ? label : undefined} role="combobox" autoComplete="off" aria-autocomplete="list"
        aria-expanded={open} aria-controls={open ? id + "-list" : undefined}
        aria-activedescendant={matches[active] ? id + "-" + active : undefined}
        placeholder={compact ? "Chọn nơi cấp" : "Chọn " + label.toLocaleLowerCase("vi")} value={query ?? selected}
        maxLength={512} title={selected || undefined}
        onFocus={event => { load(); event.currentTarget.select(); }}
        onBlur={event => { if (!anchor.current?.contains(event.relatedTarget)) close(); }}
        onChange={event => search(event.target.value)}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Tab") { close(); return; }
          if (event.key === "Enter") {
            event.preventDefault();
            const result = matches[active] ?? matches[0];
            if (result) choose(result);
            return;
          }
          if (!open || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
          event.preventDefault();
          if (matches.length) navigate(event.key === "ArrowDown" ? (active + 1) % matches.length :
            (active <= 0 ? Math.min(matches.length, limit) - 1 : active - 1));
        }}/>
      {selected && query === null
        ? <IconButton className={editor.clear} label={"Bỏ chọn " + label} onClick={() => {
            setSelected(""); input.current?.focus();
          }}><X size={14}/></IconButton>
        : <MagnifyingGlass aria-hidden="true" size={19}/>}
      {open && <div ref={menu} id={id + "-list"} className={"form-menu-floating " + css.menu}
        role="listbox" aria-label={label} aria-busy={!options && !failed}
        onScroll={event => {
          const box = event.currentTarget;
          if (limit < matches.length && box.scrollTop + box.clientHeight >= box.scrollHeight - 60) {
            setLimit(limit + batch);
          }
        }}>
        {!matches.length
          ? <div role={failed ? "alert" : "status"}>{failed ? "Không tải được danh mục. Vui lòng thử lại."
            : options ? "Không có kết quả nào" : "Đang tải…"}</div>
          : matches.slice(0, limit).map((result, index) =>
            <button key={result.label} id={id + "-" + index} type="button" role="option"
              tabIndex={-1} aria-selected={selected === addressSelection(result)} data-active={active === index}
              aria-setsize={matches.length} aria-posinset={index + 1}
              onMouseDown={event => event.preventDefault()} onClick={() => choose(result)}>
              {result.label}{result.legacy && <span> (dữ liệu cũ)</span>}
            </button>
          )}
      </div>}
    </div>
    {!compact && name !== "nationality" && selected && <LegacyAddress key={selected} original={selected}
      onApply={ward => { setSelected(ward); input.current?.focus(); }}/>}
  </>;
}
