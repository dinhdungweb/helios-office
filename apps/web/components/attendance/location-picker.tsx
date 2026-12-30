"use client";

import { useEffect, useState } from "react";
import { AssignmentMultiSelect } from "@/components/hcns/assignment-multi-select";
import { gpsOptionsAction, locationTargetsAction } from "@/lib/attendance-location-actions";
import type { LocationTargets } from "@/lib/attendance-location-api";

type Audience = { employeeIds: string[]; departmentIds: string[] };

export function LocationPicker({
  label,
  targets,
  value,
  onChange,
  departmentsOnly = false
}: {
  label: string;
  targets: LocationTargets;
  value: Audience;
  onChange: (next: Audience) => void;
  departmentsOnly?: boolean;
}) {
  const options = [
    ...targets.departments.map((d) => ({ value: "d:" + d.id, label: d.name, description: "Phòng ban · " + d.code })),
    ...(departmentsOnly
      ? []
      : targets.employees.map((e) => ({ value: "e:" + e.id, label: e.name, description: "Nhân sự · " + e.code })))
  ];
  const selected = [...value.departmentIds.map((id) => "d:" + id), ...value.employeeIds.map((id) => "e:" + id)];
  for (const id of selected)
    if (!options.some((opt) => opt.value === id)) options.push({ value: id, label: "Đã lưu ngoài danh sách", description: "" });
  return (
    <AssignmentMultiSelect
      label={label}
      placeholder={departmentsOnly ? "Chọn đối tượng" : "Tìm kiếm"}
      options={options}
      value={selected}
      onChange={(next) =>
        onChange({
          employeeIds: next.filter((s) => s.startsWith("e:")).map((s) => s.slice(2)),
          departmentIds: next.filter((s) => s.startsWith("d:")).map((s) => s.slice(2))
        })
      }
    />
  );
}

export function GpsExceptions(props: { value: Audience; onChange: (next: Audience) => void }) {
  const [targets, setTargets] = useState<LocationTargets>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    void locationTargetsAction()
      .then((data) => {
        if (alive) setTargets(data);
      })
      .catch(() => {
        if (alive) setError(true);
      });
    return () => {
      alive = false;
    };
  }, []);
  return (
    <div style={{ minWidth: 0, width: "100%", maxWidth: 520 }}>
      {targets ? (
        <LocationPicker label="Danh sách nhân sự không cần xác thực thiết bị" targets={targets} {...props} />
      ) : error ? (
        "Không tải được danh sách. Các ngoại lệ đã lưu được giữ nguyên."
      ) : (
        "Đang tải…"
      )}
    </div>
  );
}

export function ProfileGpsField({ initial = "" }: { initial?: string }) {
  const [ids, setIds] = useState(() =>
    initial
      .split(/[,;|]/)
      .map((s) => s.trim())
      .filter((x) => x && x !== "none")
  );
  const [items, setItems] = useState<{ id: string; name: string; code: string | null }[]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    void gpsOptionsAction()
      .then((list) => {
        if (alive) setItems(list);
      })
      .catch(() => {
        if (alive) setError(true);
      });
    return () => {
      alive = false;
    };
  }, []);
  const options = (items ?? []).map((site) => ({ value: site.id, label: site.name, description: site.code ?? "" }));
  for (const id of ids)
    if (!options.some((opt) => opt.value === id)) options.push({ value: id, label: "Địa điểm đã lưu", description: "" });
  return (
    <div>
      <input type="hidden" value={items ? ids.join(",") : initial} name="gpsAttendanceLocation" />
      <AssignmentMultiSelect label="Địa điểm chấm công GPS" options={options} value={ids} disabled={!items} onChange={setIds} />
      {error ? <small role="alert">Không tải được địa điểm GPS. Giữ nguyên lựa chọn đã lưu.</small> : null}
    </div>
  );
}
