import { getAttendanceRequestOptions } from "@/lib/attendance-request-options";
import css from "./attendance-personal-page.module.css";
import { UserFrame } from "@/components/user/user-frame";
import { AttendanceBoard } from "@/components/user/attendance-board";
import { StateBlock } from "@/components/ui/primitives";
import { AttendanceConfirmationBanner } from "./attendance-confirmation-banner";
import { MyDeviceCard } from "./my-device-card";
import { PersonalTemplateTabs } from "./personal-template-tabs";
import { getPersonalTemplateChoices, getPersonalTemplateReport } from "@/lib/personal-attendance-templates";
import {
  getMyAttendanceData,
  getMyMonthConfirmation,
  getMyShiftSchedule,
  resolveAttendanceMonth,
  type AttendanceData,
  type MyScheduleData
} from "@/lib/attendance-api";
import { getMyDeviceData } from "@/lib/my-device";
export async function AttendancePersonalPage({ month: requested, template: requestedTemplate }: { month?: string; template?: string }) {
  const month = resolveAttendanceMonth(requested);
  const boards = getPersonalTemplateChoices(month).then(async (choices) => {
    const items = choices.ok ? choices.data.items : [];
    // 1Office opens the first board. A board that does not apply in this month gives way to it too.
    const template = choices.ok && !items.some((item) => item.id === requestedTemplate) ? items[0]?.id : requestedTemplate;
    const selected = template ? await getPersonalTemplateReport(template, month) : null;
    // Only a board the employee picked may end in an error page; otherwise keep check-in reachable.
    const failed = selected && !selected.ok && template !== requestedTemplate ? selected.error : null;
    return failed || !template
      ? { choices, items, template: undefined, selected: null, failed, globalData: await getMyAttendanceData(month) }
      : { choices, items, template, selected, failed, globalData: null };
  });
  const [{ choices, items, template, selected, failed, globalData }, initialSchedule, confirmation, device, requests] = await Promise.all([
    boards,
    getMyShiftSchedule(month),
    getMyMonthConfirmation(month),
    getMyDeviceData(),
    getAttendanceRequestOptions(month)
  ]);
  const tabs = <PersonalTemplateTabs items={items} selected={template} month={month} />;
  if (selected && !selected.ok)
    return (
      <UserFrame activeModule="attendance">
        <main className={"attendance-board-page " + css.page}>
          <header className="attendance-board-toolbar">{tabs}</header>
          <StateBlock tone="error" title={selected.error} />
        </main>
      </UserFrame>
    );
  const report = selected?.ok ? selected.data : undefined;
  let schedule: MyScheduleData = initialSchedule;
  if (report) {
    const months = [...new Set(report.dates.map((date) => date.slice(0, 7)))];
    const extra = await Promise.all(
      months.filter((value) => value !== month).map((value) => getMyShiftSchedule(value))
    );
    const schedules = [initialSchedule, ...extra];
    schedule = schedules.every((value) => value.source === "api")
      ? { source: "api", month, days: schedules.flatMap((value) => (value.source === "api" ? value.days : [])) }
      : { source: "unavailable", month, error: "Không tải được đầy đủ lịch ca trong chu kỳ." };
  }
  const data: AttendanceData = report
    ? {
        source: "api",
        days: [
          ...new Map(
            report.rows.flatMap((row) =>
              row.cells.filter((cell) => cell.result).map((cell) => [cell.date, cell.result!] as const)
            )
          ).values()
        ]
      }
    : globalData!;
  return (
    <UserFrame activeModule="attendance">
      <AttendanceBoard
        className={css.page}
        requestOptions={data.source === "api" && !data.blocked ? requests : null}
        device={device.source === "api" ? <MyDeviceCard data={device} /> : null}
        key={month + (template ?? "")}
        data={data}
        schedule={schedule}
        templateReport={report}
        moduleTabs={tabs}
        standard={report ? undefined : confirmation?.standard}
        advance={confirmation?.advanceWorkdays}
        timeFormat={confirmation?.timeFormat}
        banner={
          <>
            {!choices.ok && (
              <div className="account-api-banner" role="alert">
                {choices.error}
              </div>
            )}
            {failed && (
              <div className="account-api-banner" role="alert">
                {failed}
              </div>
            )}
            <AttendanceConfirmationBanner data={confirmation} />
          </>
        }
      />
    </UserFrame>
  );
}
