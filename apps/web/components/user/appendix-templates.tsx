"use client";
import { renderContractTemplate } from "@/lib/contract-template-actions";
import { useState, useEffect, useRef } from "react";
import { FormTemplate, CaretDown, CaretRight } from "@/lib/icons";
import type { AppendixProps } from "./appendix-editor";
import type { ContractAppendix } from "@/lib/contracts";
import ui from "./appendix.module.css";

const actions = [
  ["word", "Xuất file"],
  ["preview", "Xem online hoặc in"],
  ["pdf", "Xuất file pdf"],
] as const;
type Template = { id: string; name: string };
function anchor(el: HTMLElement, side: boolean, w: number, h: number) {
  const r = el.getBoundingClientRect();
  const left = side ? (r.right + w <= window.innerWidth ? r.right : r.left - w) : r.right - w;
  return {
    left: Math.max(4, Math.min(left, window.innerWidth - w - 4)),
    top: Math.max(4, Math.min(side ? r.top : r.bottom, window.innerHeight - h - 4)),
  };
}
export function AppendixTemplates({
  templates = [],
  templateError,
  item,
  isContract: contract = false,
  manage = false,
  canPay = false,
  nested = false,
}: Pick<AppendixProps, "templates" | "templateError"> & {
  item: Pick<ContractAppendix, "id" | "code">;
  isContract?: boolean;
  manage?: boolean;
  canPay?: boolean;
  nested?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const [sub, select] = useState<{ id: string; top: number; left: number } | null>(null);
  const [busy, setBusy] = useState("");
  const [error, fail] = useState("");
  const [q, search] = useState("");
  const forms: Template[] = (
    templates.length || contract ? templates : [{ id: "summary", name: "Phụ lục hợp đồng" }]
  ).filter((t) => t.name.toLowerCase().includes(q.trim().toLowerCase()));
  const active = templates.find((t) => t.id === sub?.id) as (Template & { requiresSalary?: boolean }) | undefined;
  function close() {
    search("");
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
    const reposition = () => {
      const trigger = root.current?.querySelector<HTMLElement>("[data-template-trigger]");
      const box = root.current?.querySelector<HTMLElement>("." + ui.templates);
      if (trigger && box) {
        const rect = trigger.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > innerHeight) return close();
        const next = anchor(trigger, nested, box.offsetWidth, box.offsetHeight);
        if (next.left !== position.left || next.top !== position.top) {
          setPosition(next);
          select(null);
        }
      }
    };
    window.addEventListener("pointerdown", dismiss);
    window.addEventListener("resize", reposition);
    window.addEventListener("keydown", key);
    window.addEventListener("scroll", reposition, true);
    return () => {
      window.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("keydown", key);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [position, nested]);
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
      if (format === "attach") {
        const result = await renderContractTemplate(item.id, templateId);
        if (!result.ok) return fail(result.error);
        close();
        return;
      }
      const r = await fetch(
        contract
          ? "/api/contract-templates/" + encodeURIComponent(templateId) + "/document"
          : "/api/contract-appendices/" + encodeURIComponent(item.id) + "/render",
        {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(contract ? { contractId: item.id, format } : { templateId, format }),
        },
      );
      if (
        !r.ok ||
        !(r.headers.get("content-type") ?? "").startsWith(
          format === "word"
            ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            : "application/pdf",
        )
      ) {
        preview?.close();
        return fail(
          r.status === 403
            ? "Bạn không có quyền xuất biểu mẫu."
            : r.status === 503
              ? "Không thể chuyển PDF. Hãy thử lại hoặc tải Word."
              : "Không xuất được biểu mẫu. Hãy tải lại trang và thử lại.",
        );
      }
      const url = URL.createObjectURL(await r.blob());
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      if (preview) preview.location.replace(url);
      else {
        const a = document.createElement("a");
        a.href = url;
        a.download =
          (contract && active ? active.name : item.code).replace(/[/\\]/g, "-") +
          (format === "word" ? ".docx" : ".pdf");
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
    setPosition(anchor(el, nested, 468, Math.min(476, forms.length * 40 + 132)));
  }
  function choose(id: string, el: HTMLElement) {
    const box = el.parentElement!;
    const coords = anchor(box, true, 240, 222);
    select({ id, left: coords.left, top: anchor(el, true, 240, 222).top });
  }
  return (
    <div data-template-menu ref={root} className={ui.templateRoot}>
      <button
        type="button"
        data-template-trigger
        aria-expanded={!!position}
        className={nested ? undefined : "admin-account-action-button"}
        onPointerEnter={(e) => {
          if (nested) open(e.currentTarget);
        }}
        onClick={(e) => (position && !nested ? close() : open(e.currentTarget))}
      >
        {!nested && <FormTemplate size={16} />}Biểu mẫu
        {nested ? <CaretRight size={14} /> : <CaretDown size={14} />}
      </button>
      {position && (
        <div className={ui.templates} style={position} onScroll={() => select(null)}>
          <input
            className={ui.searchTemplate}
            type="search"
            aria-label="Tìm kiếm biểu mẫu"
            placeholder="Tìm kiếm"
            value={q}
            onChange={(e) => {
              search(e.target.value);
              select(null);
            }}
          />
          {!forms.length && !templateError && <p>Chưa có mẫu phù hợp.</p>}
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
          {contract && manage && (
            <a className={ui.settingsLink} href="/apps/personnel-contract-contract/templates">
              Cài đặt biểu mẫu
            </a>
          )}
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
          <button type="button" title="Chưa kết nối dịch vụ ký số" disabled>
            Tạo hồ sơ ký số
          </button>
          {contract && manage && (canPay || !active?.requiresSalary) && (
            <button disabled={!!busy} type="button" onClick={() => download(sub.id, "attach")}>
              Lưu tệp vào hợp đồng
            </button>
          )}
        </div>
      )}
    </div>
  );
}
