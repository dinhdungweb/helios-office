"use client";

import { useState } from "react";
import { FormSelect } from "@/components/ui/form-controls";
import { catalogLimit, type RequestCatalogItem } from "@/lib/request-format";
import { RequestCatalogDialog, type ReasonCatalogKind } from "./request-catalog-dialog";

type Choice = { id: string; name: string; maximum?: number | null; period?: RequestCatalogItem["period"] };

// A choice from one of the request lists (LV-40). `current` is what the request already holds: it stays
// visible when the list is loading or no longer has it.
export function RequestCatalogField<Item extends Choice>({ label, ariaLabel = label, kind, placeholder, choices, current, required, outlined, limits, clearable, allowCreate, onChange, onCreated }: {
  label: string; ariaLabel?: string; kind: ReasonCatalogKind; placeholder: string; choices?: Item[]; current?: { id?: string; name: string };
  required?: boolean; outlined?: boolean; limits?: boolean; clearable?: boolean; allowCreate?: boolean;
  onChange: (item?: Item) => void; onCreated: () => void;
}) {
  const [creating, setCreating] = useState<string>();
  const known = choices?.find(({ id, name }) => current?.id ? id === current.id : name === current?.name);
  const value = known?.id ?? (current?.name ? "current" : "");
  const options = [
    ...(clearable && value ? [{ value: "", label: placeholder }] : []),
    ...(!known && current?.name ? [{ value: "current", label: current.name }] : []),
    ...(choices ?? []).map((item) => ({ value: item.id, label: item.name, description: limits ? `${item.maximum ? "Tối đa " : ""}${catalogLimit(item)}` : undefined }))
  ];
  return <div className={outlined ? "leave-field request-outline-field" : "leave-field"}>
    <span>{label}{required && <> <strong>*</strong></>}</span>
    <FormSelect ariaLabel={ariaLabel} menuLabel={ariaLabel} placeholder={placeholder} floating creatable registeredOnly required={required} value={value} options={options}
      onValueChange={(id) => { if (id !== "current") onChange(choices?.find((item) => item.id === id)); }}
      createOptionLabel="Tạo nhanh" onCreateOption={allowCreate ? setCreating : undefined} />
    {creating !== undefined && <RequestCatalogDialog kind={kind} initialName={creating} onClose={() => setCreating(undefined)} onSaved={(items) => {
      setCreating(undefined);
      onCreated();
      const added = items.find(({ active }) => active);
      if (added) onChange(added as unknown as Item);
    }} />}
  </div>;
}
