"use client";

import { FormSelect, type FormSelectOption } from "@/components/ui/form-controls";

export function RequestSelectField({
  label, ariaLabel = label, options, placeholder, value, onValueChange, required, disabled, outlined, creatable, maxLength
}: {
  label: string;
  ariaLabel?: string;
  options: FormSelectOption[];
  placeholder: string;
  value: string;
  onValueChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  outlined?: boolean;
  creatable?: boolean;
  maxLength?: number;
}) {
  return (
    <div className={outlined ? "leave-field request-outline-field" : "leave-field"}>
      <span>{label}{required && <> <strong>*</strong></>}</span>
      <FormSelect
        ariaLabel={ariaLabel}
        menuLabel={ariaLabel}
        placeholder={placeholder}
        value={value}
        options={options}
        onValueChange={onValueChange}
        required={required}
        disabled={disabled}
        floating
        creatable={creatable}
        maxLength={maxLength}
      />
    </div>
  );
}

export function RequestTextArea({
  label = "Mô tả", placeholder = "Nhập mô tả", value, onValueChange, required
}: {
  label?: string;
  placeholder?: string;
  value: string;
  onValueChange: (value: string) => void;
  required?: boolean;
}) {
  return (
    <label className="leave-field leave-simple-description">
      <span>{label}{required && <> <strong>*</strong></>}</span>
      <textarea rows={1} value={value} onChange={(event) => onValueChange(event.currentTarget.value)} maxLength={5000} placeholder={placeholder} required={required} />
    </label>
  );
}
