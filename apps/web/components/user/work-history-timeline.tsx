import { formatDay } from "@/lib/employee-records";
import { ArrowSquareOut, Clock } from "@/lib/icons";
import { WORK_HISTORY_KIND_LABEL, workHistorySourceHref, type Ref, type WorkHistoryEntry } from "@/lib/work-history";

// HR-18 (Phase 4 task 7): "Quá trình làm việc" from the recorded work history, newest first, like
// 1Office's work process panel (title and badge, then what changed and where it came from).

const TERMS: [key: string, label: string][] = [
  ["department", "Phòng ban"],
  ["position", "Vị trí"],
  ["jobTitle", "Chức vụ"],
  ["manager", "Quản lý"]
];

const nameOf = (value: unknown) => (value && typeof value === "object" && "name" in value ? ((value as Ref)?.name ?? null) : null);

function changes(entry: WorkHistoryEntry) {
  const lines: string[] = [];
  for (const [key, label] of TERMS) {
    const before = nameOf(entry.before?.[key]);
    const after = nameOf(entry.after?.[key]);
    if (entry.before && before !== after && (before || after)) lines.push(`${label}: ${before ?? "—"} → ${after ?? "—"}`);
    else if (!entry.before && after && entry.kind !== "contract") lines.push(`${label}: ${after}`);
  }
  const contract = entry.after?.contract ?? entry.before?.contract;
  if (contract && typeof contract === "object") {
    const value = contract as { code?: string | null; type?: string | null };
    lines.push([value.code, value.type].filter(Boolean).join(" • "));
  }
  const components = entry.after?.components;
  if (Array.isArray(components) && components.length) lines.push(`Khoản: ${components.join(", ")}`);
  return lines;
}

export function WorkHistoryTimeline({ entries, error }: { entries: WorkHistoryEntry[]; error?: string }) {
  if (error) return <p className="account-dialog-error salary-history-message" role="alert">{error}</p>;
  if (!entries.length) return <p className="salary-history-message">Chưa có quá trình công tác.</p>;
  return (
    <div className="profile-work-timeline">
      {entries.map((entry) => {
        const href = workHistorySourceHref(entry);
        const department = nameOf(entry.after?.department) ?? nameOf(entry.before?.department);
        return (
          <div className="profile-work-node" key={entry.id}>
            <span className="profile-work-dot">
              <Clock size={15} weight="duotone" aria-hidden="true" />
            </span>
            <div className="profile-work-content">
              <header>
                <h3>{entry.title}</h3>
                <span className={`work-history-badge is-${entry.kind}`}>{entry.id.startsWith("import-") ? "Hồ sơ nhập" : WORK_HISTORY_KIND_LABEL[entry.kind]}</span>
              </header>
              <article className="profile-work-card">
                <div>
                  <h4>
                    {href ? (
                      <a href={href}>
                        {entry.sourceType === "decision" ? "Xem quyết định" : "Xem hợp đồng"}
                        <ArrowSquareOut size={15} weight="duotone" aria-hidden="true" />
                      </a>
                    ) : entry.id.startsWith("import-") ? "Nhập từ hồ sơ nhân sự" : entry.sourceType === "manual" ? (
                      "Cập nhật hồ sơ thủ công"
                    ) : (
                      "Cập nhật từ hồ sơ"
                    )}
                  </h4>
                  <time dateTime={entry.effectiveDate}>{formatDay(entry.effectiveDate)}</time>
                </div>
                {changes(entry).map((line) => (
                  <p key={line}>{line}</p>
                ))}
                {entry.note ? <p className="work-history-note">{entry.note}</p> : null}
                {department ? <p className="profile-breadcrumb">Helios › {department}</p> : null}
              </article>
            </div>
          </div>
        );
      })}
    </div>
  );
}
