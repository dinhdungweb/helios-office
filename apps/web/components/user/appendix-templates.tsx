"use client";
import { renderContractTemplate } from "@/lib/contract-template-actions";
import { useState, useEffect, useRef } from "react";
import { templatePosition, templateSearchKey } from "@/lib/contract-template-options";
import { Paperclip, FormTemplate, CaretDown, CaretRight } from "@/lib/icons";
import type { AppendixProps } from "./appendix-editor";
import type { ContractAppendix } from "@/lib/contracts";
import ui from "./appendix.module.css";

const actions = [
  ["word", "Xuất file"],
  ["preview", "Xem online hoặc in"],
  ["pdf", "Xuất file pdf"],
] as const;
type Template = { id: string; name: string; signing?: boolean; requiresSalary?: boolean };

function anchor(el: HTMLElement, side: boolean, w: number, h: number, start = false) {
  const r = el.getBoundingClientRect();
  const panel = side && el.closest('[role="menu"]')?.getBoundingClientRect();
  return templatePosition(
    panel ? { left: panel.left, right: panel.right, top: r.top, bottom: r.bottom } : r,
    side ? "side" : start ? "left" : "right",
    w,
    h,
    innerWidth,
    innerHeight,
  );
}
export function AppendixTemplates({
  templates = [],
  templateError,
  item,
  isContract: contract = false,
  manage = false,
  canPay = false,
  nested = false,
  alignStart = false,
  additionalIds = [],
}: Pick<AppendixProps, "templates" | "templateError"> & {
  item: Pick<ContractAppendix, "id" | "code">;
  isContract?: boolean;
  manage?: boolean;
  canPay?: boolean;
  nested?: boolean;
  alignStart?: boolean;
  additionalIds?: string[];
}) {
  const root = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const [sub, select] = useState<{ id: string; top: number; left: number } | null>(null);
  const [busy, setBusy] = useState("");
  const [error, fail] = useState("");
  const [q, search] = useState("");
  const term = templateSearchKey(q);
  const forms: Template[] = (
    templates.length || contract ? templates : [{ id: "summary", name: "Phụ lục hợp đồng" }]
  ).filter((t) => templateSearchKey(t.name).includes(term));
  const active = forms.find((t) => t.id === sub?.id);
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
        const next = anchor(trigger, nested, box.offsetWidth, box.offsetHeight, alignStart);
        if (next.left !== position.left || next.top !== position.top) {
          setPosition(next);
          select(null);
        }
      }
    };
    const sibling = (e: PointerEvent) => {
      if (!nested || !contract || e.pointerType !== "mouse") return;
      const target = e.target as Element;
      if (target.closest("a,button") && !root.current?.contains(target)) close();
    };
    const menu = root.current?.closest<HTMLElement>('[role="menu"]');
    menu?.addEventListener("pointerover", sibling);
    const observer = new ResizeObserver(reposition);
    const panel = root.current?.querySelector("." + ui.templates);
    if (panel) observer.observe(panel);
    window.addEventListener("pointerdown", dismiss);
    window.addEventListener("resize", reposition);
    window.addEventListener("keydown", key);
    window.addEventListener("scroll", reposition, true);
    return () => {
      menu?.removeEventListener("pointerover", sibling);
      observer.disconnect();
      window.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("keydown", key);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [position, nested, alignStart, contract]);
  async function download(templateId: string, format: string) {
    if (busy) return;
    if (additionalIds.length >= 50) return fail("Vui lòng chọn tối đa 50 hợp đồng mỗi lần xuất.");
    const zip = additionalIds.length > 0 && format !== "preview";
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
          body: JSON.stringify(
            contract ? { contractId: item.id, additionalIds, format } : { templateId, format },
          ),
        },
      );
      if (
        !r.ok ||
        !(r.headers.get("content-type") ?? "").startsWith(
          zip
            ? "application/zip"
            : format === "word"
              ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              : "application/pdf",
        )
      ) {
        preview?.close();
        return fail(
          r.status === 413
            ? "Tệp quá lớn. Hãy chọn ít hợp đồng hơn."
            : r.status === 403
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
          (zip ? ".zip" : format === "word" ? ".docx" : ".pdf");
        document.body.append(a);
        a.click();
        a.remove();
      }
      if (!contract) close();
    } catch {
      preview?.close();
      fail("Không thể tải biểu mẫu. Hãy thử lại.");
    } finally {
      setBusy("");
    }
  }
  function open(el: HTMLElement) {
    setPosition(
      anchor(
        el,
        nested,
        nested && contract ? 240 : 468,
        Math.min(innerHeight * 0.6, forms.length * 40 + 92),
        alignStart,
      ),
    );
  }
  function choose(id: string, el: HTMLElement) {
    const box = el.closest("." + ui.templates)!.getBoundingClientRect();
    const row = el.getBoundingClientRect();
    const signing = forms.find((t) => t.id === id)?.signing;
    const coords = templatePosition(
      { left: box.left, right: box.right, top: row.top, bottom: row.bottom },
      "side",
      240,
      contract && !signing ? 138 : 176,
      innerWidth,
      innerHeight,
    );
    select({ id, ...coords });
  }
  return (
    <div
      data-template-menu
      ref={root}
      className={ui.templateRoot}
      data-contract-export={contract ? (nested ? "nested" : "toolbar") : undefined}
    >
      <button
        type="button"
        data-template-trigger
        aria-expanded={!!position}
        className={nested ? undefined : "admin-account-action-button"}
        onPointerEnter={(e) => {
          if (nested && !position) open(e.currentTarget);
        }}
        onClick={(e) => (position && !nested ? close() : open(e.currentTarget))}
      >
        {(!nested || contract) && <FormTemplate size={16} />}Biểu mẫu
        {nested ? <CaretRight size={14} /> : <CaretDown size={14} />}
      </button>
      {position && (
        <div className={ui.templates} style={position} onScroll={() => select(null)}>
          <input
            className={ui.searchTemplate}
            type="search"
            aria-label="Tìm kiếm biểu mẫu"
            placeholder={contract ? "Tìm kiếm ..." : "Tìm kiếm"}
            onFocus={() => select(null)}
            onMouseEnter={() => select(null)}
            value={q}
            onChange={(e) => {
              search(e.target.value);
              select(null);
            }}
          />
          {!forms.length && !templateError && (!contract || !templates.length) && <p>Chưa có mẫu phù hợp.</p>}
          {templateError && (
            <div role="alert" className={ui.error}>
              {templateError}
            </div>
          )}
          {forms.map((t) => (
            <div key={t.id} className={ui.formRow}>
              <button
                type="button"
                aria-expanded={sub?.id === t.id}
                onMouseEnter={(e) => choose(t.id, e.currentTarget)}
                onClick={(e) => choose(t.id, e.currentTarget)}
                onFocus={(e) => choose(t.id, e.currentTarget)}
              >
                <span title={t.name}>{t.name}</span>
                <CaretRight size={14} />
              </button>
              {contract && manage && !t.signing && (canPay || !t.requiresSalary) && (
                <button
                  className={ui.attachForm}
                  type="button"
                  title="Lưu tệp vào hợp đồng"
                  aria-label={"Lưu tệp vào hợp đồng · " + t.name}
                  disabled={!!busy}
                  onClick={() => download(t.id, "attach")}
                >
                  <Paperclip size={14} />
                </button>
              )}
            </div>
          ))}
          {contract && manage && !templates.length && (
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
      {sub && active && (
        <div className={ui.templates + " " + ui.formats} style={{ top: sub.top, left: sub.left }}>
          {actions.map(([format, label]) => (
            <button key={format} type="button" disabled={!!busy} onClick={() => download(sub.id, format)}>
              {label}
            </button>
          ))}
          {(!contract || active.signing) && (
            <button type="button" title="Chưa kết nối dịch vụ ký số" disabled>
              Tạo hồ sơ ký số
            </button>
          )}
        </div>
      )}
    </div>
  );
}
