"use client";
import { useState, useEffect, useRef } from "react";
import { FormTemplate, CaretDown, CaretRight } from "@/lib/icons";
import type { AppendixProps } from "./appendix-editor";
import type { ContractAppendix } from "@/lib/contracts";
import ui from "./appendix.module.css";

const actions = [
  ["word", "Xuất file"],
  ["preview", "Xem online hoặc in"],
  ["pdf", "Xuất file pdf"]
] as const;
type Template = { id: string; name: string };
function anchor(el: HTMLElement, side: boolean, w: number, h: number) {
  const r = el.getBoundingClientRect();
  const left = side ? (r.right + w <= window.innerWidth ? r.right : r.left - w) : r.right - w;
  return {
    left: Math.max(4, Math.min(left, window.innerWidth - w - 4)),
    top: Math.max(4, Math.min(side ? r.top : r.bottom, window.innerHeight - h - 4))
  };
}
export function AppendixTemplates({
  templates = [],
  templateError,
  item,
  nested = false
}: Pick<AppendixProps, "templates" | "templateError"> & { item: ContractAppendix; nested?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const [sub, select] = useState<{ id: string; top: number; left: number } | null>(null);
  const [busy, setBusy] = useState("");
  const [error, fail] = useState("");
  const forms: Template[] = templates.length ? templates : [{ id: "summary", name: "Phụ lục hợp đồng" }];
  function close() {
    setPosition(null);
    select(null);
    fail("");
  }
  useEffect(() => {
    if (!position) return;
    const dismiss = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("pointerdown", dismiss);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", key);
    window.addEventListener("scroll", dismiss, true);
    return () => {
      window.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", key);
      window.removeEventListener("scroll", dismiss, true);
    };
  }, [position]);
  async function download(templateId: string, format: string) {
    if (busy) return;
    const preview = format === "preview" ? window.open("about:blank", "_blank") : null;
    if (format === "preview" && !preview) return fail("Hãy cho phép mở cửa sổ xem trước.");
    if (preview) {
      preview.opener = null;
      preview.document.body.textContent = "Đang chuẩn bị biểu mẫu…";
    }
    setBusy(format);
    fail("");
    try {
      const r = await fetch("/api/contract-appendices/" + encodeURIComponent(item.id) + "/render", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId, format })
      });
      if (
        !r.ok ||
        !(r.headers.get("content-type") ?? "").startsWith(
          format === "word"
            ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            : "application/pdf"
        )
      ) {
        preview?.close();
        return fail(
          r.status === 403
            ? "Bạn không có quyền xuất biểu mẫu."
            : r.status === 503
              ? "Không thể chuyển PDF. Hãy thử lại hoặc tải Word."
              : "Không xuất được biểu mẫu. Hãy tải lại trang và thử lại."
        );
      }
      const url = URL.createObjectURL(await r.blob());
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      if (preview) preview.location.replace(url);
      else {
        const a = document.createElement("a");
        a.href = url;
        a.download = item.code.replace(/[/\\]/g, "-") + (format === "word" ? ".docx" : ".pdf");
        document.body.append(a);
        a.click();
        a.remove();
      }
      close();
    } catch {
      preview?.close();
      fail("Không thể tải biểu mẫu. Hãy thử lại.");
    } finally {
      setBusy("");
    }
  }
  function open(el: HTMLElement) {
    setPosition(anchor(el, nested, 480, forms.length * 40 + 24));
  }
  function choose(id: string, el: HTMLElement) {
    const box = el.parentElement!;
    const coords = anchor(box, true, 240, 134);
    select({ id, left: coords.left, top: anchor(el, true, 240, 134).top });
  }
  return (
    <div ref={root} className={ui.templateRoot}>
      <button
        type="button"
        aria-expanded={!!position}
        className={nested ? undefined : "admin-account-action-button"}
        onPointerEnter={(e) => {
          if (nested) open(e.currentTarget);
        }}
        onClick={(e) => (position && !nested ? close() : open(e.currentTarget))}
      >
        {!nested && <FormTemplate size={16} />}Biểu mẫu{nested ? <CaretRight size={14} /> : <CaretDown size={14} />}
      </button>
      {position && (
        <div className={ui.templates} style={position} onScroll={() => select(null)}>
          {templateError && (
            <div role="alert" className={ui.error}>
              {templateError}
            </div>
          )}
          {forms.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-expanded={sub?.id === t.id}
              onMouseEnter={(e) => choose(t.id, e.currentTarget)}
              onClick={(e) => choose(t.id, e.currentTarget)}
              onFocus={(e) => choose(t.id, e.currentTarget)}
            >
              {t.name}
              <CaretRight size={14} />
            </button>
          ))}
          {busy && (
            <div role="status">
              {busy === "word"
                ? "Đang xuất biểu mẫu…"
                : "Quá trình chuyển đổi biểu mẫu PDF đang được xử lý. Vui lòng chờ trong giây lát."}
            </div>
          )}
          {error && (
            <div role="alert" className={ui.error}>
              {error}
            </div>
          )}
        </div>
      )}
      {sub && (
        <div className={ui.templates + " " + ui.formats} style={{ top: sub.top, left: sub.left }}>
          {actions.map(([format, label]) => (
            <button key={format} type="button" disabled={!!busy} onClick={() => download(sub.id, format)}>
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
