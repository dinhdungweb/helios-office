"use client";

import { Button, FormField, FormInput, ToolbarActions } from "@/components/ui/primitives";
import { RequestPeopleSelect } from "./request-people-select";
import { uploadRequestAttachment } from "@/lib/request-attachment-client";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { CollapseButton } from "@/components/user/collapse-button";
import { StatusBadge } from "@/components/user/requests-board";
import { RequestTypeDetailTable, typeFact } from "@/components/user/request-type-detail";
import { CheckCircle, Clock, FileText, FlowArrow, PaperPlaneTilt, PencilSimple, Trash, WarningCircle, X } from "@/lib/icons";
import { cancelRequestAction, commentRequestAction, decideRequestAction, forwardApprovalAction, updateRequestFollowersAction, recallRequestAction, submitRequestAction, type ActionResult } from "@/lib/request-actions";
import {
  ACTION_LABEL,
  formatDateTime,
  formatQuantity,
  initials,
  REQUEST_FORM_SLUG,
  requestRange,
  type RequestDetail,
  type RequestStep,
  type TimelineEntry
} from "@/lib/request-format";

const STEP_STATUS_LABEL: Record<RequestStep["status"], string> = {
  active: "Đang chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Không duyệt",
  returned: "Trả lại",
  skipped: "Bỏ qua",
  cancelled: "Đã huỷ"
};

const ASSIGNEE_STATUS_LABEL: Record<string, string> = {
  pending: "chờ duyệt",
  approved: "đã duyệt",
  rejected: "đã từ chối",
  returned: "đã trả lại",
  forwarded: "đã chuyển tiếp",
  superseded: "không cần duyệt nữa",
  cancelled: "đã huỷ"
};

const RESOLVED_FROM_LABEL: Record<string, string> = {
  direct_manager: "quản lý trực tiếp",
  supervisor: "cấp trên của quản lý",
  department_head: "trưởng phòng",
  position: "theo vị trí",
  title: "theo chức vụ",
  delegation: "được uỷ quyền",
  substitute: "người duyệt thay",
  fallback_admin: "quản trị quy trình (không tìm được người duyệt)",
  escalation: "cấp trên (bước cuối trùng người tạo)",
  forward: "được chuyển tiếp"
};

type PendingAction = "reject" | "return" | "cancel" | null;

function Panel({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  const panelId = `request-detail-${title.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <section className="request-detail-panel" aria-labelledby={panelId}>
      <header className="request-detail-panel-header">
        <h2 id={panelId}>{title}</h2>
        {action ?? <CollapseButton label={title} />}
      </header>
      {children}
    </section>
  );
}

function Avatar({ name, tone = "photo" }: { name: string | null | undefined; tone?: "photo" | "blue" }) {
  return <span className={`request-detail-avatar request-detail-avatar--${tone}`}>{initials(name)}</span>;
}

function TimelineItem({ entry }: { entry: TimelineEntry }) {
  if (entry.kind === "comment") {
    return (
      <li className="request-activity-item request-activity-item--comment">
        <span className="request-activity-marker">
          <FileText size={16} weight="duotone" aria-hidden="true" />
        </span>
        <article>
          <div>
            <strong>{entry.author?.fullName ?? "Ai đó"}</strong> <span>đã thảo luận</span>
          </div>
          <p className="request-comment-body">{entry.body}</p>
          <p>
            <Clock size={13} weight="duotone" aria-hidden="true" />
            {formatDateTime(entry.at)}
          </p>
        </article>
        <Avatar name={entry.author?.fullName} tone="blue" />
      </li>
    );
  }
  const label = ACTION_LABEL[entry.action] ?? entry.action;
  const negative = entry.action === "reject" || entry.action === "cancel" || entry.action === "error";
  return (
    <li className="request-activity-item">
      <span className={`request-activity-marker${negative ? " is-negative" : ""}`}>
        {negative ? <WarningCircle size={16} weight="fill" aria-hidden="true" /> : <CheckCircle size={16} weight="fill" aria-hidden="true" />}
      </span>
      <article>
        <div>
          {entry.actor ? <strong>{entry.actor.fullName}</strong> : <strong>Hệ thống</strong>} <span>{label}</span>
        </div>
        <p>
          <Clock size={13} weight="duotone" aria-hidden="true" />
          {formatDateTime(entry.at)}
        </p>
        {entry.step ? <small>Bước: {entry.step.name}{entry.step.round > 1 ? ` (lần gửi ${entry.step.round})` : ""}</small> : null}
        {entry.reason ? <small className="request-activity-reason">Lý do: {entry.reason}</small> : null}
      </article>
      <Avatar name={entry.actor?.fullName ?? "Hệ thống"} tone={entry.actor ? "photo" : "blue"} />
    </li>
  );
}

function StepList({ steps }: { steps: RequestStep[] }) {
  if (steps.length === 0) return <p className="request-steps-empty">Đơn chưa được gửi duyệt.</p>;
  const rounds = [...new Set(steps.map((step) => step.round))].sort((a, b) => b - a);
  return (
    <div className="request-steps">
      {rounds.map((round) => (
        <div key={round} className="request-steps-round">
          {rounds.length > 1 ? <h3>Lần gửi {round}</h3> : null}
          <ol>
            {steps
              .filter((step) => step.round === round)
              .map((step) => (
                <li key={step.id} className={`request-step-item is-${step.status}`}>
                  <div className="request-step-head">
                    <strong>{step.name}</strong>
                    <span className="request-step-status">{STEP_STATUS_LABEL[step.status]}</span>
                    {step.mode === "all" && step.assignees.length > 1 ? <span className="request-step-mode">Tất cả cùng duyệt</span> : null}
                    {step.dueAt && step.status === "active" ? <span className="request-step-due">Hạn: {formatDateTime(step.dueAt)}</span> : null}
                  </div>
                  <ul>
                    {step.assignees.map((assignee) => (
                      <li key={assignee.id}>
                        <Avatar name={assignee.fullName} />
                        <span>
                          {assignee.fullName} · {ASSIGNEE_STATUS_LABEL[assignee.status] ?? assignee.status}
                          {assignee.onBehalfOfId ? (
                            <small> (duyệt thay cho {step.assignees.find((item) => item.id === assignee.onBehalfOfId)?.fullName ?? "người được uỷ quyền"})</small>
                          ) : RESOLVED_FROM_LABEL[assignee.resolvedFrom] ? (
                            <small> ({RESOLVED_FROM_LABEL[assignee.resolvedFrom]})</small>
                          ) : null}
                          {assignee.actedAt ? <small> · {formatDateTime(assignee.actedAt)}</small> : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
          </ol>
        </div>
      ))}
    </div>
  );
}

// LV-04 + AP-15 / AP-16 / AP-19: one request with its steps, history, discussion and the actions
// the viewer may take.
export function RequestDetailBoard({ request, timeline }: { request: RequestDetail; timeline: TimelineEntry[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<"detail" | "workflow">("detail");
  const [pending, setPending] = useState<PendingAction>(null);
  const [reason, setReason] = useState("");
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [working, startWorking] = useTransition();
  const { permissions } = request;
  const [isForwarding, setIsForwarding] = useState(false);
  const [forwardTo, setForwardTo] = useState("");
  const [editingFollowers, setEditingFollowers] = useState(false);
  const [followerIds, setFollowerIds] = useState<string[]>([]);
  const [attachment, setAttachment] = useState<File | null>(null);
  const assigned = request.steps.find((step) => step.id === permissions.myStepId)?.assignees.map((person) => person.id) ?? [];
  const attachments = request.attachments ?? [];
  const comments = timeline.filter((entry) => entry.kind === "comment");
  const payload = request.payload;
  const fact = typeFact(request);

  const run = (work: () => Promise<ActionResult>) => {
    setError(null);
    startWorking(async () => {
      const result = await work();
      if (!result.ok) return setError(result.error);
      setPending(null);
      setReason("");
      setComment("");
      router.refresh();
    });
  };

  const confirmPending = () => {
    const text = reason.trim();
    if (!text) return setError(pending === "cancel" ? "Hãy nhập lý do huỷ đơn." : "Hãy nhập lý do.");
    if (pending === "cancel") return run(() => cancelRequestAction(request.id, text));
    run(() => decideRequestAction({ stepId: permissions.myStepId!, action: pending!, reason: text, version: request.version, requestId: request.id }));
  };

  const canAct = permissions.myStepId || permissions.canEdit || permissions.canRecall || permissions.canCancel;

  return (
    <main className="request-detail-page" aria-label={`Chi tiết ${request.title} ${request.code}`}>
      <header className="request-detail-tabs">
        <nav role="tablist" aria-label="Nội dung đơn">
          <button className={tab === "detail" ? "is-active" : undefined} type="button" role="tab" aria-selected={tab === "detail"} onClick={() => setTab("detail")}>
            Chi tiết
          </button>
          <button className={tab === "workflow" ? "is-active" : undefined} type="button" role="tab" aria-selected={tab === "workflow"} onClick={() => setTab("workflow")}>
            Quy trình duyệt
          </button>
        </nav>

        {canAct ? (
          <div className="request-detail-actions" aria-label="Thao tác với đơn">
            {permissions.myStepId ? (
              <>
                <button
                  className="request-action-approve"
                  type="button"
                  disabled={working}
                  onClick={() => run(() => decideRequestAction({ stepId: permissions.myStepId!, action: "approve", version: request.version, requestId: request.id }))}
                >
                  <CheckCircle size={15} weight="duotone" aria-hidden="true" />
                  Duyệt
                </button>
                {permissions.canForward ? (
                  <Button disabled={working} aria-expanded={isForwarding} aria-controls="request-forward-panel"
                    onClick={() => { setIsForwarding(!isForwarding); setForwardTo(""); }}>Chuyển tiếp</Button>
                ) : null}
                <button type="button" disabled={working} onClick={() => setPending("reject")}>
                  <WarningCircle size={15} weight="duotone" aria-hidden="true" />
                  Từ chối
                </button>
                {permissions.canReturn ? (
                  <button type="button" disabled={working} onClick={() => setPending("return")}>
                    <FlowArrow size={15} weight="duotone" aria-hidden="true" />
                    Trả lại
                  </button>
                ) : null}
              </>
            ) : null}
            {permissions.canEdit ? (
              <Link href={`/user/requests/new?type=${REQUEST_FORM_SLUG[request.type] ?? request.type}&id=${request.id}` as Route}>
                <PencilSimple size={15} weight="duotone" aria-hidden="true" />
                Sửa
              </Link>
            ) : null}
            {permissions.canSubmit ? (
              <button type="button" disabled={working} onClick={() => run(() => submitRequestAction(request.id))}>
                <PaperPlaneTilt size={15} weight="duotone" aria-hidden="true" />
                Gửi duyệt
              </button>
            ) : null}
            {permissions.canRecall ? (
              <button type="button" disabled={working} onClick={() => run(() => recallRequestAction(request.id))}>
                <FlowArrow size={15} weight="duotone" aria-hidden="true" />
                Rút đơn
              </button>
            ) : null}
            {permissions.canCancel ? (
              <button type="button" disabled={working} onClick={() => setPending("cancel")}>
                <Trash size={15} weight="duotone" aria-hidden="true" />
                Huỷ đơn
              </button>
            ) : null}
          </div>
        ) : null}
      </header>

      {pending ? (
        <div className="request-reason-box" role="group" aria-label="Nhập lý do">
          <label>
            <span>{pending === "reject" ? "Lý do từ chối" : pending === "return" ? "Cần bổ sung gì? (lý do trả lại)" : "Lý do huỷ đơn"}</span>
            <textarea autoFocus value={reason} onChange={(event) => setReason(event.target.value)} maxLength={2000} />
          </label>
          <div>
            <button className="primary-button" type="button" disabled={working} onClick={confirmPending}>
              Xác nhận
            </button>
            <button
              className="secondary-button"
              type="button"
              onClick={() => {
                setPending(null);
                setReason("");
                setError(null);
              }}
            >
              <X size={14} aria-hidden="true" />
              Đóng
            </button>
          </div>
        </div>
      ) : null}

      {error ? (
        <p className="request-action-error" role="alert">
          {error}
        </p>
      ) : null}

      {isForwarding && permissions.canForward && permissions.myStepId ? (
        <section id="request-forward-panel" className="request-reason-box" aria-label="Chuyển tiếp duyệt">
          <RequestPeopleSelect label="Người nhận" value={forwardTo} onChange={setForwardTo}
            exclude={[request.requester.id, ...assigned]} disabled={working} />
          <ToolbarActions>
            <Button disabled={working} onClick={() => setIsForwarding(false)}>Quay lại</Button>
            <Button variant="primary" isLoading={working} disabled={!forwardTo} onClick={() => run(async () => {
              const result = await forwardApprovalAction(permissions.myStepId!, forwardTo, request.version);
              if (result.ok) setIsForwarding(false);
              return result;
            })}>Xác nhận chuyển tiếp</Button>
          </ToolbarActions>
        </section>
      ) : null}

      {tab === "workflow" ? (
        <div className="request-detail-layout">
          <div className="request-detail-main">
            <Panel title="Các bước duyệt">
              {request.workflow ? (
                <p className="request-workflow-name">
                  Quy trình: {request.workflow.name} (phiên bản {request.workflow.version})
                </p>
              ) : request.usedDefaultWorkflow ? (
                <p className="request-workflow-name">Chưa có quy trình riêng cho loại đơn này: quản lý trực tiếp duyệt.</p>
              ) : null}
              <StepList steps={request.steps} />
            </Panel>
          </div>
        </div>
      ) : (
        <div className="request-detail-layout">
          <div className="request-detail-main">
            <Panel title="Thông tin chung">
              <dl className="request-general-grid">
                <div className="request-field-column">
                  <div className="request-field">
                    <dt>Họ và tên</dt>
                    <dd>
                      <span className="request-detail-name-chip">{request.requester.fullName}</span>
                    </dd>
                  </div>
                  <div className="request-field">
                    <dt>Phòng ban</dt>
                    <dd>{request.requester.department?.name ?? ""}</dd>
                  </div>
                  <div className="request-field">
                    <dt>Loại đơn</dt>
                    <dd>{request.title}</dd>
                  </div>
                  <div className="request-field">
                    <dt>{fact.label}</dt>
                    <dd>{fact.value}</dd>
                  </div>
                </div>
                <div className="request-field-column">
                  <div className="request-field">
                    <dt>Mã đơn</dt>
                    <dd>{request.code}</dd>
                  </div>
                  <div className="request-field">
                    <dt>Trạng thái</dt>
                    <dd>
                      <StatusBadge status={request.status} />
                    </dd>
                  </div>
                  <div className="request-field">
                    <dt>Thời gian</dt>
                    <dd>{requestRange(request)}</dd>
                  </div>
                  <div className="request-field">
                    <dt>{request.unit === "hour" ? "Số giờ" : "Số ngày"}</dt>
                    <dd>{formatQuantity(request) || "—"}</dd>
                  </div>
                </div>
                <div className="request-field request-field--full">
                  <dt>Lý do</dt>
                  <dd>{String(payload.reason || payload.purpose || payload.description || "") || "—"}</dd>
                </div>
                {request.cancelReason ? (
                  <div className="request-field request-field--full">
                    <dt>Lý do huỷ</dt>
                    <dd>{request.cancelReason}</dd>
                  </div>
                ) : null}
              </dl>
            </Panel>

            {(request.followers.length > 0 || permissions.canManageFollowers) && <Panel title="Người theo dõi">
              {request.followers.length ? <ul>{request.followers.map((person) => <li key={person.id}>{person.fullName}</li>)}</ul> : <p>Chưa có người theo dõi.</p>}
              {permissions.canManageFollowers && (editingFollowers ? (
                <>
                  <RequestPeopleSelect
                    label="Người theo dõi do bạn chọn"
                    multiple value={followerIds} onChange={setFollowerIds}
                    existing={request.followers}
                    exclude={request.followers.filter((person) => person.source !== "requester_choice").map((person) => person.id)}
                    disabled={working}
                  />
                  <button className="secondary-button" type="button" disabled={working} onClick={() => run(async () => {
                    const result = await updateRequestFollowersAction(request.id, followerIds, request.version);
                    if (result.ok) setEditingFollowers(false);
                    return result;
                  })}>Lưu người theo dõi</button>
                  <button className="secondary-button" type="button" disabled={working} onClick={() => setEditingFollowers(false)}>Hủy</button>
                </>
              ) : (
                <button className="secondary-button" type="button" onClick={() => {
                  setFollowerIds(request.followers.filter((person) => person.source === "requester_choice").map((person) => person.id));
                  setEditingFollowers(true);
                }}>Sửa người theo dõi</button>
              ))}
            </Panel>}

            {(attachments.length > 0 || permissions.canAttach) && <Panel title="File đính kèm">
              {attachments.length ? <ul className="request-file-list">{attachments.map((file) => (
                <li key={file.id}><a href={`/api/files/${encodeURIComponent(file.id)}?download=1`}>{file.fileName}</a></li>
              ))}</ul> : <p>Chưa có file đính kèm.</p>}
              {permissions.canAttach ? (
                <form className="request-attachment-form" onSubmit={(event) => {
                  event.preventDefault();
                  if (!attachment) return;
                  const form = event.currentTarget;
                  run(async () => {
                    const error = await uploadRequestAttachment(request.id, attachment);
                    if (error) return { ok: false, error };
                    setAttachment(null);
                    form.reset();
                    return { ok: true, data: null };
                  });
                }}>
                  <FormField label="File tải lên" helpText="Tối đa 10 MB mỗi file.">
                    <FormInput className="request-file-input" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp" onChange={(event) => setAttachment(event.currentTarget.files?.[0] ?? null)} disabled={working} />
                  </FormField>
                  <button className="secondary-button" type="submit" disabled={working || !attachment}>Tải lên</button>
                </form>
              ) : null}
            </Panel>}

            <Panel title="Chi tiết">
              <RequestTypeDetailTable request={request} />
            </Panel>
          </div>

          <aside className="request-detail-side" aria-label="Lịch sử và thảo luận">
            <Panel title="Lịch sử hoạt động">
              <ol className="request-activity-list">
                {timeline.filter((entry) => entry.kind !== "comment").reverse().map((entry) => (
                  <TimelineItem entry={entry} key={`${entry.kind}-${entry.id}`} />
                ))}
              </ol>
            </Panel>

            <Panel title="Thảo luận">
              {comments.length > 0 ? (
                <ol className="request-activity-list">
                  {comments.map((entry) => <TimelineItem entry={entry} key={entry.id} />)}
                </ol>
              ) : <p className="request-discussion-empty">Không có thảo luận nào</p>}
              {permissions.canComment ? (
                <form
                  className="request-comment-box"
                  aria-label="Viết thảo luận"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (comment.trim()) run(() => commentRequestAction(request.id, comment.trim()));
                  }}
                >
                  <input value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Viết thảo luận..." maxLength={5000} aria-label="Nội dung thảo luận" />
                  <button type="submit" aria-label="Gửi thảo luận" disabled={working || !comment.trim()}>
                    <PaperPlaneTilt size={18} weight="duotone" aria-hidden="true" />
                  </button>
                </form>
              ) : null}
            </Panel>
          </aside>
        </div>
      )}
    </main>
  );
}
