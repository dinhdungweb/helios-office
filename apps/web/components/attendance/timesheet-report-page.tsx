import Link from "next/link";
import { PunchRecalculationStatus } from "./punch-recalculation-status";
import { StateBlock } from "@/components/ui/primitives";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getAttendanceTemplateReport, getTimesheetNavigation } from "@/lib/attendance-template-actions";
import { AttendancePageSearch } from "./attendance-page-search";
import { AttendanceTemplateReport } from "./attendance-template-report";
import heading from "./timesheet.module.css";
import styles from "./attendance-subreport.module.css";

type Props = {
  template?: string;
  month: string;
  page: number;
  q: string;
  detail: boolean;
  templateSearch?: string;
};

const displayDate = (iso: string) => iso.split("-").reverse().join("/");

// Both the sidebar entry and an explicit board link render the same scoped report.
// A direct link must show its own result or error, never a different board.
export async function TimesheetReportPage({ template, month, page, q, detail, templateSearch }: Props) {
  const navigation = getTimesheetNavigation(month);
  const [choices, user, report] = await Promise.all([
    navigation,
    getCurrentSessionUserOrSignOut(),
    navigation.then(selection => {
      const id = template || (selection.ok && selection.data.templateId);
      return id ? getAttendanceTemplateReport(id, month, page, q) : null;
    })
  ]);
  if (!report?.ok) {
    const error = report?.error ?? (!choices.ok ? choices.error : null);
    return <UserFrame activeModule="attendance" sidebarItem="timesheet" title="Chấm công">
      <main className={styles.page}>
        <StateBlock tone={error ? "error" : "empty"} title={error || "Không có bảng chấm công phù hợp trong tháng này."}
          action={<><Link href="/user/attendance/timesheet/boards">Danh sách bảng chấm công</Link>
            {choices.ok && <Link href={`/user/attendance/timesheet?view=period&month=${month}`}>Quản lý kỳ công tháng</Link>}</>}>
          {!error && "Kiểm tra thời gian áp dụng và quyền xem bảng chấm công."}
        </StateBlock>
      </main>
    </UserFrame>;
  }
  const { data } = report;
  const account = user?.account;
  const admin = account?.adminRole === "system_admin";
  const mayManage = (key: string) => admin || Boolean(account?.id === data.template.createdById && account?.effectivePermissionKeys?.includes(key));
  const options = choices.ok ? choices.data.items : [];
  return <UserFrame activeModule="attendance" sidebarItem="timesheet"
    title={<span className={heading.heading}>{data.template.name} từ {displayDate(data.from)} đến {displayDate(data.to)}
      <small>Tiến trình tính công: {data.progress ?? 100}%{!data.period?.lockedAt &&
        <PunchRecalculationStatus id={data.template.id} month={month} page={page} q={q}
          version={detail ? undefined : data.punchVersion} pending={Boolean(data.recalculatingPunches)} />}</small></span>}
    search={<AttendancePageSearch q={q} hidden={{ template: data.template.id, month, ...(detail ? {tab:"detail"} : {}) }}/>}>
    <AttendanceTemplateReport data={data} month={month} q={q} detail={detail} options={options}
      templateSearch={templateSearch} canEdit={mayManage("permission.attendance-timesheets.manage")}
      canLock={mayManage("permission.attendance-period.lock")} canImport={mayManage("permission.attendance.manage")} />
  </UserFrame>;
}
