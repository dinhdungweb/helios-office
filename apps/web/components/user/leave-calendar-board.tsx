"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import type { CalendarEntry, LeaveCalendar } from "@/lib/request-format";

const WEEKDAY = ["", "T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const SYMBOL: Record<CalendarEntry["type"], string> = { leave: "P", business_trip: "CT", absence: "V" };
const TYPE_LABEL: Record<CalendarEntry["type"], string> = { leave: "Nghỉ", business_trip: "Công tác", absence: "Vắng mặt" };

function shiftMonth(month: string, delta: number) {
  const [year, value] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, value - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function cellTitle(entries: CalendarEntry[]) {
  return entries
    .map((entry) => `${entry.code} · ${entry.label} · ${entry.unit === "hour" ? `${entry.amount} giờ` : `${entry.amount} ngày`}${entry.status === "pending" ? " (chờ duyệt)" : ""}`)
    .join("\n");
}

function LeaveCalendarMonth({ calendar }: { calendar: LeaveCalendar }) {
  const byDate = new Map<string, Array<{ name: string; entry: CalendarEntry }>>();
  for (const person of calendar.people) {
    for (const entry of person.entries) {
      const items = byDate.get(entry.date) ?? [];
      items.push({ name: person.employee.fullName, entry });
      byDate.set(entry.date, items);
    }
  }
  const leading = (calendar.days[0]?.weekday ?? 1) - 1;
  const slots = Array.from({ length: Math.ceil((leading + calendar.days.length) / 7) * 7 },
    (_, index) => calendar.days[index - leading]);

  return (
    <div className="leave-month-scroll" role="region" aria-label="Lịch theo tháng" tabIndex={0}>
      <table className="leave-month-table">
        <thead>
          <tr>{WEEKDAY.slice(1).map((day) => <th scope="col" key={day}>{day}</th>)}</tr>
        </thead>
        <tbody>
          {Array.from({ length: slots.length / 7 }, (_, row) => (
            <tr key={row}>
              {slots.slice(row * 7, row * 7 + 7).map((day, column) => day ? (
                <td key={day.date} className={day.weekday >= 6 ? "is-off" : undefined}>
                  <time dateTime={day.date}>{Number(day.date.slice(8))}</time>
                  {day.holiday ? <span className="leave-month-holiday">{day.holiday.name}</span> : null}
                  <ul>
                    {byDate.get(day.date)?.map(({ name, entry }, index) => (
                      <li key={`${entry.requestId}-${index}`}>
                        <Link
                          href={`/user/requests/detail?id=${entry.requestId}` as Route}
                          className={`leave-calendar-cell is-${entry.type}${entry.status === "pending" ? " is-pending" : ""}`}
                          title={cellTitle([entry])}
                        >
                          {TYPE_LABEL[entry.type]} · {name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </td>
              ) : <td key={column} className="is-off" />)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// LV-25: who is away in the department over the month. P = leave, CT = business trip, V = time out;
// a dashed cell is still waiting for approval. The cell opens the request (its own page checks access).
export function LeaveCalendarBoard({ calendar, loadError, moduleTabs, view }: { calendar: LeaveCalendar | null; loadError?: string; moduleTabs?: ReactNode; view: "month" | "people" }) {
  const router = useRouter();
  const link = (month: string, departmentId: string, nextView = view) =>
    `/user/requests/calendar?${new URLSearchParams({ month, departmentId, view: nextView })}` as Route;

  return (
    <main className="requests-board-page leave-calendar-page" aria-label="Lịch nghỉ phòng ban">
      {moduleTabs}
      {calendar ? (
        <header className="requests-toolbar">
          <div className="requests-toolbar-left">
            <Link href={link(shiftMonth(calendar.month, -1), calendar.department.id)} aria-label="Tháng trước">
              ‹
            </Link>
            <strong>
              Tháng {calendar.month.slice(5)}/{calendar.month.slice(0, 4)}
            </strong>
            <Link href={link(shiftMonth(calendar.month, 1), calendar.department.id)} aria-label="Tháng sau">
              ›
            </Link>
          </div>
          <div className="requests-toolbar-right">
            <select className="leave-control" value={view} onChange={(event) => router.push(link(calendar.month, calendar.department.id, event.target.value === "people" ? "people" : "month"))} aria-label="Chế độ xem lịch">
              <option value="month">Xem theo tháng</option>
              <option value="people">Xem theo nhân viên</option>
            </select>
            {calendar.departments.length > 1 ? (
              <select className="leave-control" value={calendar.department.id} onChange={(event) => router.push(link(calendar.month, event.target.value))} aria-label="Phòng ban">
                {calendar.departments.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </select>
            ) : (
              <strong>{calendar.department.name}</strong>
            )}
          </div>
        </header>
      ) : null}

      {loadError ? <p role="alert">{loadError}</p> : null}

      {calendar && view === "month" ? <LeaveCalendarMonth calendar={calendar} /> : null}

      {calendar && view === "people" ? (
        <>
          <p className="leave-type-hint leave-calendar-legend">
            <span className="leave-calendar-cell is-leave">P</span> nghỉ · <span className="leave-calendar-cell is-business_trip">CT</span> công tác · <span className="leave-calendar-cell is-absence">V</span> vắng mặt trong giờ ·{" "}
            <span className="leave-calendar-cell is-leave is-pending">P</span> đang chờ duyệt
          </p>
          <div className="leave-calendar-scroll" role="region" aria-label="Bảng lịch nghỉ" tabIndex={0}>
            <table className="leave-calendar-table">
              <thead>
                <tr>
                  <th scope="col" className="leave-calendar-person">
                    Nhân viên
                  </th>
                  {calendar.days.map((day) => (
                    <th
                      scope="col"
                      key={day.date}
                      className={day.weekday >= 6 || (day.holiday && day.holiday.type !== "compensatory_workday") ? "is-off" : undefined}
                      title={day.holiday?.name}
                    >
                      <span>{day.date.slice(8)}</span>
                      <small>{WEEKDAY[day.weekday]}</small>
                    </th>
                  ))}
                  <th scope="col">Nghỉ</th>
                  <th scope="col">Công tác</th>
                </tr>
              </thead>
              <tbody>
                {calendar.people.length === 0 ? (
                  <tr>
                    <td colSpan={calendar.days.length + 3}>Phòng ban chưa có nhân viên.</td>
                  </tr>
                ) : null}
                {calendar.people.map((row) => {
                  const byDate = new Map<string, CalendarEntry[]>();
                  for (const entry of row.entries) byDate.set(entry.date, [...(byDate.get(entry.date) ?? []), entry]);
                  return (
                    <tr key={row.employee.id}>
                      <th scope="row" className="leave-calendar-person">
                        {row.employee.fullName}
                        <small>{row.employee.title}</small>
                      </th>
                      {calendar.days.map((day) => {
                        const entries = byDate.get(day.date) ?? [];
                        const first = entries[0];
                        const off = day.weekday >= 6 || (day.holiday && day.holiday.type !== "compensatory_workday");
                        return (
                          <td key={day.date} className={off ? "is-off" : undefined}>
                            {first ? (
                              <Link
                                className={`leave-calendar-cell is-${first.type}${entries.every((entry) => entry.status === "pending") ? " is-pending" : ""}`}
                                href={`/user/requests/detail?id=${first.requestId}` as Route}
                                title={cellTitle(entries)}
                                aria-label={`${row.employee.fullName}, ${day.date}: ${entries.map((entry) => `${TYPE_LABEL[entry.type]} ${entry.label}`).join(", ")}`}
                              >
                                {SYMBOL[first.type]}
                                {first.type !== "absence" && first.amount < 1 ? <sub>½</sub> : null}
                              </Link>
                            ) : null}
                          </td>
                        );
                      })}
                      <td className="leave-calendar-total">{row.totals.leaveDays || ""}</td>
                      <td className="leave-calendar-total">{row.totals.tripDays || ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </main>
  );
}
