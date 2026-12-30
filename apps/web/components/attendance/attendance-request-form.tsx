"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { ModalDialog } from "@/components/ui/primitives";
import { AttendanceRequestContext } from "@/components/user/attendance-request-context";
import { RequestFormRulesProvider } from "@/components/user/request-form-rules";
import { AbsenceRequestCreateBoard } from "@/components/user/absence-request-create-board";
import { BusinessTripRequestCreateBoard } from "@/components/user/business-trip-request-create-board";
import { CheckinOutRequestCreateBoard } from "@/components/user/checkin-out-request-create-board";
import { LeaveRequestCreateBoard } from "@/components/user/leave-request-create-board";
import { OvertimeRequestCreateBoard } from "@/components/user/overtime-request-create-board";
import { ShiftChangeRequestCreateBoard } from "@/components/user/shift-change-request-create-board";
import { ShiftPlanRequestCreateBoard } from "@/components/user/shift-plan-request-create-board";
import { WorkRegimeRequestCreateBoard } from "@/components/user/work-regime-request-create-board";
import type { AttendanceRequestOptions } from "@/lib/attendance-request-options";
import type { CalendarRequestType } from "./attendance-request-menu";
import css from "./attendance-request.module.css";

function requestFields(type: CalendarRequestType, options: AttendanceRequestOptions) {
  switch (type) {
    case "checkin_out":
      return <CheckinOutRequestCreateBoard />;
    case "leave":
      return (
        <LeaveRequestCreateBoard
          leaveTypes={options.leaveTypes}
          balances={options.balances}
          loadError={options.leaveError}
        />
      );
    case "absence":
      return <AbsenceRequestCreateBoard />;
    case "overtime":
      return <OvertimeRequestCreateBoard />;
    case "business_trip":
      return <BusinessTripRequestCreateBoard />;
    case "shift_change":
      return <ShiftChangeRequestCreateBoard />;
    case "shift_extension":
      return <ShiftPlanRequestCreateBoard type="shift_extension" />;
    case "work_regime":
      return (
        <WorkRegimeRequestCreateBoard
          reasons={options.reasons}
          canManage={options.canManage}
          loadError={options.regimeError}
        />
      );
  }
}

export default function CalendarRequestForm({
  type,
  options,
  title,
  date,
  close
}: {
  type: CalendarRequestType;
  options: AttendanceRequestOptions;
  title: string;
  date: string;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  return createPortal(
    <ModalDialog
      ref={dialog}
      className={css.form}
      title={title}
      onCloseRequest={close}
      data-attendance-popup
      data-request-type={type}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <AttendanceRequestContext.Provider value={{ date, close }}>
        <RequestFormRulesProvider rules={options.rules}>{requestFields(type, options)}</RequestFormRulesProvider>
      </AttendanceRequestContext.Provider>
    </ModalDialog>,
    document.body
  );
}
