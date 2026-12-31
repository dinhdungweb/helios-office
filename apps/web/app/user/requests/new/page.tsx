import { requestBackUrl } from "@/lib/request-workspace";
import Link from "next/link";
import { AbsenceRequestCreateBoard } from "@/components/user/absence-request-create-board";
import { BusinessTripRequestCreateBoard } from "@/components/user/business-trip-request-create-board";
import { ProposalRequestCreateBoard } from "@/components/user/proposal-request-create-board";
import { CheckinOutRequestCreateBoard } from "@/components/user/checkin-out-request-create-board";
import { LeaveRequestCreateBoard } from "@/components/user/leave-request-create-board";
import { OvertimeRequestCreateBoard } from "@/components/user/overtime-request-create-board";
import { ResignationRequestCreateBoard } from "@/components/user/resignation-request-create-board";
import { ShiftChangeRequestCreateBoard } from "@/components/user/shift-change-request-create-board";
import { ShiftPlanRequestCreateBoard } from "@/components/user/shift-plan-request-create-board";
import { UserFrame } from "@/components/user/user-frame";
import { RequestTargetsProvider } from "@/components/user/request-creation-targets";
import { WorkRegimeRequestCreateBoard } from "@/components/user/work-regime-request-create-board";
import { RequestFormRulesProvider } from "@/components/user/request-form-rules";
import { requestCreationTargetsAction, requestFormRulesAction, workRegimeReasonsAction } from "@/lib/request-actions";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getLeaveTypeOptions, getLeaveTypes, getMyBalances, getRequestDetail } from "@/lib/request-api";
import { requestTypeOfSlug, type RequestDetail } from "@/lib/request-format";

type NewRequestPageProps = {
  searchParams?: Promise<{
    // Form slug (absence, overtime, checkin-out, shift-change, resignation) or the request type itself.
    type?: string;
    // The API checks both ownership and the current review stage.
    id?: string;
    mode?: string;
    back?: string;
  }>;
};

type FormProps = { request: RequestDetail | null; loadError?: string };

// Phase 3b task 9: every attendance request type has a form on the real API.
const forms: Record<string, { title: string; render: (props: FormProps) => React.ReactNode }> = {
  absence: { title: "Tạo mới đơn vắng mặt", render: (props) => <AbsenceRequestCreateBoard {...props} /> },
  overtime: { title: "Tạo mới đơn làm thêm", render: (props) => <OvertimeRequestCreateBoard {...props} /> },
  checkin_out: { title: "Tạo mới đơn checkin/out", render: (props) => <CheckinOutRequestCreateBoard {...props} /> },
  shift_change: { title: "Tạo mới đơn đổi ca", render: (props) => <ShiftChangeRequestCreateBoard {...props} /> },
  shift_extension: { title: "Tạo mới đơn tăng ca", render: (props) => <ShiftPlanRequestCreateBoard type="shift_extension" {...props} /> },
  shift_registration: { title: "Tạo mới đơn đăng ký ca", render: (props) => <ShiftPlanRequestCreateBoard type="shift_registration" {...props} /> },
  resignation: { title: "Tạo mới đơn xin thôi việc", render: (props) => <ResignationRequestCreateBoard {...props} /> },
  business_trip: { title: "Tạo mới đơn công tác", render: (props) => <BusinessTripRequestCreateBoard {...props} /> },
  proposal: { title: "Tạo mới đề xuất", render: (props) => <ProposalRequestCreateBoard {...props} /> }
};

export default async function NewRequestPage({ searchParams }: NewRequestPageProps) {
  const params = searchParams ? await searchParams : undefined;
  const back = requestBackUrl(params?.back);
  const type = requestTypeOfSlug(params?.type) ?? "leave";
  const onBehalf = params?.mode === "on-behalf" && !params.id;
  const permission = onBehalf ? await requestCreationTargetsAction() : null;
  if (onBehalf && !(permission?.ok && permission.data.allowed && permission.data.types?.includes(type))) {
    return (
      <UserFrame activeModule="requests" requestBackHref={back} showSearch title="Tạo hộ đơn từ">
        <main className="leave-create-page">
          <section className="request-creation-unavailable">
            <h2>{permission && !permission.ok ? permission.error : "Tài khoản chưa có quyền tạo hộ loại đơn này"}</h2>
            <Link className="secondary-button" href={{ pathname: "/user/requests/new", query: { type: params?.type ?? "leave", back } }}>Tạo đơn cho tôi</Link>
          </section>
        </main>
      </UserFrame>
    );
  }
  const rules = await requestFormRulesAction();
  // A type that is turned off takes no new requests; one that already exists can still be opened.
  if (!params?.id && rules.ok && Object.entries(rules.data.types).some(([name, rule]) => name === type && !rule.enabled)) {
    return (
      <UserFrame activeModule="requests" requestBackHref={back} showSearch title={forms[type]?.title ?? "Tạo mới đơn từ"}>
        <main className="leave-create-page">
          <section className="request-creation-unavailable">
            <h2>Công ty không sử dụng loại đơn này</h2>
            <Link className="secondary-button" href="/user/requests">Về danh sách đơn từ</Link>
          </section>
        </main>
      </UserFrame>
    );
  }
  const withContext = (content: React.ReactNode) => (
    <RequestFormRulesProvider rules={rules.ok ? rules.data : null}>
      {onBehalf ? <RequestTargetsProvider allowed>{content}</RequestTargetsProvider> : content}
    </RequestFormRulesProvider>
  );
  const request = params?.id ? await getRequestDetail(params.id) : null;
  const editable = request?.ok && request.data.permissions.canEdit && request.data.type === type ? request.data : null;
  // A stale edit link must never fall back to a blank create form.
  if (request && !editable) {
    return (
      <UserFrame activeModule="requests" requestBackHref={back} showSearch title="Sửa đơn">
        <main className="leave-create-page">
          <section className="request-creation-unavailable">
            <h2 role="alert">{request.ok ? "Đơn này không còn sửa được." : request.error}</h2>
            <Link className="secondary-button" href={back}>Quay lại</Link>
          </section>
        </main>
      </UserFrame>
    );
  }

  if (type === "work_regime") {
    const [reasons, session] = await Promise.all([workRegimeReasonsAction(), getCurrentSessionUserOrSignOut()]);
    const canManage = session?.account?.adminRole === "system_admin" || Boolean(session?.account?.effectivePermissionKeys.includes("permission.attendance-timesheets.manage"));
    return (
      <UserFrame activeModule="requests" requestBackHref={back} showSearch title={editable ? `Sửa đơn ${editable.code}` : "Tạo mới đơn làm theo chế độ"}>
        {withContext(<WorkRegimeRequestCreateBoard request={editable} loadError={reasons.ok ? undefined : reasons.error} reasons={reasons.ok ? reasons.data : []} canManage={canManage} />)}
      </UserFrame>
    );
  }

  const form = forms[type];
  if (form) {
    return (
      <UserFrame activeModule="requests" requestBackHref={back} showSearch title={editable ? `Sửa đơn ${editable.code}` : form.title}>
        {withContext(form.render({ request: editable }))}
      </UserFrame>
    );
  }

  const [leaveTypes, balances] = await Promise.all([onBehalf ? getLeaveTypes() : getLeaveTypeOptions(), onBehalf ? null : getMyBalances()]);
  const loadError = !leaveTypes.ok ? leaveTypes.error : undefined;

  return (
    <UserFrame activeModule="requests" requestBackHref={back} showSearch title={editable ? `Sửa đơn ${editable.code}` : "Tạo mới đơn xin nghỉ"}>
      {withContext(<LeaveRequestCreateBoard
        balances={balances?.ok ? balances.data.balances : []}
        leaveTypes={leaveTypes.ok ? leaveTypes.data : []}
        loadError={loadError}
        request={editable}
      />)}
    </UserFrame>
  );
}
