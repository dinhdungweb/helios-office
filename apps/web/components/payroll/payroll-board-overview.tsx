"use client";

import type { Route } from "next";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { FieldHint } from "@/components/ui/field-hint";
import { IconButton } from "@/components/ui/primitives";
import { CalendarBlank, ChartLineUp, ClipboardCheck, CurrencyDollar, Database, FitToScreen, FormulaRoot, IdentificationBadge, Money, PieChart, PlusCircle, Target, User, WarningCircle, ZoomIn, ZoomOut } from "@/lib/icons";
import { payrollCyclePath } from "@/lib/payroll-cycle";
import { payrollTemplatePath } from "@/lib/payroll-template";
import styles from "./payroll-board-overview.module.css";

type Item = [typeof User, string];

const sources: Item[] = [[CalendarBlank, "Chấm công"], [ChartLineUp, "KPI"], [Target, "Doanh số bán hàng"], [PieChart, "Doanh số sản phẩm"]];
const payrollParts: Item[] = [[WarningCircle, "Hệ thống"], [User, "Import"], [CalendarBlank, "Công thức"]];
const payslipParts: Item[] = [[WarningCircle, "Thông tin nhân sự"], [User, "Chấm công"], [CalendarBlank, "Lương ngày công, doanh số"],
  [FormulaRoot, "Giảm trừ bảo hiểm, thuế TNCN, phí công đoàn"], [Money, "Thu nhập được nhận"]];
const arrows = ["M197 29H307", "M197 79H307", "M197 129H307", "M197 179H307", "M559 110H675", "M831 219V275", "M747 303H465", "M917 303H1065", "M831 322V395", "M1220 270V186"];

function Items({ items }: { items: Item[] }) {
  return <ul>{items.map(([Icon, label]) => <li key={label}><Icon size={17} aria-hidden="true" />{label}</li>)}</ul>;
}

function Card({ area, icon: Icon, title, hint, owner, children }: { area: string; icon: typeof User; title: string; hint?: string; owner?: string; children: ReactNode }) {
  return <section className={styles.card} data-area={area}>
    <header><span><Icon size={26} aria-hidden="true" /></span><div>
      <h3>{title}{hint && <FieldHint label={title} text={hint} />}</h3>
      {owner && <p><User size={14} aria-hidden="true" />{owner}</p>}
    </div></header>
    {children}
  </section>;
}

export function PayrollBoardOverview({ canManage, personnelPath }: { canManage: boolean; personnelPath?: Route }) {
  const [zoom, setZoom] = useState(100);
  return <div className={styles.overview}>
    <div className={styles.tools}>
      <IconButton label="Vừa màn hình" onClick={() => setZoom(100)}><FitToScreen size={17} aria-hidden="true" /></IconButton>
      <IconButton label="Phóng to" disabled={zoom >= 150} onClick={() => setZoom(zoom + 10)}><ZoomIn size={17} aria-hidden="true" /></IconButton>
      <IconButton label="Thu nhỏ" disabled={zoom <= 50} onClick={() => setZoom(zoom - 10)}><ZoomOut size={17} aria-hidden="true" /></IconButton>
    </div>
    <div className={styles.viewport} tabIndex={0} role="region" aria-label="Sơ đồ tiền lương"><div className={styles.canvas} style={{ zoom: zoom / 100 }}>
      <div className={styles.intro}>
        <h2>Tiền lương</h2>
        <p>Cho phép doanh nghiệp có thể định nghĩa các bảng lương. Dữ liệu được liên kết từ các phân hệ khác hoặc import từ ngoài vào và được tùy biến dưới các công thức hàm như excel. Các bảng lương sau khi được chốt sẽ tự động tổng hợp lên một bảng Tổng hợp hệ thống coi đây là bảng lương duy nhất để làm cơ sở báo cáo các dữ liệu về lương.</p>
      </div>
      <div className={styles.flow}>
        <svg width="1372" height="600" aria-hidden="true">
          <defs><marker id="payroll-board-arrow" markerWidth="8" markerHeight="8" refX="2" refY="4" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#b5b9c0" /></marker></defs>
          {arrows.map((path) => <path key={path} d={path} fill="none" stroke="#b5b9c0" strokeWidth="1.5" markerEnd="url(#payroll-board-arrow)" />)}
        </svg>
        <ul className={styles.sources}>{sources.map(([Icon, label]) => <li key={label}><Icon size={17} aria-hidden="true" />{label}</li>)}</ul>
        <section className={styles.data}><div><Database size={40} aria-hidden="true" /><h3>Data system</h3><p>Đây là nơi lưu trữ tất cả các thông tin phục vụ cho việc tính lương</p></div></section>
        <Card area="create" icon={CurrencyDollar} title="Tạo bảng lương" owner="Quản lý"
          hint="Từ hệ thống data đã được lưu, Quản lý sẽ tạo các bảng lương khác nhau cho từng vị trí phòng ban. Các bảng lương này sau khi chốt sẽ tự động cập nhật lên bảng lương tổng hợp và gửi phiếu lương cho nhân sự">
          <Items items={payrollParts} />
          {canManage && <Link className={styles.create} href={`${payrollTemplatePath}?mode=new`}><PlusCircle size={17} aria-hidden="true" />Tạo bảng lương</Link>}
        </Card>
        <div className={styles.lock}><ClipboardCheck size={17} aria-hidden="true" />Chốt bảng lương</div>
        <Card area="payroll" icon={Money} title="Bảng lương" hint="Danh sách ghi lại các khoản khấu trừ và lương thực lĩnh nhân sự nhận từ doanh nghiệp.">
          <Link href={payrollCyclePath}>Xem bảng lương</Link>
        </Card>
        <Card area="profile" icon={IdentificationBadge} title="Hồ sơ nhân sự">
          {personnelPath ? <Link href={personnelPath}>Xem hồ sơ nhân sự</Link> : <span>Xem hồ sơ nhân sự</span>}
        </Card>
        <fieldset className={styles.personal}><legend>TRANG CÁ NHÂN</legend>
          <Card area="personal" icon={Money} title="Lương cá nhân" owner="Người lao động"><Link href="/user?customMenu=user-board-salary">Xem bảng lương</Link></Card>
        </fieldset>
        <Card area="payslip" icon={CurrencyDollar} title="Phiếu lương" owner="Quản lý">
          <Items items={payslipParts} />
          <Link href={payrollCyclePath}>Xem phiếu lương</Link>
        </Card>
        <em style={{ left: 532, top: 262 }}>Cập nhật lên bảng lương</em>
        <em style={{ left: 717, top: 346 }}>Cập nhật dữ liệu</em>
        <em style={{ left: 1236, top: 216 }}>Gửi phiếu lương</em>
      </div>
    </div></div>
  </div>;
}
