"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Button, IconButton, ModalDialog } from "@/components/ui/primitives";
import { useFloatingMenu } from "@/components/ui/form-controls";
import { BookOpenText, CaretDown, Certificate, PencilSimple, Users } from "@/lib/icons";
import {
  canWriteGroup,
  makePersonnelRecordDrafts,
  newRecordRow,
  validatePersonnelRecords,
  type RecordGroup,
} from "@/lib/personnel-record-drafts";
import type { EmployeeRecords } from "@/lib/employee-records";
import { personnelEditHref, readPersonnelListQuery } from "@/lib/personnel-list-query";
import { loadResumeRecords, saveResumeAction } from "@/lib/resume-actions";
import { PersonnelTaxCode, RecordGroupRows, savePersonnelRecords } from "./personnel-edit-records";
import { EmployeeDocumentDialog } from "./employee-documents-panel";
import { IssuerOptions } from "./personnel-issuer-select";
import { WorkRows, workPayload, workRow } from "./resume-work";
import css from "./resume.module.css";

const titles = {
  education: "Cập nhật thông tin học vấn",
  family: "Cập nhật thông tin gia đình",
  work_permit: "Giấy phép lao động",
  visa: "Thị Thực/Tạm trú",
  certificate: "Chứng chỉ",
  experience: "Kinh nghiệm làm việc",
  bank: "Tài khoản ngân hàng",
  national_id: "Căn cước",
  passport: "Hộ chiếu",
  tax: "Mã số thuế và bảo hiểm",
  work: "Cập nhật lịch sử công việc",
  document: "Thêm tài liệu",
};
type Mode = keyof typeof titles;
type Props = {
  employeeId: string;
  permissions?: EmployeeRecords["permissions"];
  department?: string;
  position?: string;
  canViewAudit?: boolean;
  returnTab?: string;
  admin?: boolean;
  canEdit?: boolean;
};
const widths = {
  education: 1504,
  family: 1232,
  work_permit: 620,
  visa: 620,
  certificate: 588,
  experience: 1412,
  bank: 1232,
  national_id: 620,
  passport: 620,
  tax: 620,
  work: 1412,
};

function Editor({
  employeeId,
  mode,
  records,
  close,
  itemId,
  department = "",
  position = "",
}: Props & {
  mode: Exclude<Mode, "document">;
  records: EmployeeRecords;
  close: () => void;
  itemId?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [lines, setLines] = useState(() => [workRow("first", department, position)]);
  const [drafts, setDrafts] = useState(() => {
    const initial = makePersonnelRecordDrafts(records);
    // The quick editor never submits changes outside the currently open group.
    for (const key of Object.keys(initial) as RecordGroup[]) {
      if (key !== mode) initial[key] = [];
    }
    if (mode === "certificate")
      initial.certificate = itemId
        ? initial.certificate.filter((item) => item.id === itemId)
        : [newRecordRow("add")];
    return initial;
  });
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  function cancel() {
    if (!pending) close();
  }
  async function submit() {
    if (pending || locked) return;
    setPending(true);
    setError("");
    try {
      if (mode === "work") {
        if (lines.some((r) => !r.date || !r.status || !r.department.trim() || !r.position.trim()))
          return setError("Vui lòng nhập đủ các trường có dấu *.");
        if (lines.some((r) => workPayload(r).title.length > 200))
          return setError("Tổng độ dài trạng thái, phòng ban và vị trí vượt 200 ký tự.");
        for (const [index, line] of lines.entries()) {
          const failure = await saveResumeAction(employeeId, workPayload(line));
          if (failure) {
            setLines(lines.slice(index));
            if (index) router.refresh();
            return setError((index ? "Đã lưu " + index + " dòng đầu. " : "") + failure);
          }
        }
      } else {
        if (mode === "certificate") {
          const row = drafts.certificate[0];
          if (!row) return setError("Chứng chỉ không còn tồn tại.");
          if (
            !row.removed &&
            ["number", "institution", "certificateTypeId", "fromDate"].some((k) => !row.values[k]?.trim())
          )
            return setError("Nhập số hiệu, chọn loại chứng chỉ, đơn vị phát hành và ngày hiệu lực.");
        }
        if (
          mode === "education" &&
          drafts.education.some(
            (row) =>
              !row.removed &&
              [row.values.fromDate, row.values.toDate].some((v) => v && !/^\d{4}-\d{2}-\d{2}$/.test(v)),
          )
        ) {
          return setError("Thời gian học cần nhập theo tháng/năm (mm/yyyy).");
        }
        const problem = validatePersonnelRecords(records, drafts);
        if (problem) return setError(problem);
        const result = await savePersonnelRecords(employeeId, records, drafts);
        if (!result.ok) {
          setLocked(result.reloadRequired);
          return setError(result.error);
        }
      }
      router.refresh();
      close();
    } catch {
      setLocked(true);
      setError("Chưa xác nhận được kết quả. Tải lại hồ sơ để kiểm tra trước khi lưu tiếp.");
    } finally {
      setPending(false);
    }
  }
  return (
    <ModalDialog
      ref={ref}
      title={titles[mode]}
      className={css.dialog}
      style={{ width: widths[mode] }}
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
      onCloseRequest={cancel}
    >
      <div className={css.body} inert={pending}>
        {mode === "work" ? (
          <WorkRows
            employeeId={employeeId}
            rows={lines}
            change={setLines}
            department={department}
            position={position}
          />
        ) : (
          <>
            {mode === "family" && <strong>Thông tin gia đình và người phụ thuộc</strong>}
            {mode === "education" && <strong>Quá trình học tập</strong>}
            {mode === "tax" && <PersonnelTaxCode drafts={drafts} setDrafts={setDrafts} records={records} />}
            {mode === "certificate" ? (
              <IssuerOptions
                known={records.qualifications.flatMap((q) =>
                  q.kind === "certificate" && q.institution ? [q.institution] : [],
                )}
              >
                <RecordGroupRows quick group={mode} drafts={drafts} setDrafts={setDrafts} records={records} />
              </IssuerOptions>
            ) : (
              <RecordGroupRows quick group={mode} drafts={drafts} setDrafts={setDrafts} records={records} />
            )}
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="account-dialog-error">
          {error}
        </p>
      )}
      <div className={"account-dialog-actions " + css.footer}>
        {locked ? (
          <Button variant="primary" onClick={() => window.location.reload()}>
            TẢI LẠI
          </Button>
        ) : (
          <Button variant="primary" isLoading={pending} onClick={submit}>
            CẬP NHẬT
          </Button>
        )}
        <Button disabled={pending} onClick={cancel}>
          HỦY BỎ
        </Button>
      </div>
    </ModalDialog>
  );
}

function useResumeEditor(props: Props, itemId?: string) {
  const [selection, setSelection] = useState<{ mode: Mode; records: EmployeeRecords }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const close = () => setSelection(undefined);
  async function open(mode: Mode) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await loadResumeRecords(props.employeeId);
      if (!result.ok) return setError(result.error);
      const records = result.data;
      if (
        !records.permissions.canView ||
        !(mode === "document" || mode === "work"
          ? records.permissions.canManage
          : canWriteGroup(records, mode))
      )
        return setError("Bạn không có quyền cập nhật mục này.");
      if (itemId && !records.qualifications.some((q) => q.id === itemId && q.kind === "certificate"))
        return setError("Chứng chỉ không còn tồn tại.");
      setSelection({ mode, records });
    } catch {
      setError("Không tải được hồ sơ. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }
  const dialog = selection ? (
    createPortal(
      selection.mode === "document" ? (
        <EmployeeDocumentDialog employeeId={props.employeeId} action={{ kind: "upload" }} onClose={close} />
      ) : (
        <Editor {...props} records={selection.records} mode={selection.mode} itemId={itemId} close={close} />
      ),
      document.body,
    )
  ) : error ? (
    <span role="alert" className="account-dialog-error">
      {error}
    </span>
  ) : null;
  return { open, dialog, busy };
}

export function ResumeTableAction({
  employeeId,
  group,
  itemId,
}: {
  employeeId: string;
  group: Extract<RecordGroup, Mode>;
  itemId?: string;
}) {
  const { open, dialog, busy } = useResumeEditor({ employeeId }, itemId);
  return (
    <>
      <IconButton disabled={busy} label={titles[group]} title={titles[group]} onClick={() => open(group)}>
        {group === "family" ? <Users size={16} /> : <PencilSimple size={16} />}
      </IconButton>
      {dialog}
    </>
  );
}

export function ResumeActions(props: Props) {
  const { open, dialog, busy } = useResumeEditor(props);
  const ref = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useFloatingMenu(menu, ref, menuRef, 260, 430);
  const permissions = props.permissions;
  const manage = permissions?.canManage ?? true,
    sensitive = permissions?.canManageSensitive ?? true;
  useEffect(() => {
    if (!menu) return;
    const outside = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setMenu(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenu(false);
        ref.current?.querySelector("button")?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [menu]);
  const option = (mode: Mode, label = titles[mode]) => (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        setMenu(false);
        void open(mode);
      }}
    >
      {label}
    </button>
  );
  const base =
    "/user?customMenu=employee-profile&employeeId=" + encodeURIComponent(props.employeeId) + "&tab=";
  return (
    <>
      {manage && (
        <button type="button" className={css.inactive} disabled title="Chưa kết nối nhà cung cấp ký số">
          <Certificate size={15} />
          Ký số
        </button>
      )}
      {manage && (
        <button type="button" disabled={busy} onClick={() => open("education")}>
          <BookOpenText size={15} />
          Học vấn
        </button>
      )}
      {sensitive && (
        <button
          type="button"
          aria-label={titles.family}
          title={titles.family}
          disabled={busy}
          onClick={() => open("family")}
        >
          <Users size={16} />
          <span className={css.familyLabel}>{titles.family}</span>
        </button>
      )}
      <div ref={ref} className={css.anchor}>
        <button
          type="button"
          className="employee-profile-more-action"
          aria-label="Mở thêm thao tác hồ sơ"
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          <CaretDown size={15} />
        </button>
        {menu && (
          <div className={css.menu} ref={menuRef}>
            {manage && option("work", "Cập nhật công việc")}
            {props.admin && <a href={base + "work&assign=1"}>Kiêm nhiệm</a>}
            {props.admin && <a href={base + "benefit&welfare=1#profile-welfare-title"}>Chế độ phúc lợi</a>}
            <a href={base + "benefit"}>Bảo hiểm &amp; Phúc lợi</a>
            {sensitive && option("work_permit")}
            {sensitive && option("visa")}
            {manage && option("certificate")}
            {manage && option("experience")}
            {sensitive && option("bank")}
            {sensitive && (!manage || !props.canEdit) && (
              <>
                {option("national_id")}
                {option("passport")}
              </>
            )}
            {sensitive && (props.returnTab === "benefit" || !manage || !props.canEdit) && option("tax")}
            {manage && option("document")}
            {manage && props.canEdit && (
              <a href={personnelEditHref(props.employeeId, readPersonnelListQuery())}>Sửa</a>
            )}
            {props.canViewAudit && <a href={base + "audit&returnTab=" + (props.returnTab ?? "overview")}>Lịch sử hoạt động</a>}
          </div>
        )}
      </div>
      {dialog}
    </>
  );
}
