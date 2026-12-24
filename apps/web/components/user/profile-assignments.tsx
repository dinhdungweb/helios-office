"use client";
import { useRef, useEffect, useState, useTransition } from "react";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { FormField, ModalDialog } from "@/components/ui/primitives";
import { Plus, Trash } from "@/lib/icons";
import { assignRoles } from "./profile-assignment-action";
import { saveMovement } from "@/lib/contract-actions";
import { useRouter } from "next/navigation";
import css from "./profile-detail.module.css";

type Option = { name: string; id: string };
export type AssignOptions = { departments: Option[]; positions: Option[]; titles: Option[]; scopes: Option[] };
export function ProfileAssignments({
  employeeId,
  options,
  error,
}: {
  employeeId: string;
  options?: AssignOptions;
  error?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState([0]),
    [message, setMessage] = useState("");
  const [busy, start] = useTransition();
  const next = useRef(1);
  const router = useRouter();
  useEffect(() => {
    const url = new URL(location.href);
    if (url.searchParams.get("assign") === "1") {
      dialog.current?.showModal();
      url.searchParams.delete("assign");
      history.replaceState(null, "", url);
    }
  }, []);
  const close = () => {
    if (!busy) dialog.current?.close();
  };
  function picker(id: number, name: string, label: string, list: Option[], optional = false) {
    return (
      <FormField label={label}>
        <FormSelect
          name={id + "-" + name}
          ariaLabel={label}
          menuLabel={label}
          placeholder={"Chọn " + label.toLowerCase()}
          options={list.map((o) => ({ value: o.id, label: o.name }))}
          floating
          defaultValue={optional ? "main" : ""}
          required={!optional}
        />
      </FormField>
    );
  }
  return (
    <ModalDialog
      ref={dialog}
      title="Thêm kiêm nhiệm"
      className={css.assign}
      onCloseRequest={close}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      {error || !options ? (
        <p className={css.empty} role="alert">
          {error ?? "Chưa tải được danh mục kiêm nhiệm."}
        </p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            start(async () => {
              const msg = await assignRoles(employeeId, form);
              setMessage(msg);
              if (!msg) {
                dialog.current?.close();
                router.refresh();
              }
            });
          }}
        >
          {rows.map((id) => (
            <div key={id} className={css.entry}>
              <input type="hidden" name="row" value={id} />
              <FormField label="Ngày bắt đầu">
                <FormDatePicker name={id + "-startsOn"} placeholder="Chọn ngày" required floating />
              </FormField>
              <FormField label="Ngày kết thúc">
                <FormDatePicker name={id + "-endsOn"} placeholder="Chọn ngày" floating />
              </FormField>
              {picker(id, "departmentId", "Phòng ban kiêm nhiệm", options.departments)}
              {picker(id, "positionId", "Vị trí", options.positions)}
              {picker(id, "jobTitleId", "Chức vụ", options.titles)}
              {picker(id, "managementScope", "Quyền nhân sự", options.scopes, true)}
              {rows.length > 1 && (
                <button
                  className="icon-button"
                  aria-label="Xóa dòng"
                  type="button"
                  onClick={() => setRows(rows.filter((n) => n !== id))}
                >
                  <Trash size={16} />
                </button>
              )}
            </div>
          ))}
          <div className={css.footer}>
            <button
              type="button"
              className="icon-button"
              disabled={rows.length >= 25 || busy}
              aria-label="Thêm dòng"
              onClick={() => setRows([...rows, next.current++])}
            >
              <Plus size={18} />
            </button>
            <small>Phạm vi quản lý được ghi trong hồ sơ. Quyền truy cập tài khoản được cấp riêng.</small>
          </div>
          {message && (
            <p role="alert" className="account-dialog-error">
              {message}
            </p>
          )}
          <div className={css.footer}>
            <button className="primary-button" disabled={busy}>
              Cập nhật
            </button>
            <button className="secondary-button" type="button" disabled={busy} onClick={close}>
              Hủy bỏ
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}

export function InsuranceAction({ employeeId }: { employeeId: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const router = useRouter();
  const close = () => {
    if (!busy) dialog.current?.close();
  };
  return (
    <>
      <button
        className="icon-button"
        type="button"
        aria-label="Thêm khai báo bảo hiểm"
        onClick={() => {
          setError("");
          dialog.current?.showModal();
        }}
      >
        <Plus size={16} />
      </button>
      <ModalDialog
        title="Khai báo bảo hiểm"
        ref={dialog}
        onCloseRequest={close}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            start(async () => {
              const result = await saveMovement({
                employeeId,
                kind: String(form.get("kind")),
                effectiveDate: String(form.get("effectiveDate")),
              });
              if (!result.ok) setError(result.error);
              else {
                dialog.current?.close();
                router.refresh();
              }
            });
          }}
        >
          <div className={css.entry}>
            <FormField label="Loại khai báo">
              <FormSelect
                name="kind"
                defaultValue="increase"
                placeholder="Chọn loại"
                ariaLabel="Loại khai báo"
                menuLabel="Loại khai báo"
                options={[
                  { value: "increase", label: "Báo tăng" },
                  { value: "decrease", label: "Báo giảm" },
                ]}
                floating
                required
              />
            </FormField>
            <FormField label="Ngày hiệu lực">
              <FormDatePicker name="effectiveDate" placeholder="Chọn ngày" required floating />
            </FormField>
          </div>
          {error && (
            <p className="account-dialog-error" role="alert">
              {error}
            </p>
          )}
          <div className={css.footer}>
            <button className="primary-button" disabled={busy}>
              Cập nhật
            </button>
            <button className="secondary-button" type="button" disabled={busy} onClick={close}>
              Hủy bỏ
            </button>
          </div>
        </form>
      </ModalDialog>
    </>
  );
}
