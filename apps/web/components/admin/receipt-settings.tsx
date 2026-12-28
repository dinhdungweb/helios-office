"use client";
import { useState, useTransition } from "react";
import { setReceiptPolicyAction } from "@/lib/personnel-category-actions";
import css from "./minimum-wage-regions.module.css";
import style from "./receipt-settings.module.css";

export function ReceiptSettings({
  policy,
  canManage,
}: {
  policy: { autoComplete: boolean; version: number };
  canManage: boolean;
}) {
  const [state, set] = useState(policy),
    [error, fail] = useState(""),
    [pending, start] = useTransition();
  const label = "Tự động tick toàn bộ thủ tục tiếp nhận khi Tình trạng hồ sơ là 'Đã nộp đủ'";
  return (
    <section className={css.panel}>
      <div className={css.toolbar}>
        <h2>Cài đặt chung</h2>
      </div>
      <div className={style.setting}>
        <button
          type="button"
          role="switch"
          aria-checked={state.autoComplete}
          aria-label={label}
          disabled={!canManage || pending}
          onClick={() =>
            start(async () => {
              fail("");
              const result = await setReceiptPolicyAction(state.version, !state.autoComplete);
              if (result.ok) set(result.data);
              else fail(result.error);
            })
          }
        />
        <div>
          {label}
          <p>
            Khi bật, đặt Tình trạng hồ sơ là “Đã nộp đủ” (trên form hoặc import) sẽ tự động tick toàn bộ thủ tục
            tiếp nhận hồ sơ.
          </p>
          <p>
            Khi tắt, tình trạng hồ sơ và các thủ tục tiếp nhận độc lập với nhau. Có thể ghi nhận “Đã nộp đủ” dù
            chưa tick đủ thủ tục.
          </p>
          {error && (
            <p role="alert" className={css.error}>
              {error}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
