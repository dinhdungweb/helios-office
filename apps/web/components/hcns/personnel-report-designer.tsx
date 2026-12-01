"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PersonnelReport } from "@/components/hcns/personnel-report";
import { IconButton } from "@/components/ui/primitives";
import { CaretDown, CaretUp, Plus } from "@/lib/icons";
import { defaultWidgets, reportPreferenceScope, reportWidgetKeys, widgetLabels, type ReportTab, type WidgetKey } from "@/lib/personnel-board-config";
import type { PersonnelBoardData } from "@/lib/personnel-board-data";

export function PersonnelReportDesigner({ tab, href, data }: { tab: ReportTab; href: Route; data: PersonnelBoardData }) {
  const router = useRouter();
  const [draft, setDraft] = useState(data.widgets);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function moveWidget(index: number, offset: number) {
    const adjacent = index + offset;
    if (adjacent < 0 || adjacent >= draft.length) return;
    const next = [...draft];
    [next[index], next[adjacent]] = [next[adjacent], next[index]];
    setDraft(next);
  }

  async function saveLayout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/user-preferences/${reportPreferenceScope(tab)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: { widgets: draft } })
      });
      if (!response.ok) throw new Error();
      router.push(href);
      router.refresh();
    } catch {
      setError("Không lưu được bố cục. Vui lòng thử lại.");
      setSaving(false);
    }
  }

  return (
    <div className="personnel-report-design">
      <PersonnelReport data={{ ...data, widgets: draft }} summary={tab === "summary"} />
      <aside className="user-panel personnel-widget-panel" aria-labelledby="personnel-widget-heading">
        <header className="user-panel-header">
          <h2 id="personnel-widget-heading"><Plus size={17} aria-hidden="true" /> Widget</h2>
        </header>
        <form onSubmit={saveLayout} className="personnel-report-dialog">
          <label className="account-dialog-field">
            <span>Thêm widget</span>
            <select className="form-select" value="" disabled={saving || draft.length === reportWidgetKeys.length}
              onChange={(event) => {
                const key = event.currentTarget.value as WidgetKey;
                if (reportWidgetKeys.includes(key) && !draft.includes(key)) setDraft([...draft, key]);
              }}>
              <option value="">Chọn chỉ số hoặc biểu đồ</option>
              {reportWidgetKeys.filter((key) => !draft.includes(key)).map((key) => <option key={key} value={key}>{widgetLabels[key]}</option>)}
            </select>
          </label>
          <ul className="personnel-widget-editor">
            {draft.map((key, index) => (
              <li key={key}>
                <span>{widgetLabels[key]}</span>
                <IconButton label={`Đưa ${widgetLabels[key]} lên`} disabled={saving || index === 0} onClick={() => moveWidget(index, -1)}><CaretUp size={16} /></IconButton>
                <IconButton label={`Đưa ${widgetLabels[key]} xuống`} disabled={saving || index === draft.length - 1} onClick={() => moveWidget(index, 1)}><CaretDown size={16} /></IconButton>
                <button className="secondary-button" type="button" disabled={saving}
                  onClick={() => setDraft(draft.filter((widget) => widget !== key))}>Gỡ<span className="sr-only"> {widgetLabels[key]}</span></button>
              </li>
            ))}
          </ul>
          {error && <p role="alert">{error}</p>}
          <div className="account-dialog-actions">
            <button className="secondary-button" type="button" disabled={saving} onClick={() => setDraft([...defaultWidgets[tab]])}>Mặc định</button>
            {saving ? <span role="status">Đang lưu…</span> : <Link href={href} className="secondary-button">Hủy bỏ</Link>}
            <button className="primary-button" type="submit" disabled={saving}>Lưu bố cục</button>
          </div>
        </form>
      </aside>
    </div>
  );
}
