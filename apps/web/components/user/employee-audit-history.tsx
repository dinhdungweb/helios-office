import css from "./profile-detail.module.css";
import Link from "next/link";
import { CaretLeft, CaretRight } from "@/lib/icons";
import type { EmployeeAuditResult } from "@/lib/employee-audit-api";

const formatTime = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit",
  minute: "2-digit",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Asia/Ho_Chi_Minh",
});

function formatValue(value: string | null) {
  const date = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return date ? `${date[3]}/${date[2]}/${date[1]}` : (value ?? "—");
}

export function EmployeeAuditHistory({
  employeeId,
  name,
  returnTab,
  result,
}: {
  employeeId: string;
  name: string;
  returnTab?: string;
  result: EmployeeAuditResult;
}) {
  if (!result.ok)
    return (
      <p className="account-api-banner" role="alert">
        {result.error}
      </p>
    );
  const { items, page, pageCount, total, limit } = result.data;
  if (total === 0) return <p className="account-empty-state">Chưa có thay đổi nào được ghi nhận.</p>;

  const pageHref = (number: number) => {
    const params = new URLSearchParams({ customMenu: "employee-profile", employeeId, tab: "audit" });
    if (returnTab) params.set("returnTab", returnTab);
    if (number > 1) params.set("auditPage", String(number));
    return `/user?${params}` as const;
  };
  const start = (page - 1) * limit + 1;

  return (
    <>
      <p className={css.empty}>{name}</p>
      <ol className={css.activity}>
        {items.map((entry) => (
          <li key={entry.id}>
            <strong>{entry.actorName ?? "Không ghi nhận"}</strong> · {entry.label}
            <time dateTime={entry.createdAt}>{formatTime.format(new Date(entry.createdAt))}</time>
            {entry.updatedFields.length ? (
              <div className="employee-audit-fields">{entry.updatedFields.join(", ")}</div>
            ) : null}
            {entry.changes.length ? (
              <details className="audit-log-details employee-audit-details">
                <summary
                  aria-label={`Xem thay đổi của bản ghi lúc ${formatTime.format(new Date(entry.createdAt))}`}
                >
                  Xem thay đổi
                </summary>
                <dl className="employee-audit-changes">
                  {entry.changes.map((change) => (
                    <div key={change.label}>
                      <dt>{change.label}</dt>
                      <dd>
                        <span>
                          <span className="sr-only">Trước </span>
                          {formatValue(change.before)}
                        </span>
                        <span aria-hidden="true"> → </span>
                        <strong>
                          <span className="sr-only">Sau </span>
                          {formatValue(change.after)}
                        </strong>
                      </dd>
                    </div>
                  ))}
                </dl>
              </details>
            ) : null}
          </li>
        ))}
      </ol>
      <nav className="employee-audit-pagination" aria-label="Phân trang lịch sử thay đổi">
        <span>
          Hiển thị {start} - {start + items.length - 1} / {total} bản ghi
        </span>
        {page > 1 ? (
          <Link className="icon-button" href={pageHref(page - 1)} aria-label="Trang trước">
            <CaretLeft size={16} aria-hidden="true" />
          </Link>
        ) : null}
        {page < pageCount ? (
          <Link className="icon-button" href={pageHref(page + 1)} aria-label="Trang sau">
            <CaretRight size={16} aria-hidden="true" />
          </Link>
        ) : null}
      </nav>
    </>
  );
}
