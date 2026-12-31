"use client";

import { useState, useTransition } from "react";
import { useModal } from "@/components/admin/department-catalog-dialog";
import { buildDepartmentOptions } from "@/components/admin/org-chart-settings-board";
import { FormSelect } from "@/components/ui/form-controls";
import { FormField, FormInput, ModalDialog } from "@/components/ui/primitives";
import { PERMISSION_STRUCTURES } from "@/lib/department-directory";
import { restoreDepartmentRowAction } from "@/lib/department-tools-actions";
import type { DepartmentRecord } from "@/lib/org-chart-api";

// HR-09: "Khôi phục phòng ban" of 1Office. Only the code and the parent can change on the way back.
export function DepartmentRestoreDialog({ department, departments, onClose, onRestored }: {
  department: DepartmentRecord;
  departments: DepartmentRecord[];
  onClose: () => void;
  onRestored: () => void;
}) {
  const dialog = useModal();
  const parents = buildDepartmentOptions(departments, department.id);
  const [code, setCode] = useState(department.code);
  const [parentId, setParentId] = useState(parents.some(({ value }) => value === department.parentId) ? department.parentId! : "");
  const [error, setError] = useState("");
  const [saving, save] = useTransition();
  const close = () => { if (!saving) onClose(); };

  return (
    <ModalDialog ref={dialog} className="org-department-dialog org-department-dialog--quick" title="Khôi phục phòng ban"
      onCancel={(event) => { event.preventDefault(); close(); }} onCloseRequest={close}>
      <form className="account-dialog-form org-department-form" autoComplete="off" onSubmit={(event) => {
        event.preventDefault();
        setError("");
        save(async () => {
          const result = await restoreDepartmentRowAction(department.id, { code: code.trim(), parentId: parentId && parentId !== "none" ? parentId : null });
          if (result.ok) onRestored();
          else setError(result.error);
        });
      }}>
        <div className="account-dialog-grid org-department-form-grid">
          <FormField label={<>Cấu trúc quyền <b aria-hidden="true">*</b></>}>
            <FormInput disabled value={PERMISSION_STRUCTURES[department.permissionStructure] ?? ""} />
          </FormField>
          <FormField label="Mã">
            <FormInput required maxLength={100} placeholder="Nhập mã phòng ban" value={code} onChange={(event) => setCode(event.target.value)} />
          </FormField>
          <FormField label={<>Tên phòng ban <b aria-hidden="true">*</b></>} wide>
            <FormInput disabled value={department.name} />
          </FormField>
          <FormField label="Thuộc phòng ban" wide>
            <FormSelect ariaLabel="Chọn phòng ban cấp cha" menuLabel="Danh sách phòng ban cấp cha" placeholder="Chọn phòng ban"
              value={parentId} onValueChange={setParentId} options={parents} />
          </FormField>
        </div>
        {error ? <p className="account-dialog-error" role="alert">{error}</p> : null}
        <div className="account-dialog-actions org-department-actions">
          <button className="secondary-button" type="button" onClick={close} disabled={saving}>HỦY BỎ</button>
          <button className="primary-button" type="submit" disabled={saving}>{saving ? "ĐANG XỬ LÝ" : "CẬP NHẬT"}</button>
        </div>
      </form>
    </ModalDialog>
  );
}
