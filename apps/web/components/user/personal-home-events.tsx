import { Clock } from "@/lib/icons";
import { CollapseButton } from "@/components/user/collapse-button";
import type { UpcomingEmployeeEvents } from "@/lib/employee-events";
import type { HolidayRecord } from "@/lib/shift-format";

const dateFormat = new Intl.DateTimeFormat("vi-VN", { weekday: "long", timeZone: "UTC" });

export function PersonalHomeEvents({ today, holidays, employeeEvents, available }: {
  today: string;
  holidays: HolidayRecord[];
  employeeEvents: UpcomingEmployeeEvents | null;
  available: boolean;
}) {
  const items = [
    ...holidays.map((event) => ({
      id: event.id,
      date: event.date.slice(0, 10),
      name: event.name,
      note: event.type === "compensatory_workday" ? "Ngày làm bù" : "Cả ngày"
    })),
    ...(employeeEvents?.events ?? []).map((event) => ({
      id: `${event.employeeId}-${event.type}`,
      date: event.date,
      name: `${event.type === "birthday" ? "Sinh nhật" : "Kỷ niệm ngày vào làm"} ${event.name}`,
      note: "Cả ngày"
    }))
  ].filter(({ date }) => date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);

  return (
    <section className="user-panel" aria-labelledby="personal-home-events">
      <header className="user-panel-header">
        <h2 id="personal-home-events">Lịch và sự kiện</h2>
        <CollapseButton label="lịch và sự kiện" />
      </header>
      {items.length ? (
        <ul className="admin-home-event-list">
          {items.map(({ id, date, name, note }) => (
            <li key={id}>
              <time dateTime={date}>
                <strong>{date === today ? "Hôm nay" : dateFormat.format(new Date(date))}</strong>
                <small>{date.slice(8, 10)}/{date.slice(5, 7)}</small>
              </time>
              <div><strong>{name}</strong><small><Clock size={13} aria-hidden="true" /> {note}</small></div>
            </li>
          ))}
        </ul>
      ) : <p className="admin-home-message">{available ? "Chưa có sự kiện sắp tới." : "Không tải được lịch sự kiện."}</p>}
    </section>
  );
}
