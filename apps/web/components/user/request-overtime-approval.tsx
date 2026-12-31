"use client";

import {useEffect,useRef,useState,useTransition} from "react";
import {ModalDialog} from "@/components/ui/primitives";
import {decideRequestAction,finalRequestDecisionAction} from "@/lib/request-actions";
import {formatDate,formatHours,type OvertimePayload,type RequestDetail} from "@/lib/request-format";
import {RequestSelectField} from "./request-fields";
import styles from "./request-overtime-approval.module.css";

// Trial: Duyệt Đơn làm thêm, including usage before this request and a
// separate recording choice for each window on the completing approval.
export function RequestOvertimeApproval({request,final,onClose,onDone}:{request:RequestDetail;final:boolean;onClose:()=>void;onDone:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const payload=request.payload as Partial<OvertimePayload>;
  const overtimeRequest = request.type === "overtime";
  const typeLabel = request.type === "checkin_out" ? "Đơn checkin/out" : request.typeLabel;
  const ranges = !overtimeRequest ? [] : payload.ranges?.length ? payload.ranges : [payload];
  const [modes,setModes]=useState(()=>ranges.map(range=>range.compensationMode??(payload.compensatory?"leave":"work")));
  const [reason,setReason]=useState("");
  const [error,setError]=useState("");
  const [working,start]=useTransition();
  const review = overtimeRequest ? request.overtimeReview : undefined;
  const canRecord = overtimeRequest && (final || review?.canRecordRows);
  useEffect(()=>{const node=dialog.current;node?.showModal();return()=>node?.close();},[]);
  const decide=(action:"approve"|"reject")=>{
    if(action==="reject"&&!reason.trim()){setError("Hãy nhập lý do từ chối.");return;}
    const overtime=ranges.map((range,index)=>({date:range.date??"",fromTime:range.fromTime??"",toTime:range.toTime??"",compensationMode:modes[index]}));
    const approvalInput=action==="approve"&&canRecord?{overtime}:undefined;
    start(async()=>{
      setError("");
      const result=final?await finalRequestDecisionAction(request.id,action,request.version,reason,approvalInput)
        :await decideRequestAction({stepId:request.permissions.myStepId!,requestId:request.id,version:request.version,action,reason,approvalInput});
      if(!result.ok){setError(result.error);return;}
      onDone();
    });
  };
  return <ModalDialog ref={dialog} className={overtimeRequest ? styles.dialog : `${styles.dialog} ${styles.standard}`} title={`Duyệt ${typeLabel}`} onCloseRequest={()=>{if(!working)onClose();}} onCancel={event=>{event.preventDefault();if(!working)onClose();}}>
    <div className={styles.body}>
      {review?.month&&<section className={styles.usage} aria-label="Giờ làm thêm hiện tại của nhân sự">
        <div className={styles.heading}><strong>Giờ làm thêm hiện tại của nhân sự</strong><em>Chưa tính đơn này</em></div>
        <div className={styles.totals}>
          <div><span>Tháng {Number(review.month.slice(5))}/{review.month.slice(0,4)}</span><p><b>{Number(review.monthHours??0).toLocaleString("vi-VN",{maximumFractionDigits:2})}</b> giờ</p></div>
          <div><span>Năm {review.month.slice(0,4)}</span><p><b>{Number(review.yearHours??0).toLocaleString("vi-VN",{maximumFractionDigits:2})}</b> giờ</p></div>
        </div>
        <small>Gồm đơn đã duyệt và đang chờ duyệt</small>
      </section>}
      {canRecord&&<section className={styles.recording}>
        <strong>Kiểu ghi nhận giờ làm thêm</strong>
        <p>Chọn Tính công hoặc Nghỉ bù cho từng dòng. Kiểu đã chọn sẽ được dùng khi tính công và cộng quỹ nghỉ bù.</p>
        {ranges.map((range,index)=><RequestSelectField key={`${range.date}|${range.fromTime}|${range.toTime}`} label={`${range.fromTime} - ${range.toTime}, ${formatDate(range.date)} (${formatHours((range.minutes??0)/60)})`} required outlined disabled={working} value={modes[index]} placeholder="Chọn kiểu ghi nhận" options={[{value:"work",label:"Tính công"},{value:"leave",label:"Nghỉ bù"}]} onValueChange={mode=>setModes(current=>current.map((value,row)=>row===index?(mode==="leave"?"leave":"work"):value))}/>) }
      </section>}
      <label className={styles.comment}><span>{final?"Duyệt toàn đơn và bỏ qua các bước duyệt còn lại":`Duyệt 1 ${typeLabel.toLocaleLowerCase("vi-VN")} đã chọn`}</span><textarea aria-label="Ý kiến duyệt đơn" placeholder="Thêm ý kiến hoặc để trống" maxLength={2000} value={reason} disabled={working} onChange={event=>setReason(event.target.value)}/></label>
      {error&&<p className={styles.error} role="alert">{error}</p>}
    </div>
    <footer className={styles.footer}><button className="primary-button" type="button" disabled={working} onClick={()=>decide("approve")}>{working?"ĐANG XỬ LÝ":"DUYỆT"}</button><button className="secondary-button" type="button" disabled={working} onClick={()=>decide("reject")}>KHÔNG DUYỆT</button></footer>
  </ModalDialog>;
}
