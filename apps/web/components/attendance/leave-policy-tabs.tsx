"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CaretRight, Copy, Plus } from "@/lib/icons";
import { ModalDialog } from "@/components/ui/primitives";
import type { LeavePolicyRule } from "@/lib/leave-policy-format";
import styles from "./leave-policy.module.css";

function positionFor(rect: DOMRect, count: number) {
  const width = window.innerWidth,
    height = window.innerHeight;
  const left = Math.max(8, Math.min(width - 248, rect.left));
  const compact = left < 248 && left + 488 > width;
  const offset = compact ? 106 : 50;
  const top = Math.max(
    8,
    Math.min(
      height - 120,
      rect.top,
      height - Math.min(320, count * 38 + 24) - offset - 10,
    ),
  );
  return {
    left,
    top,
    compact,
    side: left + 488 > width ? ("left" as const) : ("right" as const),
    maxHeight: Math.max(60, height - top - offset - 8),
  };
}

export function PolicyTabMenu({
  items,
  add,
}: {
  items: LeavePolicyRule[];
  add: (source?: LeavePolicyRule) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null),
    popover = useRef<HTMLDivElement>(null);
  const [anchor, place] = useState<{
    left: number;
    top: number;
    side: "left" | "right";
    compact: boolean;
    maxHeight: number;
  } | null>(null);
  const [copying, choose] = useState(false);
  useEffect(() => {
    if (!anchor) return;
    const close = () => place(null);
    const outside = (e: Event) => {
      if (
        !popover.current?.contains(e.target as Node) &&
        !trigger.current?.contains(e.target as Node)
      )
        close();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    document.addEventListener("scroll", outside, true);
    const reposition = () => {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      place(positionFor(rect, items.length));
    };
    window.addEventListener("resize", reposition);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
      document.removeEventListener("scroll", outside, true);
      window.removeEventListener("resize", reposition);
    };
  }, [anchor, items.length]);
  const select = (item?: LeavePolicyRule) => {
    place(null);
    add(item);
    requestAnimationFrame(() =>
      trigger.current?.parentElement
        ?.querySelector<HTMLElement>('[aria-selected="true"]')
        ?.focus(),
    );
  };
  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        aria-label="Thêm cài đặt phép"
        disabled={items.length >= 50}
        onClick={(e) => {
          if (anchor) {
            place(null);
            return;
          }
          choose(false);
          place(
            positionFor(e.currentTarget.getBoundingClientRect(), items.length),
          );
          requestAnimationFrame(() =>
            popover.current?.querySelector("button")?.focus(),
          );
        }}
      >
        <Plus size={17} />
      </button>
      {anchor &&
        createPortal(
          <div
            ref={popover}
            className={styles.policyMenu}
            role="menu"
            aria-label="Thao tác cài đặt phép"
            style={{ left: anchor.left, top: anchor.top }}
          >
            <button
              type="button"
              role="menuitem"
              onPointerEnter={() => choose(false)}
              onClick={() => select()}
            >
              <span className={styles.plusRing}>
                <Plus size={11} />
              </span>
              Thêm tab
            </button>
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={copying}
              disabled={!items.length}
              onPointerEnter={() => choose(items.length > 0)}
              onClick={() => choose(true)}
            >
              <Copy size={16} />
              Nhân bản
              <CaretRight size={14} />
            </button>
            {copying && (
              <div
                className={styles.copyMenu}
                role="menu"
                aria-label="Chọn cài đặt để nhân bản"
                style={{
                  left: anchor.compact
                    ? 0
                    : anchor.side === "left"
                      ? -240
                      : 240,
                  top: anchor.compact ? 102 : 50,
                  maxHeight: anchor.maxHeight,
                }}
              >
                {items.map((item, i) => (
                  <button
                    role="menuitem"
                    type="button"
                    key={item.id}
                    onClick={() => select(item)}
                  >
                    Cài đặt {i + 1}
                  </button>
                ))}
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
export function PolicyAlert({
  message,
  close,
}: {
  message: string;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <ModalDialog
      ref={ref}
      title="Thông báo"
      className={styles.policyAlert}
      onCancel={close}
      onCloseRequest={close}
    >
      <p role="alert">{message}</p>
    </ModalDialog>
  );
}
