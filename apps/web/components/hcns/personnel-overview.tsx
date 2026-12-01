"use client";

import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { IconButton } from "@/components/ui/primitives";
import { Briefcase, CaretDown, CaretRight, ClipboardText, GearSix, IdentificationBadge, Minus, Plus } from "@/lib/icons";

const modules = {
  profiles: { label: "Hồ sơ nhân sự", href: "/apps/personnel-profile-profile" },
  contracts: { label: "Hợp đồng", href: "/apps/personnel-contract-contract" },
  attendance: { label: "Chấm công", href: "/user/attendance" },
  payroll: { label: "Bảng lương", href: "/user?customMenu=user-board-salary" },
  decisions: { label: "Quyết định", href: "/apps/personnel-decision" },
  benefits: { label: "Bảo hiểm và phúc lợi", href: "/apps/personnel/board?tab=ds-stream&section=benefits" }
} as const;

const sections = [
  {
    key: "profile", label: "Hồ sơ nhân sự", module: "profiles", intake: "Tạo hồ sơ nhân sự",
    settings: ["Mã hồ sơ", "Quyền xem và sửa thông tin"],
    inputs: ["Tạo mới", "Import", "Cập nhật hồ sơ"],
    tasks: ["Cập nhật vị trí và phòng ban", "Tạo tài khoản"],
    records: ["Sơ yếu lý lịch", "Quá trình làm việc", "Quá trình học tập", "Lịch sử lương"],
    related: ["contracts", "benefits", "attendance", "payroll"]
  },
  {
    key: "benefits", label: "Bảo hiểm và phúc lợi", module: "profiles", intake: "Ghi nhận chế độ",
    settings: ["Danh mục phúc lợi", "Gói phúc lợi"], inputs: ["Ghi nhận tham gia", "Áp dụng phúc lợi"],
    tasks: ["Điều chỉnh chế độ", "Theo dõi khoản hưởng"],
    records: ["Bảo hiểm xã hội", "Phúc lợi nhân sự"], related: ["profiles", "contracts", "payroll"]
  },
  {
    key: "contracts", label: "Hợp đồng lao động", module: "contracts", intake: "Lập hợp đồng",
    settings: ["Loại hợp đồng", "Biểu mẫu hợp đồng"], inputs: ["Tạo hợp đồng", "Lập phụ lục"],
    tasks: ["Gia hạn", "Theo dõi hợp đồng hết hạn"],
    records: ["Thông tin hợp đồng", "Phụ lục", "Thời hạn hợp đồng"], related: ["profiles", "benefits", "payroll"]
  },
  {
    key: "decisions", label: "Quyết định", module: "decisions", intake: "Lập và duyệt quyết định",
    settings: ["Loại quyết định", "Quy trình phê duyệt"], inputs: ["Tạo quyết định", "Trình duyệt"],
    tasks: ["Theo dõi trạng thái", "Áp dụng quyết định"],
    records: ["Điều chuyển", "Bổ nhiệm", "Thay đổi thông tin công tác"], related: ["profiles", "contracts", "attendance"]
  }
] as const;

function ItemList({ items }: { items: readonly string[] }) {
  return <ul>{items.map((label) => <li key={label}>{label}</li>)}</ul>;
}

export function PersonnelOverview({ section, canManage, isAdmin }: { section?: string; canManage: boolean; isAdmin: boolean }) {
  const current = sections.find(({ key }) => key === section) ?? sections[0];
  const [zoom, setZoom] = useState(100);

  return (
    <main className="personnel-overview">
      <div className="personnel-overview-heading">
        <nav className="personnel-overview-tabs" aria-label="Nghiệp vụ nhân sự">
          {sections.map(({ key, label }) => (
            <Link key={key} href={`/apps/personnel/board?tab=ds-stream&section=${key}` as Route}
              aria-current={current.key === key ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
        <div className="personnel-overview-tools" aria-label="Thu phóng sơ đồ">
          <button className="secondary-button" type="button" aria-label="Đặt lại thu phóng" onClick={() => setZoom(100)}>{zoom}%</button>
          <IconButton label="Phóng to sơ đồ" disabled={zoom >= 140} onClick={() => setZoom(zoom + 10)}><Plus size={16} /></IconButton>
          <IconButton label="Thu nhỏ sơ đồ" disabled={zoom <= 70} onClick={() => setZoom(zoom - 10)}><Minus size={16} /></IconButton>
        </div>
      </div>
      <header className="personnel-overview-description">
        <h2>{current.label}</h2>
        {current.key === "profile" && <p>Hồ sơ lưu thông tin nhân sự trong suốt quá trình làm việc và cung cấp dữ liệu cho các phân hệ liên quan.</p>}
      </header>
      <div className="personnel-overview-canvas" tabIndex={0} aria-label="Sơ đồ nghiệp vụ có thể cuộn">
        <div className="personnel-overview-flow" style={{ zoom: zoom / 100 }}>
          <div className="personnel-overview-stages">
            <section className="user-panel">
              <h3><GearSix size={21} aria-hidden="true" />Cài đặt {current.label.toLocaleLowerCase("vi")}</h3>
              <ItemList items={current.settings} />
              {isAdmin && current.key === "profile" && <Link href="/admin/settings/job-positions">Cài đặt vị trí</Link>}
            </section>
            <CaretDown size={22} className="personnel-overview-stage-arrow" aria-hidden="true" />
            <section className="user-panel">
              <h3><ClipboardText size={21} aria-hidden="true" />{current.intake}</h3>
              <ItemList items={current.inputs} />
              {canManage && current.key === "profile"
                ? <Link href="/apps/personnel-profile-profile/add">Tạo mới</Link>
                : <Link href={modules[current.module].href}>Mở {modules[current.module].label.toLocaleLowerCase("vi")}</Link>}
            </section>
            <CaretDown size={22} className="personnel-overview-stage-arrow" aria-hidden="true" />
            <section className="user-panel">
              <h3><Briefcase size={21} aria-hidden="true" />Tác vụ</h3>
              <ItemList items={current.tasks} />
            </section>
          </div>
          <div className="personnel-overview-connection"><span>Cập nhật</span><CaretRight aria-hidden="true" /></div>
          <section className="user-panel personnel-overview-records">
            <h3><IdentificationBadge size={22} aria-hidden="true" />{current.label}</h3>
            <ItemList items={current.records} />
          </section>
          <div className="personnel-overview-connection"><span>Đồng bộ dữ liệu</span><CaretRight aria-hidden="true" /></div>
          <section className="personnel-overview-related">
            <h3>Phân hệ liên quan</h3>
            <ul>{current.related.map((key) => <li key={key}><Link href={modules[key].href}>{modules[key].label}</Link></li>)}</ul>
          </section>
        </div>
      </div>
    </main>
  );
}
