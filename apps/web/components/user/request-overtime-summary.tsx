import {BUSINESS_TRIP_TYPES,formatDate,formatDays,formatMoney,initials,requestRange,type BusinessTripPayload,type RequestDetail} from "@/lib/request-format";
import {RequestDescriptionText} from "./request-description";
import {StatusBadge} from "./request-status-badge";
import styles from "./request-type-detail.module.css";

// The eight calendar forms share the same person, status and approval fields.
// Some forms include their time ranges in the summary instead of a separate grid.
function AttendanceFields({ request }: { request: RequestDetail }) {
  const { type, payload } = request;
  if (type === "leave") return <>
    <div className="request-field"><dt>Lý do</dt><dd>{payload.leaveTypeName || "--"}</dd></div>
    <div className="request-field"><dt>Tính công</dt><dd>{payload.paid == null ? "--" : payload.paid ? "Có" : "Không"}</dd></div>
  </>;
  if (type === "work_regime") return <>
    <div className="request-field"><dt>Lý do</dt><dd>{String(payload.reasonLabel || "--")}</dd></div>
    <div className="request-field"><dt>Thời gian</dt><dd>{requestRange(request)}</dd></div>
    {payload.flexible ? (
      <div className="request-field"><dt>Thời gian linh hoạt</dt><dd>{Number(payload.total ?? 0)} Phút</dd></div>
    ) : <>
      <div className="request-field"><dt>Đi muộn</dt><dd>{Number(payload.late ?? 0)} Phút</dd></div>
      <div className="request-field"><dt>Về sớm</dt><dd>{Number(payload.early ?? 0)} Phút</dd></div>
    </>}
  </>;
  if (type !== "business_trip") return null;
  const trip = payload as Partial<BusinessTripPayload>;
  const dates = trip.ranges?.length ? trip.ranges : trip.days?.map(day => ({ ...day, fromDate: day.date, toDate: day.date }));
  return <>
    <div className="request-field"><dt>Ngày công tác</dt><dd>{dates?.length ? dates.map((range, index) => (
      <div key={index}>Từ {range.fromTime} {formatDate(range.fromDate)} đến {range.toTime} {formatDate(range.toDate)}</div>
    )) : requestRange(request)}</dd></div>
    <div className="request-field"><dt>Hình thức công tác</dt><dd>{trip.travelType ? BUSINESS_TRIP_TYPES[trip.travelType] : "--"}</dd></div>
    <div className="request-field"><dt>Yêu cầu chốt</dt><dd>{trip.attendanceCloseRequested ? "Có" : "--"}</dd></div>
    <div className="request-field"><dt>Địa điểm</dt><dd>{trip.destination || "--"}</dd></div>
    <div className="request-field"><dt>Địa điểm chấm công</dt><dd>{trip.attendanceLocation || "--"}</dd></div>
    {trip.address && <div className="request-field"><dt>Địa chỉ công tác</dt><dd>{trip.address}</dd></div>}
    {trip.tripReason && <div className="request-field"><dt>Lý do công tác</dt><dd>{trip.tripReason}</dd></div>}
    {trip.transport && <div className="request-field"><dt>Phương tiện</dt><dd>{trip.transport}</dd></div>}
    {trip.estimatedCost != null && <div className="request-field"><dt>Chi phí dự kiến</dt><dd>{formatMoney(trip.estimatedCost)}</dd></div>}
    {!!trip.charges?.length && <div className="request-field"><dt>Phụ phí công tác</dt><dd><ul>{trip.charges.map(({name,amount}, index) =>
      <li key={index}>{name} · {formatMoney(amount)}</li>)}</ul></dd></div>}
  </>;
}

export function RequestOvertimeSummary({request,onWorkflow}:{request:RequestDetail;onWorkflow:()=>void}) {
  const steps=request.steps.filter(step=>step.round === request.round);
  const current=steps.find(step=>step.status === "active")??steps.at(-1);
  const approvers=steps.flatMap(step=>step.assignees.filter(person=>person.status === "approved"||person.status === "pending").map(person=>({...person,key:`${step.id}:${person.id}`})));
  const reviewing=request.status === "pending"&&steps.some(step=>step.status === "approved");
  const description = String(request.payload.description || request.payload.purpose || request.payload.reason || "--");
  const credit = request.payload.compensatory;
  return <dl className={`request-general-grid ${styles.general}`}>
    <div className="request-field"><dt>Họ và tên</dt><dd><span className="request-detail-name-chip">{request.requester.fullName}</span></dd></div>
    <div className="request-field"><dt>Mã nhân viên</dt><dd>{request.requester.code??"--"}</dd></div>
    <div className="request-field"><dt>Phòng ban</dt><dd>{request.requester.department?.name??"--"}</dd></div>
    <div className="request-field"><dt>Vị trí</dt><dd>{request.requester.position?.name??"--"}</dd></div>
    <div className="request-field"><dt>Chức vụ</dt><dd>{request.requester.jobTitle?.name??"--"}</dd></div>
    <AttendanceFields request={request} />
    <div className="request-field"><dt>Trạng thái</dt><dd><StatusBadge status={request.status} label={reviewing?"Đang duyệt":undefined}/></dd></div>
    <div className="request-field"><dt>Người duyệt</dt><dd><div className="request-detail-approver-list">{approvers.length?approvers.map(person=><span key={person.key} className={`request-detail-approver ${styles.approver}`}><span className="request-detail-avatar">{initials(person.fullName)}</span>{person.fullName}</span>):"--"}</div></dd></div>
    <div className="request-field"><dt>Bước duyệt</dt><dd>{current?<button className={`${styles.step}${current.status === "approved"?` ${styles.stepApproved}`:""}`} type="button" onClick={onWorkflow}>{current.name} {current.status === "approved"?"✓":"▷"}</button>:"--"}</dd></div>
    <div className="request-field request-field--full"><dt>Mô tả</dt><dd>{request.payload.descriptionFormat === "markdown" ? <RequestDescriptionText value={description}/> : description}</dd></div>
    {credit && <div className="request-field request-field--full"><dt>Nghỉ bù</dt><dd>{credit.leaveTypeName} · {credit.credits.map(({year, units}) => `${formatDays(units)} (${year})`).join(", ")}</dd></div>}
    {request.cancelReason&&<div className="request-field request-field--full"><dt>Lý do hủy</dt><dd>{request.cancelReason}</dd></div>}
  </dl>;
}
