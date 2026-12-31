"use client";

import { useAttendanceRequest } from "./attendance-request-context";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { CloudUpload, UploadSimple, X } from "@/lib/icons";
import { createRequestOnBehalfAction, requestOptionsAction, saveRequestAction, submitRequestAction, submitRequestsOnBehalfAction } from "@/lib/request-actions";
import { uploadRequestAttachment } from "@/lib/request-attachment-client";
import type { RequestCreationResult, RequestDetail, RequestOptions } from "@/lib/request-format";
import { CollapseButton } from "./collapse-button";
import { RequestCloudPicker } from "./request-cloud-picker";
import { RequestExtrasFields, useRequestExtras } from "./request-extras";
import { useRequestNavigation } from "./request-navigation";
import { RequestTargetsField, useRequestTargets } from "./request-creation-targets";

// Shared by the absence, overtime, check-in/out, shift change and resignation forms (LV-17 → LV-21).

export function today() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
}

// Saves as a draft or sends for approval, then opens the request. The API's reason is shown when it refuses.
export function useRequestSave(type: string, request: RequestDetail | null | undefined, loadError?: string) {
  const router = useRouter();
  const calendar = useAttendanceRequest();
  const { detailUrl } = useRequestNavigation();
  const targets = useRequestTargets();
  const [error, setError] = useState<string | null>(loadError ?? null);
  const [saving, startSaving] = useTransition();
  const [saved, setSaved] = useState(request);
  const extras = useRequestExtras(type, request?.payload.formExtras);
  const [files, setFiles] = useState<File[]>([]);
  const [batch, setBatch] = useState<{ signature: string; requests: RequestCreationResult[]; uploaded: Record<string, File[]> } | null>(null);
  const [result, setResult] = useState<{ requests: RequestCreationResult[]; submitted: boolean } | null>(null);

  function finishBatch(requests: RequestCreationResult[], submitted: boolean) {
    if (requests.length === 1) router.push(detailUrl(requests[0].id));
    else setResult({ requests, submitted });
  }

  const save = (formPayload: object, submit: boolean, followerIds = request?.followers.filter((person) => !person.source || person.source === "requester_choice").map((person) => person.id) ?? []) => {
    if (result || saving) return;
    const payload = {
      ...formPayload,
      formExtras: { fields: extras.fields, relatedRequestIds: extras.relatedRequestIds }
    };
    setError(null);
    startSaving(async () => {
      if (targets) {
        if (!targets.allowed) return setError("Bạn chưa có quyền tạo hộ đơn từ.");
        const employeeIds = targets.selected.map(({ id }) => id).sort();
        if (!employeeIds.length) return setError("Hãy chọn nhân sự cần tạo đơn.");
        const signature = JSON.stringify({ employeeIds, payload, followerIds });
        if (batch && batch.signature !== signature) return setError("Bản nháp tạo hộ đã được lưu. Khôi phục thông tin đã nhập để tiếp tục tải tệp hoặc mở đơn nháp từ danh sách.");
        let staged = batch;
        if (!staged) {
          const result = await createRequestOnBehalfAction({ type, employeeIds, payload, followerIds, submit: submit && files.length === 0 });
          if (!result.ok) return setError(result.error);
          if (files.length === 0) {
            finishBatch(result.data, submit);
            return;
          }
          staged = { signature, requests: result.data, uploaded: {} };
        }
        const uploaded = { ...staged.uploaded };
        for (const item of staged.requests) {
          const completed = [...(uploaded[item.id] ?? [])];
          for (const file of files) {
            if (completed.includes(file)) continue;
            const uploadError = await uploadRequestAttachment(item.id, file);
            if (uploadError) {
              setBatch({ ...staged, uploaded });
              return setError(`${item.code} · ${file.name}: ${uploadError} Bản nháp đã được lưu.`);
            }
            completed.push(file);
            uploaded[item.id] = completed;
          }
        }
        setBatch({ ...staged, uploaded });
        if (submit) {
          const result = await submitRequestsOnBehalfAction(staged.requests.map(({ id }) => id));
          if (!result.ok) return setError(result.error);
        }
        finishBatch(staged.requests, submit);
        return;
      }
      // PATCH replaces an untouched pending round on the server. A second submit
      // would fail after the edit had already been committed.
      const revising = saved?.status === "pending";
      const result = await saveRequestAction({
        type,
        requestId: saved?.id,
        version: saved?.version,
        payload,
        followerIds,
        submit: !revising && submit && files.length === 0
      });
      if (!result.ok) return setError(result.error);
      // Only a failed attachment/submit needs a resumable draft. Publishing
      // the new id on success restarts leave preview during navigation.
      for (const [index, file] of files.entries()) {
        const uploadError = await uploadRequestAttachment(result.data.id, file);
        if (uploadError) {
          setSaved(result.data);
          setFiles(files.slice(index));
          return setError(`${file.name}: ${uploadError} ${revising ? "Đơn đã được cập nhật." : "Bản nháp đã được lưu."}`);
        }
      }
      setFiles([]);
      if (submit && files.length && !revising) {
        const submitted = await submitRequestAction(result.data.id);
        if (!submitted.ok) {
          setSaved(result.data);
          return setError(submitted.error);
        }
      }
      calendar?.close();
      router.push(detailUrl(result.data.id));
    });
  };

  return { save, saving, error, setError, saved, attachments: { files, setFiles, saving, setError, result, extras } };
}

const requestFileTypes = ".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp";
const requestFileMaxBytes = 10 * 1024 * 1024;
type RequestAttachmentsProps = {
  files: File[];
  setFiles: React.Dispatch<React.SetStateAction<File[]>>;
  saving: boolean;
  setError: (error: string | null) => void;
  required?: boolean;
  result?: { requests: RequestCreationResult[]; submitted: boolean } | null;
  shownInForm?: boolean;
  extras?: ReturnType<typeof useRequestExtras>;
};

export function RequestAttachments({ files, setFiles, saving, setError, required }: RequestAttachmentsProps) {
  const [libraryOpen, setLibraryOpen] = useState(false);
  const libraryId = useId();
  const libraryButton = useRef<HTMLButtonElement>(null);

  function addFiles(incoming: FileList | File[] | null) {
    if (saving || !incoming?.length) return;
    const selected = Array.from(incoming);
    const invalid = selected.find((file) =>
      file.size > requestFileMaxBytes || !requestFileTypes.split(",").includes(file.name.slice(file.name.lastIndexOf(".")).toLowerCase())
    );
    if (invalid) {
      setError(`Tệp ${invalid.name} phải có định dạng PDF, Office hoặc ảnh và dung lượng tối đa 10 MB.`);
      return;
    }
    setFiles((current) => [...current, ...selected]);
    setError(null);
  }

  return (
    <fieldset className={required ? "leave-attachment" : "leave-attachment leave-attachment--optional"}>
      <legend>Đính kèm</legend>
      <div className="leave-upload-dropzone" onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
        event.preventDefault();
        addFiles(event.dataTransfer.files);
      }}>
        <span className="leave-upload-icon"><UploadSimple size={23} weight="duotone" aria-hidden="true" /></span>
        <div>
          <p>Kéo thả file vào đây để tải lên hoặc</p>
          <div className="leave-upload-actions">
            <label className="secondary-button leave-file-picker">
              Chọn từ máy
              <input type="file" multiple accept={requestFileTypes} disabled={saving} onChange={(event) => {
                addFiles(event.currentTarget.files);
                event.currentTarget.value = "";
              }} />
            </label>
            <button ref={libraryButton} type="button" className="secondary-button" disabled={saving} aria-expanded={libraryOpen}
              aria-controls={libraryOpen ? libraryId : undefined} onClick={() => setLibraryOpen((open) => !open)}>
              <CloudUpload size={16} aria-hidden="true" />
              CHỌN TỪ CLOUD
            </button>
          </div>
          <small>Tối đa 10 MB mỗi tệp</small>
        </div>
      </div>
      {libraryOpen && (
        <RequestCloudPicker id={libraryId} disabled={saving} onSelect={(file) => addFiles([file])} onClose={() => {
          setLibraryOpen(false);
          libraryButton.current?.focus();
        }} />
      )}
      {files.length > 0 && (
        <ul className="leave-files">
          {files.map((file, index) => (
            <li key={`${index}-${file.name}`}>
              {file.name}
              <button type="button" className="icon-button" disabled={saving} aria-label={`Bỏ tệp ${file.name}`} onClick={() => setFiles((current) => current.filter((_, position) => position !== index))}>
                <X size={15} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}

// The signed-in person's shift, holiday and recorded punches on a date (GET /attendance-requests/options).
export function useDayOptions(date: string, includeShiftList = false, revision = 0) {
  const targets = useRequestTargets();
  const employeeId = targets?.selected.length === 1 ? targets.selected[0].id : undefined;
  const canLoad = !targets || Boolean(employeeId) || includeShiftList;
  const key = canLoad ? `${employeeId ?? "self"}:${date}` : null;
  const [state, setState] = useState<{ key: string; options: RequestOptions | null; error: string | null } | null>(null);

  useEffect(() => {
    if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await requestOptionsAction(date, employeeId);
      if (cancelled) return;
      setState({ key, options: result.ok ? result.data : null, error: result.ok ? null : result.error });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [date, employeeId, key, revision]);

  if (!state || state.key !== key) return { options: null, error: null };
  if (targets && !employeeId && state.options) {
    return { ...state, options: { ...state.options, shift: null, recorded: null, holiday: null } };
  }
  return state;
}

export function RequestFormHeading({ id, title = "Thông tin chung", request }: { id: string; title?: string; request?: RequestDetail | null }) {
  return (
    <>
      <header className="leave-create-section-header">
        <CollapseButton className="leave-create-collapse" label={title} />
        <h2 id={id}>{request ? `Đơn ${request.code}` : title}</h2>
      </header>
      <RequestTargetsField />
    </>
  );
}

// The buttons stay on screen while the form scrolls, so a refusal below the fold would look like nothing happened.
const reveal = (message: HTMLElement | null) => message?.scrollIntoView({ block: "center" });

export function RequestFormFooter({ saving, disabled, onDraft, request, error, attachments }: { saving: boolean; disabled?: boolean; onDraft: () => void; request?: RequestDetail | null; error: string | null; attachments?: RequestAttachmentsProps }) {
  const calendar = useAttendanceRequest();
  const { backUrl, detailUrl } = useRequestNavigation();
  return (
    <>
      {attachments && !attachments.result && !attachments.shownInForm && <RequestAttachments {...attachments} />}
      {attachments?.extras && !attachments.result && <RequestExtrasFields id={request?.id} disabled={saving} extras={attachments.extras} />}
      {attachments?.result && <BatchRequestResult {...attachments.result} />}
      {error ? (
        <p key={error} ref={reveal} className="leave-save-error" role="alert">
          {error}
        </p>
      ) : null}
      <footer className="leave-create-actionbar request-form-actionbar" aria-label="Thao tác đơn từ">
        {calendar && (
          <button className="secondary-button" type="button" disabled={saving} onClick={calendar.close}>HỦY BỎ</button>
        )}
        <button className="primary-button" type="submit" disabled={saving || disabled || Boolean(attachments?.result)}>
          {saving ? "ĐANG LƯU…" : "CẬP NHẬT"}
        </button>
        {!calendar && <>
          <Link className="secondary-button" href={request ? detailUrl(request.id) : backUrl as Route}>
            {attachments?.result ? "VỀ DANH SÁCH" : "HỦY BỎ"}
          </Link>
          {request?.status !== "pending" && <button className="secondary-button" type="button" disabled={saving || Boolean(attachments?.result)} onClick={onDraft}>
            LƯU NHÁP
          </button>}
        </>}
      </footer>
    </>
  );
}

export function BatchRequestResult({ requests, submitted }: { requests: RequestCreationResult[]; submitted: boolean }) {
  const { detailUrl } = useRequestNavigation();
  return (
    <div className="leave-preview" role="status">
      <p>{submitted ? "Đã gửi duyệt" : "Đã lưu nháp"} {requests.length} đơn tạo hộ.</p>
      <ul className="request-target-list">
        {requests.map(({ id, code }) => (
          <li key={id}><Link className="secondary-button" href={detailUrl(id)}>{code}</Link></li>
        ))}
      </ul>
    </div>
  );
}
