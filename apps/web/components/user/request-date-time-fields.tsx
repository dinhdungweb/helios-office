"use client";

import { FormDatePicker } from "@/components/ui/form-controls";
import { FormTimePicker } from "@/components/ui/form-time-picker";
import { X } from "@/lib/icons";

type FieldProps = {
  label: string;
  ariaLabel?: string;
  value: string;
  onValueChange: (value: string) => void;
  required?: boolean;
};

export function RequestDateField({ label, ariaLabel, value, onValueChange, required, min, max, readOnly }: FieldProps & {
  min?: string;
  max?: string;
  readOnly?: boolean;
}) {
  return (
    <div className="leave-field request-date-field">
      <span>{label}{required && <> <strong>*</strong></>}</span>
      <div className="request-date-field-control">
        <FormDatePicker ariaLabel={ariaLabel ?? label} floating min={min} max={max} value={value} required={required} disabled={readOnly} onValueChange={onValueChange} placeholder="dd/mm/yyyy" />
        {!required && !readOnly && value && (
          <button className="icon-button request-date-clear" type="button" aria-label={`Bỏ ${label.toLocaleLowerCase("vi")}`} onClick={() => onValueChange("")}>
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

export function RequestTimeField({ label, ariaLabel, value, onValueChange, required }: FieldProps) {
  return (
    <div className="leave-field">
      <span>{label}{required && <> <strong>*</strong></>}</span>
      <FormTimePicker ariaLabel={ariaLabel ?? label} value={value} onValueChange={onValueChange} required={required} />
    </div>
  );
}
