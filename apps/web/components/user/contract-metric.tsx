"use client";

import { useState } from "react";
import { X, User } from "@/lib/icons";
import { metricNames, metricKeys } from "@/lib/contract-preferences";
import type { ContractMetrics } from "@/lib/contract-actions";
import s from "./contract-metric.module.css";

export type MetricConfig = { label: string; description: string; color: string; kind: "bar" | "pie" | "number" };
const colors = ["#297aff", "#ff5353", "#15bb83", "#f8af31", "#865de7", "#12adc5"];
const filters: Record<string, string> = {
  signed: "Ngày ký trong Tháng hiện tại",
  expiring: "Hợp đồng còn hiệu lực hết hạn trong 45 ngày tới",
  joined: "Ngày vào làm trong Tháng hiện tại",
  left: "Ngày nghỉ việc trong Tháng hiện tại",
  decisions: "Ngày quyết định trong Tháng hiện tại · Đã duyệt",
  types: "Hợp đồng đang hiệu lực",
  total: "Tất cả nhân sự trong phạm vi được xem"
};
const defaultKind = (id: string) => (metricKeys.indexOf(id) >= 6 ? "number" : id === "gender" ? "pie" : "bar");
export function Preview({ id }: { id: string }) {
  const kind = defaultKind(id);
  return (
    <span className={s.sample} aria-hidden="true">
      {kind === "number" ? (
        <User size={34} color={colors[metricKeys.indexOf(id) % 4]} />
      ) : kind === "pie" ? (
        <i className={s.pie} />
      ) : (
        [42, 64, 51, 30, 57].map((height, i) => <i key={i} style={{ height, background: colors[i] }} />)
      )}
    </span>
  );
}

export function ContractMetric({ id, config, data }: { id: string; config?: MetricConfig; data?: ContractMetrics | null }) {
  const value = data?.[id];
  const chart = typeof value === "object" ? Object.entries(value).sort((a, b) => b[1] - a[1]) : [];
  const total = typeof value === "number" ? value : chart.reduce((n, [, v]) => n + v, 0);
  const kind = config?.kind ?? defaultKind(id);
  const color = config?.color ?? colors[0];
  const slices = chart.map(([, count], i) => {
    const from = chart.slice(0, i).reduce((sum, [, n]) => sum + n, 0);
    return (i ? colors[i % colors.length] : color) + " " + (100 * from) / total + "% " + (100 * (from + count)) / total + "%";
  });
  return (
    <section className={s.card} title={filters[id] ?? "Nhân sự đang làm việc"}>
      <strong>{config?.label || metricNames[id]}</strong>
      {config?.description && <small>{config.description}</small>}
      {value === undefined ? (
        <span role="status">
          {data === undefined
            ? "Đang tải…"
            : data === null
              ? "Không tải được dữ liệu"
              : id.startsWith("insurance")
                ? "Chưa kết nối dữ liệu bảo hiểm"
                : "Không có quyền xem"}
        </span>
      ) : kind === "number" ? (
        <div className={s.count} style={{ color }}>
          <User size={30} />
          {total.toLocaleString("en-US")}
        </div>
      ) : !total ? (
        <span>Không có dữ liệu</span>
      ) : (
        <>
          {kind === "pie" && <div className={s.pie} style={{ background: "conic-gradient(" + slices.join(",") + ")" }} />}
          <div className={s.chart}>
            {chart.map(([name, count], i) => (
              <div key={name}>
                <span title={name}>{name}</span>
                <i
                  style={{
                    background: i ? colors[i % colors.length] : color,
                    width: kind === "pie" ? "10px" : (100 * count) / chart[0][1] + "%"
                  }}
                />
                <b>{count}</b>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

export function MetricSettings({
  id,
  config,
  save,
  close
}: {
  id: string;
  config?: MetricConfig;
  save: (value: MetricConfig) => void;
  close: () => void;
}) {
  const [tab, select] = useState(0);
  const [value, set] = useState<MetricConfig>(
    config ?? { label: metricNames[id], description: "", color: colors[0], kind: defaultKind(id) }
  );
  const source = ["types", "signed", "expiring"].includes(id)
    ? "Hợp đồng lao động"
    : id === "decisions"
      ? "Quyết định"
      : id.startsWith("insurance")
        ? "Bảo hiểm"
        : "Nhân sự";
  return (
    <section className={s.settings} role="dialog" aria-label="Thống kê số liệu">
      <header>
        Thống kê số liệu
        <button type="button" aria-label="Đóng" onClick={close}>
          <X size={16} />
        </button>
      </header>
      <nav>
        {["Dữ Liệu", "Giao Diện", "Nguồn Dữ Liệu"].map((label, i) => (
          <button type="button" aria-pressed={tab === i} key={i} onClick={() => select(i)}>
            {label}
          </button>
        ))}
      </nav>
      {!tab && (
        <>
          <label>
            Nhãn
            <input maxLength={120} value={value.label} onChange={(e) => set({ ...value, label: e.target.value })} />
          </label>
          <label>
            Mô tả
            <textarea maxLength={240} value={value.description} onChange={(e) => set({ ...value, description: e.target.value })} />
          </label>
          <strong>Bộ lọc dữ liệu</strong>
        </>
      )}
      {tab !== 1 ? (
        <dl>
          <dt>Đối tượng</dt>
          <dd>{source}</dd>
          <dt>Điều kiện lọc</dt>
          <dd>{id.startsWith("insurance") ? "Chưa kết nối" : (filters[id] ?? "Nhân sự đang làm việc")}</dd>
          <dt>Cách thống kê</dt>
          <dd>Đếm số bản ghi</dd>
        </dl>
      ) : (
        <>
          <label>
            Màu sắc
            <input type="color" value={value.color} onChange={(e) => set({ ...value, color: e.target.value })} />
          </label>
          {defaultKind(id) !== "number" && (
            <label>
              Kiểu hiển thị
              <select value={value.kind} onChange={(e) => set({ ...value, kind: e.target.value as MetricConfig["kind"] })}>
                <option value="bar">Biểu đồ cột</option>
                <option value="pie">Biểu đồ tròn</option>
                <option value="number">Số liệu</option>
              </select>
            </label>
          )}
        </>
      )}
      <button type="button" disabled={!value.label.trim()} onClick={() => save(value)}>
        CẬP NHẬT
      </button>
    </section>
  );
}
