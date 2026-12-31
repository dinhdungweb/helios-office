"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ModalDialog } from "@/components/ui/primitives";
import { FormSelect } from "@/components/ui/form-controls";
import { LocationPicker } from "@/components/attendance/location-picker";
import { AttendanceLocationMap } from "@/components/admin/attendance-location-map";
import { PlusCircle, Target, GlobeHemisphereWest, HelpCircle, X } from "@/lib/icons";
import { saveLocationAction, type LocationPayload } from "@/lib/attendance-location-actions";
import type { AttendanceLocationData, AttendanceLocationRecord } from "@/lib/attendance-location-api";
import { addresses, ddnsLabel, parseAddresses, placeDraft, titles, type PlaceKind } from "@/lib/attendance-place-format";
import styles from "./shift-settings-board.module.css";
import s from "./attendance-places.module.css";

type Data = Extract<AttendanceLocationData, { source: "api" }>;
export type Editor = { mode: "new" | "clone" | "edit"; record?: AttendanceLocationRecord };
type Draft = { key: number; value: LocationPayload; address: string };

function draft(kind: PlaceKind, key: number, record?: AttendanceLocationRecord): Draft {
  const value = placeDraft(kind, record);
  return { key, value, address: addresses(value).join("; ") };
}

function PlaceLine({
  data,
  row,
  change,
  editing,
  remove,
  allowRemove
}: {
  data: Data;
  row: Draft;
  change: (next: Draft) => void;
  editing: boolean;
  remove: () => void;
  allowRemove: boolean;
}) {
  const p = row.value;
  const gps = p.type === "gps";
  const [map, setMap] = useState(false);
  const [locating, setLocating] = useState(false);
  const [hint, setHint] = useState("");
  const patch = (values: Partial<LocationPayload>) => change({ ...row, value: { ...p, ...values } });
  const pins = useMemo(
    () =>
      data.locations.flatMap((l) =>
        l.type === "gps" && l.latitude !== null && l.longitude !== null
          ? [
              {
                id: l.id,
                latitude: l.latitude,
                longitude: l.longitude,
                radiusMeters: l.radiusMeters,
                label: l.name,
                active: l.status === "active"
              }
            ]
          : []
      ),
    [data.locations]
  );
  const focus = useMemo(
    () =>
      p.latitude !== null && p.longitude !== null
        ? { latitude: p.latitude, longitude: p.longitude, radiusMeters: p.radiusMeters }
        : null,
    [p.latitude, p.longitude, p.radiusMeters]
  );
  const picked = useRef(patch);
  useEffect(() => {
    picked.current = patch;
  });
  const locate = () => {
    if (!navigator.geolocation) {
      setHint("Thiết bị không hỗ trợ định vị.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        picked.current({ latitude: +coords.latitude.toFixed(6), longitude: +coords.longitude.toFixed(6) });
        setLocating(false);
        setHint("");
      },
      () => {
        setHint("Không lấy được tọa độ. Hãy cho phép truy cập vị trí hoặc chọn trên bản đồ.");
        setLocating(false);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
    );
  };
  const input = (
    field: "name" | "code" | "longitude" | "latitude" | "radiusMeters" | "note" | "ssid",
    label: string,
    placeholder = label
  ) => {
    const numeric = ["longitude", "latitude", "radiusMeters"].includes(field);
    const required = field !== "note";
    return (
      <label key={field} className={s.field} data-name={field}>
        <span>
          {label}
          {required ? <b> *</b> : null}
        </span>
        <input
          aria-label={label}
          placeholder={placeholder}
          required={required}
          value={p[field] ?? ""}
          type={numeric ? "number" : "text"}
          step={field === "radiusMeters" ? 1 : "any"}
          min={field === "longitude" ? -180 : field === "latitude" ? -90 : field === "radiusMeters" ? 10 : undefined}
          max={field === "longitude" ? 180 : field === "latitude" ? 90 : field === "radiusMeters" ? 5000 : undefined}
          maxLength={field === "code" ? 30 : field === "ssid" ? 64 : field === "note" ? 500 : 120}
          onChange={(e) =>
            patch({ [field]: numeric ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value })
          }
        />
      </label>
    );
  };
  const code = input("code", gps ? "Mã địa điểm" : "Mã địa chỉ");
  const name = input("name", gps ? "Tên địa điểm" : "Địa điểm", gps ? "Tên địa điểm" : "Chọn địa điểm");
  const ssid = input("ssid", "Tên Wifi (SSID)");
  const note = input("note", "Ghi chú");
  const targets = (
    <div className={s.field} data-name="targets">
      <span>{gps ? "Đối tượng áp dụng" : "Phòng ban áp dụng"}</span>
      <LocationPicker
        targets={data.targets}
        departmentsOnly={!gps}
        label={gps ? "Đối tượng áp dụng" : "Phòng ban áp dụng"}
        value={p}
        onChange={patch}
      />
    </div>
  );
  const type = (
    <div className={s.field} data-name="kind">
      <span>
        Loại địa chỉ<b> *</b>
      </span>
      <FormSelect
        ariaLabel="Loại địa chỉ"
        floating
        placeholder="Loại địa chỉ"
        menuLabel="Loại địa chỉ"
        value={p.type}
        options={[
          { value: "ip", label: "IP Adress" },
          { value: "wifi", label: "BSSID" }
        ]}
        onValueChange={(v) => {
          if ((v === "ip" || v === "wifi") && v !== p.type) {
            setHint("");
            change({ ...row, address: "", value: { ...p, type: v, ipRanges: [], bssid: null, bssids: [] } });
          }
        }}
      />
    </div>
  );
  const automaticIp = p.type === "ip" && !!p.ddnsHost?.trim();
  const network = (
    <label className={s.field} data-name="network">
      <span>
        {automaticIp ? "IP nhập tay (tạm ngưng)" : <>BSSID/IP<b> *</b></>}
      </span>
      <input
        aria-label="BSSID/IP"
        required={!automaticIp}
        disabled={automaticIp}
        placeholder="BSSID/IP"
        value={row.address}
        title="Dùng dấu chấm phẩy để nhập nhiều địa chỉ"
        onChange={(e) => change({ ...row, address: e.target.value })}
      />
    </label>
  );
  const detect = (
    <button
      type="button"
      className={s.helper}
      title="Lấy thông tin Wifi"
      aria-label="Lấy thông tin Wifi"
      disabled={automaticIp}
      onClick={() => {
        if (p.type === "wifi") {
          setHint("Trình duyệt không đọc được BSSID. Nhập địa chỉ bộ phát hoặc chọn IP để lấy IP của mạng hiện tại.");
          return;
        }
        if (!data.myIp) {
          setHint("Không xác định được IP của mạng hiện tại.");
          return;
        }
        change({ ...row, address: [...new Set([...parseAddresses(row.address), data.myIp])].join("; ") });
      }}
    >
      <GlobeHemisphereWest size={16} />
    </button>
  );
  return (
    <div className={s.lineBox}>
      <div className={[s.line, gps ? s.gps : s.wifi, editing ? s.single : s.multi].join(" ")}>
        {gps ? (
          <>
            {code}
            {name}
            {targets}
            {input("longitude", "Kinh độ")}
            {input("latitude", "Vĩ độ")}
            {input("radiusMeters", "Bán kính (m)", "m")}
            <button type="button" aria-label="Tọa độ" className={s.helper} title="Tọa độ" onClick={locate} disabled={locating}>
              <Target size={19} />
            </button>
            <button
              type="button"
              aria-label="Bản đồ"
              className={s.helper}
              title="Bản đồ"
              aria-expanded={map}
              onClick={() => setMap(!map)}
            >
              <GlobeHemisphereWest size={19} />
            </button>
            {note}
          </>
        ) : editing ? (
          <>
            {code}
            {name}
            {type}
            {detect}
            {network}
            {ssid}
            {targets}
            {note}
          </>
        ) : (
          <>
            {type}
            {detect}
            {code}
            {ssid}
            {name}
            {network}
            {targets}
            {note}
          </>
        )}
        {!editing ? (
          <button type="button" className={s.icon} disabled={!allowRemove} aria-label="Xóa dòng" onClick={remove}>
            <X size={17} />
          </button>
        ) : null}
      </div>
      {!gps ? (
        <div className={s.ddnsField}>
          <label className={s.field}>
            <span>{ddnsLabel} (tùy chọn)</span>
            <input
              aria-label={ddnsLabel}
              aria-describedby={`ddns-help-${row.key}`}
              value={p.ddnsHost ?? ""}
              placeholder="cuahang.example.com"
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              maxLength={254}
              onChange={(e) => patch({ ddnsHost: e.target.value || null })}
            />
          </label>
          <p id={`ddns-help-${row.key}`}>
            Dùng tên miền do router cửa hàng cập nhật. HOFF kiểm tra IP mỗi 5 phút.{" "}
            {p.type === "wifi" ? "BSSID vẫn có hiệu lực." : "Xóa tên miền để dùng lại IP nhập tay."}
          </p>
        </div>
      ) : null}
      {hint ? (
        <p className={s.error} role="status">
          {hint}
        </p>
      ) : null}
      {map ? (
        <AttendanceLocationMap
          points={pins}
          value={focus}
          label="Bản đồ chọn điểm chấm công"
          onPick={(latitude, longitude) => patch({ latitude: +latitude.toFixed(6), longitude: +longitude.toFixed(6) })}
        />
      ) : null}
      {data.workplaces.length || p.workplaceId ? (
        <details className={s.extra}>
          <summary>Nơi làm việc</summary>
          <FormSelect
            floating
            ariaLabel="Nơi làm việc"
            menuLabel="Nơi làm việc"
            placeholder="Không gắn"
            clearable
            value={p.workplaceId ?? ""}
            options={data.workplaces.map((w) => ({ value: w.id, label: w.name }))}
            onValueChange={(id) => patch({ workplaceId: id || null })}
          />
        </details>
      ) : null}
    </div>
  );
}

export function PlaceEditor({
  editor,
  kind,
  data,
  close,
  refresh
}: {
  editor: Editor;
  kind: PlaceKind;
  data: Data;
  close: () => void;
  refresh: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState(() => [draft(kind, 0, editor.record)]);
  const nextKey = useRef(1);
  const [help, setHelp] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const editing = editor.mode === "edit";
  const title = (editing ? "Sửa " : editor.mode === "clone" ? "Nhân bản " : "Tạo mới ") + titles[kind];
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  async function save() {
    if (busy) return;
    setBusy(true);
    setError("");
    let count = 0;
    try {
      for (const row of rows) {
        const p = row.value;
        const list = parseAddresses(row.address);
        const payload = {
          ...p,
          ipRanges: p.type === "ip" ? list : [],
          bssids: p.type === "wifi" ? list : [],
          bssid: p.type === "wifi" ? (list[0] ?? null) : null
        };
        const ddnsOnly = p.type === "ip" && p.ddnsHost?.trim();
        if (!p.code.trim() || !p.name.trim() || (p.type !== "gps" && (!p.ssid?.trim() || (!list.length && !ddnsOnly))))
          throw new Error("Điền đủ các trường bắt buộc.");
        const result = await saveLocationAction(editing ? editor.record!.id : "", payload);
        if (!result.ok) throw new Error(result.error);
        count++;
      }
      close();
    } catch (e) {
      setRows(rows.slice(count));
      setError(
        (count ? "Đã lưu " + count + " dòng. " : "") +
          (e instanceof Error ? e.message : "Không lưu được. Kiểm tra danh sách trước khi thử lại.")
      );
    } finally {
      setBusy(false);
      if (count) refresh();
    }
  }
  return (
    <ModalDialog
      ref={dialog}
      title={title}
      className={styles.editor + " " + s.dialog + " " + (!editing ? s.wide : "")}
      onCloseRequest={() => {
        if (!busy) close();
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form
        className={s.form}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className={s.body}>
          <fieldset disabled={busy}>
            {rows.map((row) => (
              <PlaceLine
                key={row.key}
                data={data}
                editing={editing}
                row={row}
                allowRemove={rows.length > 1}
                change={(v) => setRows((prev) => prev.map((it) => (it.key === v.key ? v : it)))}
                remove={() => setRows((prev) => prev.filter((it) => it.key !== row.key))}
              />
            ))}
            {!editing ? (
              <div className={s.addLine}>
                <button
                  type="button"
                  className={s.icon}
                  aria-label="Thêm dòng"
                  onClick={() => setRows([...rows, draft(kind, nextKey.current++)])}
                >
                  <PlusCircle size={24} />
                </button>
                {kind === "wifi" ? (
                  <button type="button" className={s.link} aria-expanded={help} onClick={() => setHelp(!help)}>
                    <HelpCircle size={15} /> Hướng dẫn sử dụng
                  </button>
                ) : null}
              </div>
            ) : null}
            {help ? (
              <p className={s.help}>
                Chọn IP Adress để thêm IP mạng đang kết nối bằng nút quả địa cầu, hoặc chọn BSSID và nhập địa chỉ MAC của bộ
                phát. Dùng dấu chấm phẩy để tách nhiều địa chỉ. Chọn phòng ban nếu cần giới hạn phạm vi, sau đó gắn địa điểm vào
                ca làm việc.
              </p>
            ) : null}
          </fieldset>
        </div>
        {error ? (
          <p className={s.error} role="alert">
            {error}
          </p>
        ) : null}
        <footer className={s.footer}>
          <button className="secondary-button" type="button" disabled={busy} onClick={close}>
            Hủy bỏ
          </button>
          <button className="primary-button" type="submit" disabled={busy}>
            {busy ? "Đang lưu…" : "Cập nhật"}
          </button>
        </footer>
      </form>
    </ModalDialog>
  );
}
