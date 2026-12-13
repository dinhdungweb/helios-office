import { UserFrame } from "@/components/user/user-frame";
import { resolveAttendanceMonth } from "@/lib/attendance-api";
import { getPersonalTemplateChoices } from "@/lib/personal-attendance-templates";
import { getSharedAttendance } from "@/lib/shared-attendance-actions";
import { PersonalTemplateTabs } from "./personal-template-tabs";
import { SharedAttendanceList } from "./shared-attendance-list";
import css from "./attendance-personal-page.module.css";

export async function SharedAttendancePage({ requested }: { requested?: string }) {
  const month = resolveAttendanceMonth(requested);
  const [choices, boards] = await Promise.all([getPersonalTemplateChoices(month), getSharedAttendance(month)]);
  return <UserFrame activeModule="attendance">
    <main className={"attendance-board-page " + css.page}>
      <SharedAttendanceList key={month} month={month} {...boards}>
        <PersonalTemplateTabs items={choices.ok ? choices.data.items : []} month={month} shared />
      </SharedAttendanceList>
    </main>
  </UserFrame>;
}
