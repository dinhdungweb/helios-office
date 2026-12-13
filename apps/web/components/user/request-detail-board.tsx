"use client";

import { RequestWorkflowDiagram } from "./request-workflow-diagram";
import { RequestPeopleSelect } from "./request-people-select";
import { RequestDescriptionText } from "./request-description";
import { RequestExtrasDetail } from "./request-extras";
import { RequestOvertimeApproval } from "./request-overtime-approval";
import { RequestOvertimeSummary } from "./request-overtime-summary";
import { uploadRequestAttachment } from "@/lib/request-attachment-client";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { CollapseButton } from "@/components/user/collapse-button";
import { StatusBadge } from "./request-status-badge";
import styles from "./requests-board.module.css";
import { requestCreateUrl, requestDetailUrl, requestsPath } from "@/lib/request-workspace";
import { RequestTypeDetailTable, typeFact } from "@/components/user/request-type-detail";
import { ArrowSquareOut, CheckCircle, Clock, FileText, FlowArrow, PaperPlaneTilt, PencilSimple, Trash, WarningCircle, X } from "@/lib/icons";
import { cancelRequestAction, commentRequestAction, decideRequestAction, finalRequestDecisionAction, forwardApprovalAction, updateRequestFollowersAction, recallRequestAction, submitRequestAction, submitRequestsOnBehalfAction, type ActionResult } from "@/lib/request-actions";
import {
  ACTION_LABEL,
  BUSINESS_TRIP_TYPES,
  formatDate,
  formatDateTime,
  formatDays,
  formatMoney,
  formatQuantity,
  initials,
  REQUEST_FORM_SLUG,
  requestRange,
  type BusinessTripPayload,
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

type PendingAction = "reject" | "return" | "cancel" | "final_approve" | "final_reject" | null;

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

function StepList({ steps, showRounds = false }: { steps: RequestStep[]; showRounds?: boolean }) {
  if (steps.length === 0) return <p className="request-steps-empty">Đơn chưa được gửi duyệt.</p>;
  const rounds = [...new Set(steps.map((step) => step.round))].sort((a, b) => b - a);
  return (
    <div className="request-steps">
      {rounds.map((round) => (
        <div key={round} className="request-steps-round">
          {showRounds ? <h3>Lần gửi {round}</h3> : null}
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
export function RequestDetailBoard({ request, timeline, initialTab = "detail", embedded = false, closeUrl }: {
  request: RequestDetail; timeline: TimelineEntry[]; initialTab?: "detail" | "workflow";
  embedded?: boolean; closeUrl?: Route;
}) {
  const router = useRouter();
  const [tab, setTab] = useState(initialTab);
  const [showForward, setShowForward] = useState(false);
  const [pending, setPending] = useState<PendingAction>(null);
  const [overtimeDecision,setOvertimeDecision]=useState<"step"|"final"|null>(null);
  const [reason, setReason] = useState("");
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [working, startWorking] = useTransition();
  const { permissions } = request;
  const [forwardTo, setForwardTo] = useState("");
  const [editingFollowers, setEditingFollowers] = useState(false);
  const [followerIds, setFollowerIds] = useState<string[]>([]);
  const [attachment, setAttachment] = useState<File | null>(null);
  const assigned = request.steps.find((step) => step.id === permissions.myStepId)?.assignees.map((person) => person.id) ?? [];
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
    if (pending === "final_approve") return run(() => finalRequestDecisionAction(request.id, "approve", request.version, text));
    if (!text) return setError(pending === "cancel" ? "Hãy nhập lý do huỷ đơn." : "Hãy nhập lý do.");
    if (pending === "final_reject") return run(() => finalRequestDecisionAction(request.id, "reject", request.version, text));
    if (pending === "cancel") return run(() => cancelRequestAction(request.id, text));
    run(() => decideRequestAction({ stepId: permissions.myStepId!, action: pending!, reason: text, version: request.version, requestId: request.id }));
  };

  const canAct = permissions.canMakeFinalDecision || permissions.myStepId || permissions.canEdit || permissions.canSubmit || permissions.canSubmitOnBehalf || permissions.canRecall || permissions.canCancel;

  return (
    <section className={`request-detail-page ${styles.detailFrame}${embedded ? ` ${styles.embedded}` : ""}`} aria-label={`Chi tiết ${request.title} ${request.code}`}>
      <header className="request-detail-tabs">
        <nav role="tablist" aria-label="Nội dung đơn">
          <button className={tab === "detail" ? "is-active" : undefined} type="button" role="tab" aria-selected={tab === "detail"} onClick={() => setTab("detail")}>
            Chi tiết
          </button>
          <button className={tab === "workflow" ? "is-active" : undefined} type="button" role="tab" aria-selected={tab === "workflow"} onClick={() => setTab("workflow")}>
            Quy trình duyệt
          </button>
        </nav>

        {canAct || closeUrl ? (
          <div className="request-detail-actions" aria-label="Thao tác với đơn">
            {embedded && closeUrl && <Link className={styles.detailLink} href={requestDetailUrl(request.id, tab, closeUrl)} prefetch={false}>
              <ArrowSquareOut size={16} aria-hidden="true" /> Mở toàn trang
            </Link>}
            {permissions.myStepId ? (
              <>
                <button
                  className="request-action-approve"
                  type="button"
                  disabled={working}
                  onClick={event => {if(request.type === "overtime"){event.currentTarget.focus();setOvertimeDecision("step");}else run(() => decideRequestAction({ stepId: permissions.myStepId!, action: "approve", version: request.version, requestId: request.id }));}}
                >
                  <CheckCircle size={15} weight="duotone" aria-hidden="true" />
                  Duyệt
                </button>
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
            {permissions.canForward && permissions.myStepId && <button type="button" aria-expanded={showForward}
              onClick={() => setShowForward((value) => !value)}><FlowArrow size={15} aria-hidden="true" /> Chuyển tiếp</button>}
            {permissions.canMakeFinalDecision ? (
              <>
                <button type="button" disabled={working} onClick={event => {if(request.type === "overtime"){event.currentTarget.focus();setOvertimeDecision("final");}else setPending("final_approve");}}>Duyệt toàn đơn</button>
                <button type="button" disabled={working} onClick={() => setPending("final_reject")}>Từ chối toàn đơn</button>
              </>
            ) : null}
            {permissions.canEdit ? (
              <Link href={requestCreateUrl(REQUEST_FORM_SLUG[request.type] ?? request.type, request.id, closeUrl ?? requestsPath)}>
                <PencilSimple size={15} weight="duotone" aria-hidden="true" />
                Sửa
              </Link>
            ) : null}
            {permissions.canSubmit || permissions.canSubmitOnBehalf ? (
              <button type="button" disabled={working} onClick={() => run(() => permissions.canSubmit
                ? submitRequestAction(request.id)
                : submitRequestsOnBehalfAction([request.id]))}>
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
            {closeUrl && <Link className={styles.detailLink} href={closeUrl} scroll={false} aria-label="Đóng chi tiết đơn" title="Về danh sách đơn">
              <X size={17} aria-hidden="true" />
            </Link>}
          </div>
        ) : null}
      </header>

      {overtimeDecision&&<RequestOvertimeApproval request={request} final={overtimeDecision === "final"} onClose={()=>setOvertimeDecision(null)} onDone={()=>{setOvertimeDecision(null);router.refresh();}}/>}
      {pending ? (
        <div className="request-reason-box" role="group" aria-label="Nhập lý do">
          {pending === "final_approve" || pending === "final_reject" ? (
            <p>{pending === "final_approve" ? "Duyệt toàn đơn" : "Từ chối toàn đơn"} và bỏ qua các bước duyệt còn lại.</p>
          ) : null}
          <label>
            <span>{pending === "final_approve" ? "Ghi chú (không bắt buộc)" : pending === "reject" || pending === "final_reject" ? "Lý do từ chối" : pending === "return" ? "Cần bổ sung gì? (lý do trả lại)" : "Lý do huỷ đơn"}</span>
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

      {showForward && permissions.canForward && permissions.myStepId ? (
        <Panel title="Chuyển tiếp duyệt">
          <RequestPeopleSelect label="Người nhận" value={forwardTo} onChange={setForwardTo} exclude={[request.requester.id, ...assigned]} disabled={working} />
          <button className="secondary-button" type="button" disabled={working || !forwardTo} onClick={() => run(() => forwardApprovalAction(permissions.myStepId!, forwardTo, request.version))}>
            Chuyển tiếp
          </button>
        </Panel>
      ) : null}

      {tab === "workflow" ? (
        <RequestWorkflowDiagram request={request} timeline={timeline} renderSteps={(steps, showRounds) => <StepList steps={steps} showRounds={showRounds} />} />
      ) : (
        <div className="request-detail-layout">
          <div className="request-detail-main">
            <Panel title="Thông tin chung">
              {request.type === "overtime" ? <RequestOvertimeSummary request={request} onWorkflow={()=>setTab("workflow")}/> : <dl className="request-general-grid">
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
                    <dt>Chức vụ</dt>
                    <dd>{request.requester.jobTitle?.name ?? "—"}</dd>
                  </div>
                  <div className="request-field">
                    <dt>Loại đơn</dt>
                    <dd>{request.typeLabel}</dd>
                  </div>
                  <div className="request-field">
                    <dt>{fact.label}</dt>
                    <dd>{fact.value}</dd>
                  </div>
                </div>
                <div className="request-field-column">
                  <div className="request-field">
                    <dt>Mã nhân viên</dt>
                    <dd>{request.requester.code ?? "—"}</dd>
                  </div>
                  <div className="request-field">
                    <dt>Vị trí</dt>
                    <dd>{request.requester.position?.name ?? "—"}</dd>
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
                <div className="request-field">
                  <dt>Mã đơn</dt>
                  <dd>{request.code}</dd>
                </div>
                <div className="request-field">
                  <dt>Ngày tạo</dt>
                  <dd>{formatDate(request.createdAt)}</dd>
                </div>
                {request.type === "business_trip" && (payload.travelType === "domestic" || payload.travelType === "international") && (
                  <div className="request-field">
                    <dt>Hình thức công tác</dt>
                    <dd>{BUSINESS_TRIP_TYPES[payload.travelType]}</dd>
                  </div>
                )}
                {request.type === "business_trip" && Boolean((payload as Partial<BusinessTripPayload>).charges?.length) && (
                  <div className="request-field request-field--full">
                    <dt>Phụ phí công tác</dt>
                    <dd><ul>{(payload as Partial<BusinessTripPayload>).charges?.map(({ name, amount }, index) => (
                      <li key={index}>{name} · {formatMoney(amount)}</li>
                    ))}</ul></dd>
                  </div>
                )}
                {request.type === "shift_change" && typeof payload.exchange === "object" && payload.exchange !== null && "date" in payload.exchange && (
                  <div className="request-field request-field--full">
                    <dt>Hoán đổi ca</dt>
                    <dd>{formatDate(String(payload.date ?? ""))} ↔ {formatDate(String(payload.exchange.date))}
                      {"employeeName" in payload.exchange && payload.exchange.employeeName ? ` · ${String(payload.exchange.employeeName)}` : ""}
                    </dd>
                  </div>
                )}
                {payload.compensatory && (
                  <div className="request-field request-field--full">
                    <dt>Nghỉ bù</dt>
                    <dd>{payload.compensatory.leaveTypeName} · {payload.compensatory.credits.map(({ year, units }) => `${formatDays(units)} (${year})`).join(", ")}</dd>
                  </div>
                )}
                {([ ["description", "Mô tả"], ["address", "Địa chỉ công tác"], ["tripReason", "Lý do công tác"], ["attendanceLocation", "Địa điểm chấm công"] ] as const).map(([key, label]) => typeof payload[key] === "string" && payload[key] ? <div className="request-field request-field--full" key={key}><dt>{label}</dt><dd>{String(payload[key])}</dd></div> : null)}
                {payload.attendanceCloseRequested === true && (
                  <div className="request-field">
                    <dt>Yêu cầu chốt công</dt>
                    <dd>Có</dd>
                  </div>
                )}
                <div className="request-field request-field--full">
                  <dt>Lý do</dt>
                  <dd>{(request.type === "leave" || request.type === "shift_extension") && payload.descriptionFormat === "markdown" && typeof payload.reason === "string"
                    ? <RequestDescriptionText value={payload.reason} />
                    : String(payload.reason || payload.purpose || payload.description || "") || "—"}</dd>
                </div>
                {payload.formExtras && <RequestExtrasDetail details={payload.formExtras} />}
                {request.cancelReason ? (
                  <div className="request-field request-field--full">
                    <dt>Lý do huỷ</dt>
                    <dd>{request.cancelReason}</dd>
                  </div>
                ) : null}
              </dl>}
            </Panel>

            {request.type === "overtime"&&<>
              <Panel title="Chi tiết"><RequestTypeDetailTable request={request}/></Panel>
              {payload.formExtras&&<Panel title="Trường tùy chỉnh"><dl className="request-general-grid"><RequestExtrasDetail details={payload.formExtras}/></dl></Panel>}
            </>}

            {(request.type !== "overtime"||request.followers.length>0||permissions.canManageFollowers)&&<Panel title="Người theo dõi">
              {request.followers.length ? <ul>{request.followers.map((person) => <li key={person.id}>{person.fullName}</li>)}</ul> : <p className="request-detail-panel-empty">Chưa có người theo dõi.</p>}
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

            <Panel title={request.type === "overtime"?"Đính kèm":"File đính kèm"}>
              {request.attachments.length ? <ul>{request.attachments.map((file) => (
                <li key={file.id}><a href={`/api/files/${encodeURIComponent(file.id)}?download=1`}>{file.fileName}</a></li>
              ))}</ul> : <p className="request-detail-panel-empty">{request.type === "overtime"?"Bạn không có file đính kèm nào":"Chưa có file đính kèm."}</p>}
              {permissions.canAttach ? (
                <form onSubmit={(event) => {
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
                  <label className="leave-field">
                    <span>Chọn file (tối đa 10 MB)</span>
                    <input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp" onChange={(event) => setAttachment(event.currentTarget.files?.[0] ?? null)} disabled={working} />
                  </label>
                  <button className="secondary-button" type="submit" disabled={working || !attachment}>Tải lên</button>
                </form>
              ) : null}
            </Panel>

            {request.type !== "overtime"&&<Panel title="Chi tiết">
              <RequestTypeDetailTable request={request} />
            </Panel>}
          </div>

          <aside className="request-detail-side" aria-label="Lịch sử và thảo luận">
            <Panel title="Lịch sử hoạt động">
              <ol className="request-activity-list">
                {[...timeline].reverse().map((entry) => (
                  <TimelineItem entry={entry} key={`${entry.kind}-${entry.id}`} />
                ))}
              </ol>
            </Panel>

            {permissions.canComment ? (
              <Panel title="Thảo luận">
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
              </Panel>
            ) : null}
          </aside>
        </div>
      )}
    </section>
  );
}
