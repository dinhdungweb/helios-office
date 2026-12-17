"use client";
import { FormSelect } from "@/components/ui/form-controls";
import { X } from "@/lib/icons";
import styles from "./attendance-machines.module.css";
export function MachineSelect({ value, onChange, label, options, required = false, disabled = false, searchable = false, placeholder }: { value?: string; onChange: (value: string) => void; label: string; options: Array<{value: string; label: string}>; required?: boolean; disabled?: boolean; searchable?: boolean; placeholder?: string }) {
  return <div className={`${styles.machineSelect} ${value ? styles.hasSelection : ""}`}><FormSelect floating creatable={searchable} registeredOnly={searchable} ariaLabel={label} menuLabel={label} placeholder={placeholder ?? label} value={value ?? ""} onValueChange={onChange} options={options} disabled={disabled} required={required} />{value ? <button type="button" className={styles.clearSelection} aria-label={`Xóa ${label}`} disabled={disabled} onClick={() => onChange("")}><X size={14} /></button> : null}</div>;
}
