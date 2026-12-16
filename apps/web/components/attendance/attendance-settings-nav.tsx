import type { ReactNode } from "react";
import { CaretDown, CaretRight, GearSix, Package } from "@/lib/icons";

// Settings of the "Công" module, laid out like 1Office's Timekeeping → Settings: general settings
// (shifts, GPS/Wifi places, holidays, approval) and object settings (timekeeping; leave later).

export type AttendanceSettingsItem = "shifts" | "locations" | "holidays" | "approval" | "timekeeping" | "leave";

export const ATTENDANCE_SETTINGS_BACK = "/user/attendance/timesheet";

const generalItems: Array<{ key: AttendanceSettingsItem; href: string; label: string }> = [
  { key: "shifts", href: "/user/attendance/settings/shifts", label: "Ca làm việc" },
  { key: "locations", href: "/user/attendance/settings/locations", label: "Chấm công GPS/Wifi" },
  { key: "holidays", href: "/user/attendance/settings/holidays", label: "Ngày nghỉ lễ" },
  { key: "approval", href: "/admin/settings/approval-workflows", label: "Quy trình duyệt" }
];

const objectItems: Array<{ key: AttendanceSettingsItem | "leave" | "compensatory"; href?: string; label: string }> = [
  { key: "timekeeping", href: "/user/attendance/settings/timekeeping", label: "Chấm công" },
  { key: "leave", href: "/user/attendance/settings/leave", label: "Nghỉ phép" },
  { key: "compensatory", label: "Nghỉ bù" }
];

// 1Office mở một nhóm tại một thời điểm: nhóm không chứa trang hiện tại thu gọn, bấm tiêu đề để sang nhóm đó.
function GroupHeading({ id, icon, label, open, href }: { id: string; icon: ReactNode; label: string; open: boolean; href: string }) {
  const content = <>{icon}<span>{label}</span>{open ? <CaretDown size={16} weight="duotone" aria-hidden="true" /> : <CaretRight size={16} weight="duotone" aria-hidden="true" />}</>;
  return <h2 id={id}>{open ? content : <a className="personnel-settings-group-link" href={href}>{content}</a>}</h2>;
}

export function AttendanceSettingsNav({ activeItem, idPrefix, label }: { activeItem: AttendanceSettingsItem; idPrefix: string; label: string }) {
  const generalOpen = activeItem === "leave" || generalItems.some((item) => item.key === activeItem);
  const objectOpen = activeItem === "leave" || !generalOpen;
  return (
    <nav className="personnel-settings-nav" aria-label={label}>
      <section aria-labelledby={`${idPrefix}-general`}>
        <GroupHeading id={`${idPrefix}-general`} icon={<GearSix size={18} weight="duotone" aria-hidden="true" />} label="Cài đặt chung" open={generalOpen} href={generalItems[0].href} />
        {generalOpen ? <div>
          {generalItems.filter(item => activeItem !== "leave" || ["shifts", "locations"].includes(item.key)).map((item) => (
            <a aria-current={item.key === activeItem ? "page" : undefined} className={item.key === activeItem ? "is-current" : undefined} href={item.href} key={item.key}>
              {item.label}
            </a>
          ))}
        </div> : null}
      </section>

      <section aria-labelledby={`${idPrefix}-object`}>
        <GroupHeading id={`${idPrefix}-object`} icon={<Package size={18} weight="duotone" aria-hidden="true" />} label="Cài đặt đối tượng" open={objectOpen} href={objectItems[0].href ?? "/user/attendance/settings/timekeeping"} />
        {objectOpen ? <div>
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
        </div> : null}
      </section>
    </nav>
  );
}
