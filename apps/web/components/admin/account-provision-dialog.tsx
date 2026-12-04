"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { FormCheckbox, FormDatePicker, FormSelect, formatDateInputValue } from "@/components/ui/form-controls";
import { Button, FormField, FormInput, ModalDialog } from "@/components/ui/primitives";
import { Eye, X } from "@/lib/icons";
import { createAccountAction, type AccountFormState } from "@/lib/account-access-actions";
import type { AccountPermission, AccountProvisionEmployee, PermissionGroup } from "@/lib/account-access-api";
import styles from "./account-provision-dialog.module.css";

const initialState: AccountFormState = { ok: false };
type AccountProvisionDialogProps = {
  employees: AccountProvisionEmployee[];
  groups: PermissionGroup[];
  permissions?: AccountPermission[];
};

function suggestUsername(employee?: AccountProvisionEmployee) {
  const words = (employee?.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return ((words.pop() || "user") + words.map((word) => word[0]).join("")).slice(0, 60);
}

function getDefaultGroupId(groups: PermissionGroup[]) {
  return groups.find((group) => group.id === "grp-employees")?.id ?? groups.find((group) => group.role === "user")?.id ?? "";
}

function DialogForm({ employees, groups, permissions = [], onClose, onSuccess }: AccountProvisionDialogProps & {
  onClose: () => void; onSuccess?: (message?: string) => void;
}) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(createAccountAction, initialState);
  const [employeeId, setEmployeeId] = useState(employees[0]?.id ?? "");
  const employee = employees.find((item) => item.id === employeeId);
  const assignableGroups = groups.filter((group) => group.status === "active" && group.role === "user");
  const [groupId, setGroupId] = useState(getDefaultGroupId(assignableGroups));
  const group = assignableGroups.find(({ id }) => id === groupId);
  const [autoUsername, setAutoUsername] = useState(true);
  const [randomPassword, setRandomPassword] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState(suggestUsername(employee));
  const modules = [...new Set(permissions.filter(({ key }) => group?.permissionKeys.includes(key)).map(({ category }) => category))];

  useEffect(() => {
    if (state.ok) {
      router.refresh();
      onSuccess?.(state.message);
      onClose();
    }
  }, [onClose, onSuccess, router, state.ok, state.message]);

  if (!employee) return <p className={styles.empty}>Không còn hồ sơ nhân sự chờ cấp tài khoản.</p>;

  return <form action={formAction} className={styles.form} aria-busy={isPending}>
    <fieldset className={styles.fields} disabled={isPending}>
      {employees.length > 1 ? <FormField className={styles.field} label="Nhân sự">
        <FormSelect ariaLabel="Nhân sự" menuLabel="Nhân sự chưa có tài khoản" placeholder="Chọn nhân sự" value={employeeId}
          onValueChange={(id) => { setEmployeeId(id); setUsername(suggestUsername(employees.find((item) => item.id === id))); }}
          options={employees.map((item) => ({ value: item.id, label: item.name, description: `${item.code} · ${item.department}` }))} />
      </FormField> : null}
      <input type="hidden" name="employeeId" value={employee.id} />
      <input type="hidden" name="displayName" value={employee.name} />
      <input type="hidden" name="adminRole" value="user" />
      <input type="hidden" name="accountStatus" value="active" />
      <input type="hidden" name="requirePasswordChange" value="on" />
      <FormField className={styles.field} label={<>Tên đăng nhập <b>*</b></>}>
        <FormInput aria-label="Tên đăng nhập" name="username" value={autoUsername ? suggestUsername(employee) : username}
          onChange={(event) => setUsername(event.target.value)} disabled={autoUsername} required minLength={2} maxLength={80}
          autoComplete="off" placeholder="Gồm chữ cái, số và các ký tự: ., @" />
      </FormField>
      <FormField className={`${styles.field} ${styles.groupField}`} label={<>Nhóm người dùng <b>*</b></>}>
        <FormSelect ariaLabel="Nhóm người dùng" floating menuLabel="Nhóm người dùng" name="permissionGroupId" value={groupId}
          onValueChange={setGroupId} required placeholder="Chọn nhóm người dùng" options={assignableGroups.map((item) => ({
            value: item.id, label: item.name, description: `${(item.licensePlan ?? "standard").toUpperCase()} · ${item.summary}`
          }))} />
        {groupId ? <button type="button" className={styles.clearGroup} aria-label="Bỏ nhóm người dùng" onClick={(event) => { event.preventDefault(); setGroupId(""); }}><X size={16} aria-hidden="true" /></button> : null}
      </FormField>
      {group ? <div className={styles.groupInfo} aria-live="polite">
        <p>Loại tài khoản: <strong>{(group.licensePlan ?? "standard").toUpperCase()}</strong></p>
        <p>Được sử dụng bởi các phân hệ: {modules.length ? modules.join(", ").toLocaleUpperCase("vi") : group.summary}</p>
      </div> : null}
      <FormField className={`${styles.field} ${styles.password}`} label="Mật khẩu">
        <FormInput aria-label="Mật khẩu" type={showPassword ? "text" : "password"} name="initialPassword" disabled={randomPassword}
          required={!randomPassword} minLength={8} maxLength={128} autoComplete="new-password" />
        <button className={styles.eye} type="button" aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          disabled={randomPassword} onClick={() => setShowPassword((value) => !value)}>
          {showPassword ? <X size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
        </button>
      </FormField>
      <div className={styles.checks}>
        <FormCheckbox name="autoUsername" checked={autoUsername} onChange={(event) => setAutoUsername(event.target.checked)} label="Tự động tạo tên đăng nhập( {name}{number} )" />
        <FormCheckbox name="randomPassword" checked={randomPassword} onChange={(event) => setRandomPassword(event.target.checked)} label="Để mật khẩu ngẫu nhiên" />
        <FormCheckbox name="sendInviteEmail" defaultChecked label="Gửi email thông tin đăng nhập cho người dùng" />
      </div>
      {/* Helios requires a real email for the identity. Do not invent an address for a new profile. */}
      {employee.email ? <input type="hidden" name="email" value={employee.email} /> : <FormField className={styles.field} label={<>Email công việc <b>*</b></>}>
        <FormInput aria-label="Email công việc" name="email" type="email" required maxLength={254} placeholder="Nhập email để cấp tài khoản" key={employee.id} />
      </FormField>}
      <FormField className={styles.field} label="Ngày kích hoạt">
        <FormDatePicker ariaLabel="Ngày kích hoạt" floating name="activationDate" defaultValue={formatDateInputValue(new Date())} placeholder="dd/mm/yyyy" required />
      </FormField>
      {state.error ? <p className={styles.error} role="alert">{state.error}</p> : null}
    </fieldset>
    <footer className={styles.actions}>
      <Button variant="secondary" onClick={onClose} disabled={isPending}>HỦY BỎ</Button>
      <Button variant="primary" type="submit" disabled={isPending || !groupId}>{isPending ? "ĐANG CẬP NHẬT…" : "CẬP NHẬT"}</Button>
    </footer>
  </form>;
}

export function AccountActivationModal({ employees, groups, permissions, onClose, onSuccess }: AccountProvisionDialogProps & {
  onClose: () => void; onSuccess?: (message?: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialogRef.current?.showModal(); }, []);
  return createPortal(<ModalDialog ref={dialogRef} title="Kích hoạt tài khoản" className={styles.dialog}
    onKeyDownCapture={(event) => {
      if (event.key !== "Escape") return;
      const trigger = dialogRef.current?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]');
      if (trigger) { event.preventDefault(); event.stopPropagation(); trigger.click(); }
    }}
    onCloseRequest={() => { if (!dialogRef.current?.querySelector('[aria-busy="true"]')) onClose(); }}
    onCancel={(event) => {
      event.preventDefault();
      if (!dialogRef.current?.querySelector('[aria-expanded="true"], [aria-busy="true"]')) onClose();
    }}>
    <DialogForm employees={employees} groups={groups} permissions={permissions} onClose={onClose} onSuccess={onSuccess} />
  </ModalDialog>, document.body);
}

export function AccountProvisionDialog(props: AccountProvisionDialogProps) {
  const [open, setOpen] = useState(false);
  return <><Button variant="primary" onClick={() => setOpen(true)}>Kích hoạt tài khoản</Button>
    {open ? <AccountActivationModal {...props} onClose={() => setOpen(false)} /> : null}</>;
}
