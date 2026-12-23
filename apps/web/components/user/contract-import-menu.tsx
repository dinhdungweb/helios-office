"use client";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import type { Route } from "next";
import css from "./contract-export-menu.module.css";

export function ContractImportMenu({ anchor, canPay, close }: { anchor: DOMRect; canPay: boolean; close: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const dismiss = useRef(close);
  useEffect(() => {
    dismiss.current = close;
  }, [close]);
  useEffect(() => {
    const original = document.activeElement;
    const items = Array.from(root.current!.querySelectorAll<HTMLAnchorElement>("a"));
    items[0]?.focus();
    const out = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) dismiss.current();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Tab") {
        dismiss.current();
        if (e.key === "Escape" && original instanceof HTMLElement) original.focus();
      }
      if (["ArrowUp", "ArrowDown"].includes(e.key)) {
        e.preventDefault();
        items[
          (items.indexOf(document.activeElement as HTMLAnchorElement) + (e.key === "ArrowUp" ? -1 : 1) + items.length) %
            items.length
        ]?.focus();
      }
    };
    const resize = () => dismiss.current();
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("pointerdown", out);
      document.removeEventListener("keydown", key);
      window.removeEventListener("resize", resize);
    };
  }, []);
  return createPortal(
    <div
      ref={root}
      className={css.menu}
      role="menu"
      aria-label="Import hợp đồng"
      style={{
        width: "min(300px, calc(100vw - 16px))",
        left: Math.max(8, Math.min(anchor.left, window.innerWidth - 308)),
        top: Math.max(8, Math.min(anchor.bottom, window.innerHeight - 162))
      }}
    >
      <Link role="menuitem" href={"/apps/personnel-contract-contract/import" as Route} onClick={close}>
        Import hợp đồng lao động
      </Link>
      {canPay && (
        <Link role="menuitem" href={"/apps/personnel-contract-contract/import/salary" as Route} onClick={close}>
          Import lương, phụ cấp hợp đồng
        </Link>
      )}
      <Link role="menuitem" href={"/apps/personnel-contract-contract/import-histories" as Route} onClick={close}>
        Xem lịch sử import hợp đồng lao động
      </Link>
    </div>,
    document.body
  );
}
