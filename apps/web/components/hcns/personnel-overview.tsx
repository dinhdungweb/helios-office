import type { Route } from "next";
import Link from "next/link";
import { CaretRight, GearSix, IdentificationBadge, ClipboardText } from "@/lib/icons";

const sections = [
  {
    key: "profile", label: "Hồ sơ nhân sự", href: "/apps/personnel-profile-profile", intake: "Tiếp nhận nhân sự",
    records: ["Sơ yếu lý lịch", "Quá trình làm việc", "Quá trình học tập"], related: ["Hợp đồng", "Chấm công", "Bảng lương"]
  },
  {
    key: "benefits", label: "Bảo hiểm và phúc lợi", href: "/apps/personnel-profile-profile", intake: "Ghi nhận chế độ",
    records: ["Bảo hiểm xã hội", "Phúc lợi nhân sự"], related: ["Hồ sơ nhân sự", "Hợp đồng", "Bảng lương"]
  },
  {
    key: "contracts", label: "Hợp đồng lao động", href: "/apps/personnel-contract-contract", intake: "Lập hợp đồng",
    records: ["Loại hợp đồng", "Phụ lục", "Thời hạn hợp đồng"], related: ["Hồ sơ nhân sự", "Bảo hiểm", "Bảng lương"]
  },
  {
    key: "decisions", label: "Quyết định", href: "/apps/personnel-decision", intake: "Lập và duyệt quyết định",
    records: ["Điều chuyển", "Bổ nhiệm", "Thay đổi thông tin công tác"], related: ["Hồ sơ nhân sự", "Hợp đồng", "Chấm công"]
  }
] as const;

export function PersonnelOverview({ section }: { section?: string }) {
  const current = sections.find(({ key }) => key === section) ?? sections[0];
  return (
    <main className="personnel-overview">
      <nav className="personnel-overview-tabs" aria-label="Nghiệp vụ nhân sự">
        {sections.map(({ key, label }) => (
          <Link key={key} href={`/apps/personnel/board?tab=ds-stream&section=${key}` as Route}
            aria-current={current.key === key ? "page" : undefined}>{label}</Link>
        ))}
      </nav>
      <h2>{current.label}</h2>
      <div className="personnel-overview-flow">
        <section className="user-panel">
          <h3><ClipboardText size={20} aria-hidden="true" />{current.intake}</h3>
          <Link href={current.href}>Mở danh sách</Link>
        </section>
        <CaretRight className="personnel-overview-arrow" aria-hidden="true" />
        <section className="user-panel personnel-overview-records">
          <h3><IdentificationBadge size={20} aria-hidden="true" />{current.label}</h3>
          <ul>{current.records.map((label) => <li key={label}>{label}</li>)}</ul>
        </section>
        <CaretRight className="personnel-overview-arrow" aria-hidden="true" />
        <section className="user-panel">
          <h3><GearSix size={20} aria-hidden="true" />Phân hệ liên quan</h3>
          <ul>{current.related.map((label) => <li key={label}>{label}</li>)}</ul>
        </section>
      </div>
    </main>
  );
}
