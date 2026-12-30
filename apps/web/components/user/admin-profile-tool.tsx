"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { FormSelect } from "@/components/ui/form-controls";
import { FormField, FormInput, FormTextarea, ModalDialog } from "@/components/ui/primitives";
import dynamic from "next/dynamic";
import {
  profileMailSenders,
  changeProfileAccount,
  createProfileTask,
  loadAdminTool,
} from "@/lib/admin-profile-actions";
import { updateEmployeeDirectoryAction } from "@/lib/employee-directory-actions";
import { EmployeeLabelAssignment } from "./employee-labels";
import { ReceiptQuick } from "./receipt-fields";
import { InternalDisciplineDialog } from "./internal-discipline-dialog";
import { PersonnelEditRelated } from "./personnel-edit-related";
import { actionNames } from "./profile-display";
import type { ProfileMenuEmployee } from "./admin-profile-menu";
import css from "./admin-profile.module.css";
export type ProfileTool = "related" | "create" | "receipt" | "discipline" | "labels" | "email" | "lock";
type Props = { tool: ProfileTool; employee: ProfileMenuEmployee; close: () => void };
type Model = Awaited<ReturnType<typeof loadAdminTool>>;
const MailComposer = dynamic(() => import("@/components/admin/mailing/mail-messages").then((m) => m.SendDialog), {
  ssr: false,
});
export function AdminProfileTool({ employee, tool, close, notify }: Props & { notify: (text: string) => void }) {
  const [mail, setMail] = useState<Awaited<ReturnType<typeof profileMailSenders>>>();
  useEffect(() => {
    if (tool !== "email") return;
    let current = true;
    profileMailSenders(employee.id)
      .then((m) => {
        if (current) setMail(m);
      })
      .catch(() => {
        if (current) setMail(null);
      });
    return () => {
      current = false;
    };
  }, [employee.id, tool]);
  const [model, setModel] = useState<Model | null>(null);
  const router = useRouter();
  const saved = () => {
    close();
    router.refresh();
  };
  useEffect(() => {
    if (tool === "labels" || tool === "email" || tool === "lock") return;
    let active = true;
    loadAdminTool(employee.id, tool)
      .then((m) => {
        if (active) setModel(m);
      })
      .catch(() => {
        if (active) setModel({ kind: "error", error: "Không tải được dữ liệu." });
      });
    return () => {
      active = false;
    };
  }, [employee.id, tool]);
  if (tool === "email") {
    if (mail === undefined)
      return createPortal(
        <div role="status" className={css.toast}>
          Đang tải tài khoản gửi…
        </div>,
        document.body,
      );
    if (mail?.senders.length)
      return createPortal(
        <MailComposer profileMail={mail} sender={mail.senders[0]} close={close} notify={notify} options={[]} />,
        document.body,
      );
    if (!mail)
      return createPortal(
        <ToolForm
          tool={tool}
          employee={employee}
          saved={saved}
          close={close}
          model={{ kind: "error", error: "Không đọc được email công việc hoặc hồ sơ đã thay đổi." }}
        />,
        document.body,
      );
    return createPortal(
      <ToolForm
        tool={tool}
        employee={{ ...employee, workEmail: mail.to }}
        saved={saved}
        close={close}
        model={null}
      />,
      document.body,
    );
  }
  if (tool === "labels") return <EmployeeLabelAssignment employee={employee} onClose={close} onSaved={saved} />;
  if (model?.kind === "receipt")
    return <ReceiptQuick employee={model.employee} receipts={model.receipts} onClose={close} />;
  if (model?.kind === "discipline")
    return createPortal(
      <InternalDisciplineDialog
        employeeId={employee.id}
        employeeName={employee.fullName}
        data={model.data}
        onClose={close}
      />,
      document.body,
    );
  return createPortal(
    <ToolForm tool={tool} employee={employee} close={close} saved={saved} model={model} />,
    document.body,
  );
}
function ToolForm({ employee, tool, close, model, saved }: Props & { model: Model | null; saved: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, saving] = useState(false),
    [error, fail] = useState(""),
    [created, stop] = useState(false);
  const unlock = employee.accountStatus === "closed";
  const title = tool === "lock" && unlock ? "Mở khóa tài khoản" : actionNames[tool];
  const usable =
    tool === "lock" || (tool === "email" && !model) || model?.kind === "related" || model?.kind === "create";
  const cancel = () => {
    if (!busy) close();
  };
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!usable || busy || created) return;
    const form = new FormData(event.currentTarget);
    const input = (name: string) => String(form.get(name) ?? "").trim();
    saving(true);
    fail("");
    try {
      if (tool === "email" && employee.workEmail) {
        const recipient = employee.workEmail.trim();
        if (!/^[^\s@?&,;:]+@[^\s@?&,;:]+$/.test(recipient)) return fail("Email công việc không hợp lệ.");
        window.location.href =
          "mailto:" +
          encodeURIComponent(recipient).replace("%40", "@") +
          "?subject=" +
          encodeURIComponent(input("subject").replace(/[\r\n]/g, " ")) +
          "&body=" +
          encodeURIComponent(input("body"));
        close();
        return;
      }
      if (tool === "lock" && employee.accountId) {
        const result = await changeProfileAccount(employee.id, employee.accountId, unlock ? "activate" : "close");
        if (result.error) return fail(result.error);
      } else if (model?.kind === "related") {
        const rows = JSON.parse(input("relatedObjects"));
        if (
          !Array.isArray(rows) ||
          rows.some(
            (row) =>
              !row.targetId &&
              !(
                Array.isArray(model.profile.relatedObjects) &&
                model.profile.relatedObjects.some((old) => old.kind === row.kind && !old.targetId)
              ),
          )
        )
          return fail("Vui lòng chọn đối tượng cần liên kết.");
        const patch = new FormData();
        patch.set("employeeId", employee.id);
        patch.set("profileChanges", JSON.stringify({ relatedObjects: rows }));
        const result = await updateEmployeeDirectoryAction({ ok: false }, patch);
        if (!result.ok) return fail(result.error || "Không lưu được liên kết.");
      } else if (model?.kind === "create") {
        const result = await createProfileTask(employee.id, input("templateId"), input("title"));
        if (result.created) stop(true);
        if (result.error) return fail(result.error);
      } else return;
      saved();
    } catch {
      fail("Không thực hiện được thao tác. Vui lòng kiểm tra lại.");
    } finally {
      saving(false);
    }
  }
  return (
    <ModalDialog
      title={title}
      ref={ref}
      className={css.dialog}
      style={{ width: tool === "related" ? 780 : 540 }}
      onCloseRequest={cancel}
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <form onSubmit={submit}>
        <div className={css.body}>
          {!usable ? model?.kind === "error" ? <p role="alert">{model.error}</p> : <p>Đang tải…</p> : null}
          {tool === "lock" && (
            <p>
              Bạn muốn {title.toLowerCase()} của <strong>{employee.fullName}</strong> ({employee.code})?
            </p>
          )}
          {tool === "email" && !model && (
            <>
              <p>
                Gửi tới {employee.fullName} · {employee.workEmail}
              </p>
              <FormField label="Tiêu đề" wide>
                <FormInput name="subject" maxLength={180} required />
              </FormField>
              <FormField label="Nội dung" wide>
                <FormTextarea name="body" maxLength={1200} rows={5} />
              </FormField>
              <p>Chưa có địa chỉ gửi khả dụng trên HOFF. Bạn có thể đính kèm tệp và gửi trong ứng dụng email.</p>
            </>
          )}
          {model?.kind === "related" && <PersonnelEditRelated profile={model.profile} managers={model.managers} />}
          {model?.kind === "create" && (
            <>
              <FormField label="Tên công việc" wide>
                <FormInput
                  name="title"
                  required
                  maxLength={200}
                  defaultValue={"Công việc liên quan " + employee.fullName}
                />
              </FormField>
              <FormSelect
                name="templateId"
                floating
                required
                ariaLabel="Quy trình"
                menuLabel="Quy trình"
                placeholder="Chọn quy trình"
                options={model.templates.map((t) => ({ value: t.id, label: t.name }))}
              />
              <p>Tạo quy trình và liên kết công việc đầu tiên với hồ sơ {employee.code}.</p>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
        <div className="account-dialog-actions">
          {usable && !created && (
            <button type="submit" className="primary-button" disabled={busy}>
              {tool === "lock"
                ? title
                : tool === "email"
                  ? "Mở ứng dụng email"
                  : tool === "create"
                    ? "Tạo và liên kết"
                    : "Cập nhật"}
            </button>
          )}
          <button type="button" className="secondary-button" disabled={busy} onClick={cancel}>
            {usable && !created ? "Hủy bỏ" : "Đóng"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
