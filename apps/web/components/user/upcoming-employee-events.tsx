import { Briefcase, Cake } from "@/lib/icons";
import type { UpcomingEmployeeEvents } from "@/lib/employee-events";

export function UpcomingEmployeeEventList({ data }: { data: UpcomingEmployeeEvents | null }) {
  return (
    <div className="hcns-dashboard-birthday-list">
      {data === null ? (
        <p className="account-empty-state">Không tải được sự kiện nhân sự.</p>
      ) : data.events.length === 0 ? (
        <p className="account-empty-state">Không có sinh nhật hoặc kỷ niệm ngày vào làm trong 30 ngày tới.</p>
      ) : data.events.map((event) => {
        const isBirthday = event.type === "birthday";
        const Icon = isBirthday ? Cake : Briefcase;
        return (
          <article key={`${event.employeeId}-${event.type}`}>
            <span><Icon size={18} weight="duotone" aria-hidden="true" /></span>
            <div>
              <strong>{event.name}</strong>
              <small>
                {isBirthday ? "Sinh nhật" : "Kỷ niệm ngày vào làm"} ·{" "}
                <time dateTime={event.date}>{event.date === data.today ? "Hôm nay" : `${event.date.slice(8, 10)}/${event.date.slice(5, 7)}`}</time>
              </small>
            </div>
          </article>
        );
      })}
    </div>
  );
}
