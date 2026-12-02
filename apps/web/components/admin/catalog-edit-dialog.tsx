"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { FormField, FormInput, ModalDialog } from "@/components/ui/primitives";
import { updateCatalogItemAction, type CatalogResource } from "@/lib/catalog-update-actions";

export type CatalogEditField = {
  name: string;
  label: string;
  type?: "text" | "amount" | "number" | "date" | "select";
  required?: boolean;
  options?: Array<{ value: string; label: string }>;
};

const STATUS_FIELD: CatalogEditField = {
  name: "status",
  label: "Trạng thái",
  type: "select",
  options: [
    { value: "active", label: "Hoạt động" },
    { value: "archived", label: "Không hoạt động" }
  ]
};

const toPayload = (fields: CatalogEditField[], values: Record<string, string>) =>
  Object.fromEntries(
    fields.map((field) => {
      const raw = (values[field.name] ?? "").trim();
      if (field.type === "amount") return [field.name, raw ? Number.parseInt(raw.replace(/[^\d]/g, ""), 10) || 0 : 0];
      if (field.type === "number") return [field.name, raw ? Number(raw) : undefined];
      if (field.type === "date") return [field.name, raw || null];
      if (field.type === "select") return [field.name, raw || undefined];
      return [field.name, raw];
    })
  );

// HR-12 → HR-16: one dialog to edit an item of any personnel catalog (and archive / restore it).
export function CatalogEditDialog({
  resource,
  itemId,
  title,
  fields,
  initial,
  onClose
}: {
  resource: CatalogResource;
  itemId: string;
  title: string;
  fields: CatalogEditField[];
  // The record being edited; only the fields listed are read.
  initial: Record<string, unknown>;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const router = useRouter();
  const allFields = [...fields, STATUS_FIELD];
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(allFields.map((field) => [field.name, initial[field.name] === null || initial[field.name] === undefined ? "" : String(initial[field.name])]))
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  const save = () => {
    const missing = allFields.find((field) => field.required && !(values[field.name] ?? "").trim());
    if (missing) return setError(`Hãy nhập ${missing.label.toLocaleLowerCase("vi")}.`);
    setError(null);
    startSaving(async () => {
      const result = await updateCatalogItemAction(resource, itemId, toPayload(allFields, values));
      if (!result.ok) return setError(result.error);
      router.refresh();
      onClose();
    });
  };

  return (
    <ModalDialog className="position-catalog-dialog catalog-edit-dialog" ref={dialogRef} title={title} onCloseRequest={onClose}>
      <form
        className="account-dialog-form position-catalog-dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        {allFields.map((field) => (
          <FormField key={field.name} label={field.required ? <>{field.label} <b>*</b></> : field.label}>
            {field.type === "select" ? (
              <select className="form-control" value={values[field.name]} onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))} aria-label={field.label}>
                {field.name !== "status" ? <option value="">—</option> : null}
                {(field.options ?? []).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : (
              <FormInput
                type={field.type === "date" ? "date" : field.type === "number" ? "number" : "text"}
                inputMode={field.type === "amount" ? "numeric" : undefined}
                value={values[field.name]}
                onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}
                aria-label={field.label}
              />
            )}
          </FormField>
        ))}
        {error ? <p className="account-dialog-error" role="alert">{error}</p> : null}
        <div className="account-dialog-actions position-catalog-dialog-actions">
          <button className="secondary-button" type="button" onClick={onClose}>
            HỦY BỎ
          </button>
          <button className="primary-button" disabled={saving} type="submit">
            {saving ? "ĐANG LƯU..." : "LƯU"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
