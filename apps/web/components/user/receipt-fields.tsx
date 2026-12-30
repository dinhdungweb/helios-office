"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { FormCheckbox, FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import { ListBullets, CloudUpload, Paperclip, X } from "@/lib/icons";
import type { getReceiptsAction } from "@/lib/personnel-category-actions";
import type { EmployeeDirectoryRecord } from "@/lib/employee-directory-api";
import { profileEditorChanges } from "@/lib/employee-directory-edit";
import { updateEmployeeDirectoryAction } from "@/lib/employee-directory-actions";
import { uploadEmployeeDocumentAction } from "@/lib/employee-profile-actions";
import css from "./receipt-fields.module.css";

export type ReceiptResult = Awaited<ReturnType<typeof getReceiptsAction>>;
type ReceiptEmployee = Pick<EmployeeDirectoryRecord,"id"|"profileData"|"documents">;
type Props = { receipts: ReceiptResult; employee?: ReceiptEmployee; compact?: boolean };
const options = [
  { value: "complete", label: "Đã nộp đủ", description: "Tình trạng hồ sơ đã nộp đủ" },
  { value: "incomplete", label: "Nộp còn thiếu", description: "Tình trạng hồ sơ nộp còn thiếu." },
];

export function ReceiptFields({ receipts, employee, compact }: Props) {
  const profile = employee?.profileData ?? {};
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [dates, setDates] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<Record<string, string>>({});
  if (!receipts.ok) return <p role="alert">{receipts.error}</p>;
  const { items, policy } = receipts.data;
  const ordered = [...items].sort((a, b) =>
    compact ? a.createdAt.localeCompare(b.createdAt) : a.name.localeCompare(b.name, "en", { sensitivity: "base" }),
  );
  return (
    <div className={compact ? css.compact : css.fields}>
      <div className={css.status}>
        <span>
          Tình trạng hồ sơ <em>*</em>
        </span>
        <FormSelect
          name="onboardingStatus"
          ariaLabel="Tình trạng hồ sơ"
          floating
          required
          menuLabel="Tình trạng hồ sơ"
          placeholder="Tình trạng hồ sơ"
          options={options}
          defaultValue={profile.onboardingStatus === "complete" ? "complete" : "incomplete"}
          onValueChange={(v) => {
            if (v === "complete" && policy.autoComplete)
              setChecks(Object.fromEntries(items.map((item) => [item.code, true])));
          }}
        />
      </div>
      {ordered.map(({ name, code, attachment }) => {
        const flag = "onboardingItem" + code,
          date = "onboardingDate" + code,
          file = "onboardingFile" + code;
        const picked = dates[code] ?? (typeof profile[date] === "string" ? profile[date] : "");
        const checked = checks[code] ?? (profile[flag] === true || profile[flag] === "on");
        const documents =
          employee?.documents?.filter((d) => d.fieldName === file || d.receiptFields?.includes(file)) ?? [];
        return (
          <div key={code} className={css.row}>
            <input type="hidden" name={flag} value={String(checked)} />
            <FormCheckbox
              label={name}
              checked={checked}
              onChange={(event) => {
                const value = event.target.checked;
                setChecks((old) => ({ ...old, [code]: value }));
                if (!value) setFiles((old) => ({ ...old, [code]: "" }));
              }}
            />
            {checked && (
              <>
                <div className={css.files}>
                  {attachment && (
                    <>
                      {documents.map((doc) => (
                        <a
                          key={doc.id}
                          title={doc.fileName}
                          aria-label={doc.fileName}
                          href={"/api/employees/" + employee?.id + "/documents/" + doc.id}
                        >
                          <Paperclip size={17} />
                        </a>
                      ))}
                      <label title={files[code] || "Đính kèm " + name} className={css.upload}>
                        <CloudUpload size={20} />
                        <input
                          type="file"
                          aria-label={"Đính kèm " + name}
                          name={file}
                          onChange={(event) => {
                            const filename = event.target.files?.[0]?.name ?? "";
                            setFiles((old) => ({ ...old, [code]: filename }));
                          }}
                        />
                      </label>
                    </>
                  )}
                </div>
                <div className={css.date}>
                  <FormDatePicker
                    floating
                    name={date}
                    placeholder="dd/mm/yyyy"
                    ariaLabel={"Ngày tiếp nhận " + name}
                    value={picked}
                    onValueChange={(value) => setDates((old) => ({ ...old, [code]: value }))}
                  />
                  {picked && (
                    <button
                      type="button"
                      aria-label={"Xóa ngày tiếp nhận " + name}
                      className={css.clear}
                      onClick={() => setDates((old) => ({ ...old, [code]: "" }))}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
                {files[code] && <small className={css.filename}>{files[code]}</small>}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

export async function uploadReceipts(id: string, current: FormData) {
  for (const [name, file] of current) {
    if (!/^onboardingFile[0-9]+$/.test(name) || typeof file === "string" || !file.size) continue;
    const data = new FormData();
    data.set("file", file);
    data.set("fieldName", name);
    const result = await uploadEmployeeDocumentAction(id, data);
    if (!result.ok) return result.error || "Không lưu được tệp đính kèm.";
  }
}

export function ReceiptQuick({ employee, receipts, onClose }: Props & { employee: ReceiptEmployee; onClose?:()=>void }) {
  const [open, toggle] = useState(Boolean(onClose)),
    [error, fail] = useState(""),
    [saving, start] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null),
    form = useRef<HTMLFormElement>(null),
    before = useRef<FormData | null>(null);
  const router = useRouter();
  useEffect(() => {
    if (!open || !form.current) return;
    before.current = new FormData(form.current);
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, [open]);
  const close = () => {
    if (!saving) { toggle(false); onClose?.(); }
  };
  const label = "Cập nhật thủ tục tiếp nhận";
  return (
    <>
      {!onClose && <button
        type="button"
        className="icon-button"
        title={label}
        aria-label={label}
        onClick={() => {
          fail("");
          toggle(true);
        }}
      >
        <ListBullets size={17} />
      </button>}
      {open &&
        createPortal(
          <ModalDialog
            ref={dialog}
            title={label}
            className={css.dialog}
            onCloseRequest={close}
            onCancel={(event) => {
              event.preventDefault();
              close();
            }}
          >
            <form
              ref={form}
              onSubmit={(event) => {
                event.preventDefault();
                if (!before.current || saving) return;
                const current = new FormData(event.currentTarget);
                const changes = profileEditorChanges(before.current, current);
                changes.set("employeeId", employee.id);
                start(async () => {
                  fail("");
                  const result = await updateEmployeeDirectoryAction({ ok: false }, changes);
                  if (!result.ok) return fail(result.error || "Không lưu được hồ sơ.");
                  const warning = await uploadReceipts(employee.id, current);
                  router.refresh();
                  if (warning) return fail("Không lưu đủ tệp. " + warning);
                  toggle(false);
                  onClose?.();
                });
              }}
            >
              <div className={css.body}>
                <fieldset disabled={saving}>
                  <ReceiptFields compact employee={employee} receipts={receipts} />
                  {error && <p role="alert">{error}</p>}
                </fieldset>
              </div>
              <div className="account-dialog-actions">
                <button className="primary-button" disabled={saving}>
                  CẬP NHẬT
                </button>
                <button className="secondary-button" type="button" disabled={saving} onClick={close}>
                  HỦY BỎ
                </button>
              </div>
            </form>
          </ModalDialog>,
          document.body,
        )}
    </>
  );
}
