"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import css from "./check-in-dialog.module.css";
import { CheckInCamera } from "@/components/attendance/check-in-camera";
import { checkInAction, type CheckInPosition } from "@/lib/my-device-actions";
import type { CheckInRules, MyPunch } from "@/lib/my-device";

const TIME = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
const DAY = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
const SHORT = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hour12: false });

const SOURCE = { machine: "Máy chấm công", web: "Trên web", app: "Trên app", hand: "Chấm bằng tay" } as const;

function punchLabel(punch: MyPunch) {
  return {
    kind: punch.direction === "in" ? "Vào" : punch.direction === "out" ? "Ra" : "Chấm",
    time: SHORT.format(new Date(punch.punchTime)),
    place: (punch.source === "machine" ? punch.device : punch.place) || SOURCE[punch.source],
    source: SOURCE[punch.source]
  };
}

// Newest first: the last punch is the one people open the dialog to check.
export function PunchList({ punches }: { punches: MyPunch[] }) {
  return <section className={css.today} aria-label="Lượt chấm hôm nay">
    <h3>Lượt chấm hôm nay{punches.length ? ` (${punches.length})` : ""}</h3>
    {punches.length ? <ol tabIndex={0} aria-label="Các lượt chấm, mới nhất trước">
      {[...punches].reverse().map((item) => {
        const label = punchLabel(item);
        return <li key={item.id}>
          <strong>{label.time}</strong>
          <span className={`${css.kind} ${item.direction === "in" ? css.in : item.direction === "out" ? css.out : ""}`}>{label.kind}</span>
          <span className={css.place}>{label.place}{label.place === label.source ? null : <small>{label.source}</small>}</span>
          {item.photoFileId ? <a href={`/api/files/${item.photoFileId}`} rel="noreferrer" target="_blank">Ảnh</a> : null}
        </li>;
      })}
    </ol> : <p>Chưa có lượt chấm nào.</p>}
  </section>;
}

// The browser's position, or null when it is refused or too slow (the office network may still do).
function currentPosition(): Promise<{ position: CheckInPosition; problem: string | null }> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve({ position: null, problem: "Trình duyệt không hỗ trợ định vị." });
  return new Promise((resolve) =>
    navigator.geolocation.getCurrentPosition(
      (result) => resolve({ position: { latitude: result.coords.latitude, longitude: result.coords.longitude, accuracy: result.coords.accuracy }, problem: null }),
      (error) =>
        resolve({
          position: null,
          problem: error.code === error.PERMISSION_DENIED ? "Bạn đã chặn quyền vị trí. Bật lại quyền vị trí cho trang này trong cài đặt trình duyệt." : "Không lấy được vị trí, hãy thử lại ở nơi thoáng hơn."
        }),
      // A fresh fix: a cached one may be from before the employee walked in.
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 }
    )
  );
}

// AT-13: check in and out from this browser, under the device card in the check-in dialog.
export function CheckInPanel({ rules, punches, approved = false, onNotice }: { rules: CheckInRules; punches: MyPunch[]; approved?:boolean; onNotice: (notice: { tone: "success" | "error"; text: string }) => void }) {
  const [chosen,setChosen]=useState<"gps"|"wifi">(rules.requireGps?"gps":"wifi");
  const method=rules.requireGps && rules.requireOfficeNetwork ? chosen : rules.requireGps ? "gps" : "wifi";
  const policy=rules[method];
  const needsDevice=policy?.device && !approved;
  const appOnly=method==="wifi" && rules.wifi && !rules.wifi.ip;
  const hint=needsDevice ? "Hãy đăng ký và chờ duyệt thiết bị trước khi chấm công." :
    appOnly ? "Mạng này xác thực bằng BSSID. Trình duyệt chỉ xác thực được IP văn phòng." : null;
  const router = useRouter();
  const [now, setNow] = useState<Date | null>(null);
  const [busy, setBusy] = useState<"in" | "out" | null>(null);
  const [message, setMessage] = useState<{ tone: "error" | "info"; text: string; hint?: string } | null>(null);
  // AT-14: with photos required, a tap opens the camera first.
  const [camera, setCamera] = useState<"in" | "out" | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  const last = punches.at(-1);
  const suggestOut = last?.direction === "in" || (last !== undefined && last.direction === null && punches.length % 2 === 1);

  const start = (direction: "in" | "out") => {
    if (policy?.photo ?? rules.requirePhoto) setCamera(direction);
    else void punch(direction);
  };

  // The dialog can be closed while a punch is on its way: its error then goes to the page.
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => { shown.current = false; };
  }, []);
  const fail = (text: string, hint?: string) => {
    if (shown.current) setMessage({ tone: "error", text, hint });
    else onNotice({ tone: "error", text: hint ? `${text} ${hint}` : text });
  };

  const punch = async (direction: "in" | "out", photo?: string) => {
    setBusy(direction);
    setMessage(method==="gps" ? { tone: "info", text: "Đang lấy vị trí..." } : null);
    const located = method==="gps" ? await currentPosition() : { position: null, problem: null };
    setMessage(null);
    if (photo) setMessage({ tone: "info", text: "Đang gửi ảnh..." });
    if(method==="gps" && !located.position) {
      setBusy(null);fail(located.problem??"Không lấy được vị trí.");return;
    }
    const result = await checkInAction(direction, located.position, photo, method).catch(()=>null);
    if (!result) { setBusy(null);fail("Không xác nhận được lần chấm. Kiểm tra lịch sử trước khi thử lại.");return; }
    setMessage(null);
    setBusy(null);
    if (!result.ok) {
      // GPS and Wifi have their own photo rule: the server says when this punch's method needs one.
      if (result.reason === "photo_required" && !photo && shown.current) {
        setMessage({ tone: "info", text: "Cách chấm công này cần ảnh, hãy chụp ảnh để tiếp tục." });
        setCamera(direction);
        return;
      }
      fail(result.error, result.reason === "no_position" || result.reason === "outside_places" ? located.problem ?? undefined : undefined);
      return;
    }
    const label = punchLabel(result.punch);
    onNotice({
      tone: "success",
      text: result.duplicate ? `Bạn vừa chấm lúc ${label.time}, lần bấm này không tính thêm.` : `Đã chấm công ${direction === "in" ? "vào" : "ra"} lúc ${label.time}${result.punch.place ? ` tại ${result.punch.place}` : ""}.`
    });
    router.refresh();
  };

  const lastLabel = last ? punchLabel(last) : null;
  const direction = suggestOut ? "out" : "in";
  const other = suggestOut ? "in" : "out";
  const verb = { in: "Chấm công vào", out: "Chấm công ra" };
  const conditions = [
    method === "gps" ? "Bạn cần đứng trong phạm vi GPS của công ty và cho phép trình duyệt lấy vị trí."
      : appOnly ? "Cần kết nối đúng Wifi của công ty." : "Thiết bị cần kết nối mạng của văn phòng.",
    (policy?.photo ?? rules.requirePhoto) ? "Có chụp ảnh khi chấm." : null
  ].filter(Boolean).join(" ");

  return (
    <div className={css.panel}>
      <div className={css.now}>
        <strong suppressHydrationWarning>{now ? TIME.format(now) : "--:--:--"}</strong>
        <span suppressHydrationWarning>{now ? DAY.format(now).replace(/^./, (first) => first.toLocaleUpperCase("vi")) : ""}</span>
        <p className={last?.direction === "in" ? css.working : undefined}>
          {!lastLabel ? "Hôm nay bạn chưa chấm công" : last?.direction === "in" ? `Đã chấm vào lúc ${lastLabel.time}`
            : last?.direction === "out" ? `Đã chấm ra lúc ${lastLabel.time}` : `Lượt chấm gần nhất lúc ${lastLabel.time}`}
        </p>
      </div>
      {rules.requireGps && rules.requireOfficeNetwork ? <div className={css.method} role="group" aria-label="Cách chấm công">
        {(["gps", "wifi"] as const).map((key) => <button key={key} type="button" aria-pressed={method === key} disabled={busy !== null || camera !== null}
          onClick={() => { setChosen(key); setMessage(null); }}>{key === "gps" ? "Chấm công GPS" : "Chấm công Wifi"}</button>)}
      </div> : null}
      <p className={hint ? css.warning : css.condition} role={hint ? "status" : undefined}>{hint ?? conditions}</p>
      <div className={css.buttons}>
        <button className="primary-button" disabled={busy !== null || !!hint} type="button" onClick={() => start(direction)}>{busy === direction ? "Đang chấm..." : verb[direction]}</button>
        <button className="secondary-button" disabled={busy !== null || !!hint} type="button" onClick={() => start(other)}>{busy === other ? "Đang chấm..." : verb[other]}</button>
      </div>
      {message ? (
        <p className={message.tone === "error" ? css.error : css.condition} role={message.tone === "error" ? "alert" : "status"}>
          {message.text}
          {message.hint ? <small>{message.hint}</small> : null}
        </p>
      ) : null}
      {camera ? (
        <CheckInCamera
          title={camera === "in" ? "Chụp ảnh chấm công vào" : "Chụp ảnh chấm công ra"}
          onClose={() => setCamera(null)}
          onConfirm={(photo) => {
            const direction = camera;
            setCamera(null);
            void punch(direction, photo);
          }}
        />
      ) : null}
    </div>
  );
}
