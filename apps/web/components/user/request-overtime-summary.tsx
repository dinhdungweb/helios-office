import {initials,type RequestDetail} from "@/lib/request-format";
import {RequestDescriptionText} from "./request-description";
import {StatusBadge} from "./request-status-badge";
import styles from "./request-type-detail.module.css";

export function RequestOvertimeSummary({request,onWorkflow}:{request:RequestDetail;onWorkflow:()=>void}) {
  const steps=request.steps.filter(step=>step.round === request.round);
  const current=steps.find(step=>step.status === "active")??steps.at(-1);
  const approvers=steps.flatMap(step=>step.assignees.filter(person=>person.status === "approved"||person.status === "pending").map(person=>({...person,key:`${step.id}:${person.id}`})));
  const reviewing=request.status === "pending"&&steps.some(step=>step.status === "approved");
  return <dl className={`request-general-grid ${styles.general}`}>
    <div className="request-field"><dt>Họ và tên</dt><dd><span className="request-detail-name-chip">{request.requester.fullName}</span></dd></div>
    <div className="request-field"><dt>Mã nhân viên</dt><dd>{request.requester.code??"--"}</dd></div>
    <div className="request-field"><dt>Phòng ban</dt><dd>{request.requester.department?.name??"--"}</dd></div>
    <div className="request-field"><dt>Vị trí</dt><dd>{request.requester.position?.name??"--"}</dd></div>
    <div className="request-field"><dt>Chức vụ</dt><dd>{request.requester.jobTitle?.name??"--"}</dd></div>
    <div className="request-field"><dt>Trạng thái</dt><dd><StatusBadge status={request.status} label={reviewing?"Đang duyệt":undefined}/></dd></div>
    <div className="request-field"><dt>Người duyệt</dt><dd><div className="request-detail-approver-list">{approvers.length?approvers.map(person=><span key={person.key} className={`request-detail-approver ${styles.approver}`}><span className="request-detail-avatar">{initials(person.fullName)}</span>{person.fullName}</span>):"--"}</div></dd></div>
    <div className="request-field"><dt>Bước duyệt</dt><dd>{current?<button className={`${styles.step}${current.status === "approved"?` ${styles.stepApproved}`:""}`} type="button" onClick={onWorkflow}>{current.name} {current.status === "approved"?"✓":"▷"}</button>:"--"}</dd></div>
    <div className="request-field request-field--full"><dt>Mô tả</dt><dd>{request.payload.descriptionFormat === "markdown"?<RequestDescriptionText value={String(request.payload.reason??"")}/>:String(request.payload.description||request.payload.reason||"--")}</dd></div>
    {request.cancelReason&&<div className="request-field request-field--full"><dt>Lý do hủy</dt><dd>{request.cancelReason}</dd></div>}
  </dl>;
}
