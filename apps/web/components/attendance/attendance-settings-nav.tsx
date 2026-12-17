import { CaretRight, GearSix, Package } from "@/lib/icons";
import { AttendanceSettingsGroup } from "./attendance-settings-group";

export type AttendanceSettingsItem = "shifts" | "locations" | "holidays" | "approval" | "timekeeping" | "leave";

export const ATTENDANCE_SETTINGS_BACK = "/user/attendance/timesheet";

const generalItems: Array<{ key: AttendanceSettingsItem; href: string; label: string }> = [
  { key: "shifts", href: "/user/attendance/settings/shifts", label: "Ca làm việc" },
  { key: "locations", href: "/user/attendance/settings/locations", label: "Chấm công GPS/Wifi" },
  { key: "approval", href: "/admin/settings/approval-workflows", label: "Quy trình duyệt" },
  { key: "holidays", href: "/user/attendance/settings/holidays", label: "Ngày nghỉ lễ" }
];

const objectItems: Array<{ key: AttendanceSettingsItem | "leave" | "compensatory"; href?: string; label: string }> = [
  { key: "timekeeping", href: "/user/attendance/settings/timekeeping", label: "Chấm công" },
  { key: "leave", href: "/user/attendance/settings/leave", label: "Nghỉ phép" },
  { key: "compensatory", label: "Nghỉ bù" }
];

export function AttendanceSettingsNav({ activeItem, idPrefix, label }: { activeItem: AttendanceSettingsItem; idPrefix: string; label: string }) {
  const generalOpen = activeItem === "leave" || generalItems.some((item) => item.key === activeItem);
  const objectOpen = activeItem === "leave" || !generalOpen;
  return (
    <nav className="personnel-settings-nav" aria-label={label}>
      <AttendanceSettingsGroup id={`${idPrefix}-general`} icon={<GearSix size={18} weight="duotone" aria-hidden="true" />} label="Cài đặt chung" initiallyOpen={generalOpen}>
          {generalItems.filter(item => activeItem !== "leave" || ["shifts", "locations"].includes(item.key)).map((item) => (
            <a aria-current={item.key === activeItem ? "page" : undefined} className={item.key === activeItem ? "is-current" : undefined} href={item.href} key={item.key}>
              {item.label}
            </a>
          ))}
      </AttendanceSettingsGroup>

      <AttendanceSettingsGroup id={`${idPrefix}-object`} icon={<Package size={18} weight="duotone" aria-hidden="true" />} label="Cài đặt đối tượng" initiallyOpen={objectOpen}>
          {objectItems.map((item) =>
            item.href ? (
              <a aria-current={item.key === activeItem ? "page" : undefined} className={item.key === activeItem ? "is-current" : undefined} href={item.href} key={item.key}>
                {item.label}
              </a>
            ) : (
              // Leave and compensatory leave come with Phase 3.
              <span aria-disabled="true" className="is-disabled has-caret" key={item.key} title="Làm ở Phase 3 (đơn nghỉ)">
                {item.label}
                <CaretRight size={15} weight="duotone" aria-hidden="true" />
              </span>
            )
          )}
      </AttendanceSettingsGroup>
    </nav>
  );
}
