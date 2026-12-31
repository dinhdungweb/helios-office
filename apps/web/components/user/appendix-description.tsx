"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import {
  CaretDown,
  CaretUp,
  FitToScreen,
  LinkSimple,
  ListBullets,
  ListNumbers,
  Microphone,
  Smiley,
  TextAlignLeft,
  TextB,
  TextItalic,
  TextUnderline
} from "@/lib/icons";
import type { ContractDetail, ContractAppendix } from "@/lib/contracts";
import ui from "./appendix.module.css";

// Never send HR dictation to a cloud recognition service. Require an installed local language pack.
type LocalSpeech = {
  lang: string;
  processLocally: boolean;
  onresult: (event: { results: { transcript: string }[][] }) => void;
  onend: () => void;
  onerror: () => void;
  start: () => void;
  abort: () => void;
};
type LocalSpeechConstructor = {
  new (): LocalSpeech;
  available?: (options: { langs: string[]; processLocally: true }) => Promise<string>;
};
const colors = ["#1f2937", "#ef4444", "#f97316", "#eab308", "#16a34a", "#2563eb", "#9333ea", "#ffffff"];
const align = ["Căn trái", "Căn giữa", "Căn phải", "Căn đều"];
export function AppendixDescription({
  item,
  contract,
  code,
  onChange
}: {
  item?: ContractAppendix;
  contract: ContractDetail;
  code: string;
  onChange: (value: string) => void;
}) {
  const keywords: Record<string, string> = {
    "Mã HĐ": contract.code ?? "",
    "Mã phụ lục": code,
    "Mã NS": contract.employee.code,
    "Nhân sự": contract.employee.fullName
  };
  return <ContractDescriptionEditor initialHtml={item?.noteHtml} initialText={item?.note} keywords={keywords} onChange={onChange} />;
}

export function ContractDescriptionEditor({
  initialHtml, initialText, keywords, onChange, className = "", collapseOnEscape = false, inline
}: {
  initialHtml?: string | null;
  initialText?: string | null;
  keywords: Record<string, string>;
  onChange: (value: string) => void;
  className?: string;
  collapseOnEscape?: boolean;
  inline?: {
    className: string;
    label: string;
    placeholder: string;
    toolbarLabel: string;
    attachment: ReactNode;
    InsertMenu: ComponentType<{ insert: (value: string) => void }>;
    submit: ReactNode;
  };
}) {
  const recognition = useRef<LocalSpeech | null>(null);
  const [dictation, setDictation] = useState<"off" | "ready" | "active" | "failed">("off");
  useEffect(() => {
    let disposed = false;
    const api = window as Window & {
      SpeechRecognition?: LocalSpeechConstructor;
      webkitSpeechRecognition?: LocalSpeechConstructor;
    };
    const Speech = api.SpeechRecognition ?? api.webkitSpeechRecognition;
    if (!Speech?.available || !("processLocally" in Speech.prototype)) return;
    Speech.available({ langs: ["vi-VN"], processLocally: true })
      .then((status) => {
        if (disposed || status !== "available") return;
        const local = new Speech();
        local.processLocally = true;
        local.lang = "vi-VN";
        recognition.current = local;
        setDictation("ready");
      })
      .catch(() => {
        /* Unsupported on this device. */
      });
    return () => {
      disposed = true;
      const local = recognition.current;
      if (local) {
        local.onresult = local.onend = local.onerror = () => {};
        local.abort();
        recognition.current = null;
      }
    };
  }, []);
  function dictate() {
    const local = recognition.current;
    if (!local) return;
    if (dictation === "active") {
      local.abort();
      return;
    }
    local.onresult = (e) => apply("insertText", e.results[0][0].transcript);
    local.onend = () => setDictation((old) => (old === "failed" ? old : "ready"));
    local.onerror = () => setDictation("failed");
    try {
      local.start();
      setDictation("active");
    } catch {
      setDictation("failed");
    }
  }
  const body = useRef<HTMLDivElement>(null);
  const [expanded, expand] = useState(false);
  const [full, maximize] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const isInline = Boolean(inline);
  useEffect(() => {
    if (isInline && expanded && !full) root.current?.scrollIntoView({ block: "nearest" });
  }, [isInline, expanded, full]);
  const [menu, show] = useState("");
  const choices = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const panel = choices.current;
    const anchor = panel?.previousElementSibling;
    const toolbar = panel?.closest('[role="toolbar"]');
    if (!isInline || !menu || !panel || !anchor || !toolbar) return;
    const place = () => {
      const bar = toolbar.getBoundingClientRect();
      const button = anchor.getBoundingClientRect();
      const popup = panel.getBoundingClientRect();
      const x = button.left + button.width / 2 - bar.left - popup.width / 2;
      panel.style.left = Math.max(0, Math.min(x, bar.width - popup.width)) + "px";
      const below = button.bottom + popup.height <= window.innerHeight - (full ? 24 : 86);
      const y = below ? button.bottom : button.top - popup.height;
      panel.style.top = y - bar.top + "px";
      panel.scrollIntoView({ block: "nearest" });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [isInline, menu, full]);
  const [active, mark] = useState<string[]>([]);
  const [link, setLink] = useState("");
  const saved = useRef<Range | null>(null);
  useEffect(() => {
    const el = body.current!;
    // Only persisted API-sanitized markup may be restored. Old notes are literal text.
    if (initialHtml) el.innerHTML = initialHtml;
    else el.textContent = initialText ?? "";
    function remember() {
      const sel = window.getSelection();
      if (sel?.rangeCount && el.contains(sel.anchorNode) && el.contains(sel.focusNode)) {
        saved.current = sel.getRangeAt(0).cloneRange();
        mark(
          ["bold", "italic", "strikeThrough", "underline", "insertOrderedList", "insertUnorderedList"].filter((k) =>
            document.queryCommandState(k)
          )
        );
      }
    }
    document.addEventListener("selectionchange", remember);
    return () => document.removeEventListener("selectionchange", remember);
  }, [initialHtml, initialText]);
  function update() {
    const el = body.current!;
    onChange(el.innerText.trim() || el.querySelector("table") ? el.innerHTML : "");
  }
  function apply(command: string, value?: string) {
    const el = body.current!;
    const range = saved.current;
    el.focus({ preventScroll: true });
    if (range && el.contains(range.commonAncestorContainer)) {
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
    document.execCommand(command, false, value);
    update();
    show("");
  }
  function tool(label: string, icon: ReactNode, command: string, options?: string[]) {
    const pick = (v: string) => {
      if (command === "justify")
        apply(["justifyLeft", "justifyCenter", "justifyRight", "justifyFull"][align.indexOf(v)]);
      else if (command === "keyword") apply("insertText", keywords[v]);
      else if (command === "fontSize") apply(command, String(options!.indexOf(v) + 1));
      else if (command === "table") {
        const [rows, cols] = v.split(" × ").map(Number);
        apply(
          "insertHTML",
          "<table><tbody>" +
            ("<tr>" + "<td><br></td>".repeat(cols) + "</tr>").repeat(rows) +
            "</tbody></table><p><br></p>"
        );
      } else apply(command, v);
    };
    return (
      <div className={ui.control}>
        <button
          type="button"
          disabled={!command}
          title={!command ? "Cần gói nhận dạng giọng nói tiếng Việt ngoại tuyến" : label}
          aria-label={label}
          aria-pressed={active.includes(command) || menu === label || (command === "voice" && dictation === "active")}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            if (command === "voice") dictate();
            else if (command === "zoom") {
              maximize(!full);
              show("");
            } else if (options || command === "createLink") {
              show(menu === label ? "" : label);
              setLink("");
            } else apply(command);
          }}
        >
          {icon}
        </button>
        {menu === label && (
          <div ref={choices} className={ui.choices}>
            {options?.map((v) => (
              <button key={v} type="button" title={v} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(v)}>
                {v.startsWith("#") ? <span style={{ backgroundColor: v }} /> : v}
              </button>
            ))}
            {command === "createLink" && (
              <>
                <input
                  aria-label="Đường dẫn liên kết"
                  placeholder="https://"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (/^(https?:\/\/|mailto:).+/i.test(link)) apply(command, link);
                    }
                  }}
                />
                <button
                  type="button"
                  disabled={!/^(https?:\/\/|mailto:).+/i.test(link)}
                  onClick={() => apply(command, link)}
                >
                  Chèn
                </button>
              </>
            )}
          </div>
        )}
      </div>
    );
  }
  const field = (
    <div
      ref={body}
      className={ui.rich}
      role="textbox"
      aria-label={inline?.label ?? "Mô tả"}
      aria-placeholder={inline?.placeholder}
      aria-multiline="true"
      contentEditable
      suppressContentEditableWarning
      onFocus={() => {
        if (inline) return;
        expand(true);
        requestAnimationFrame(() => body.current?.parentElement?.scrollIntoView({ block: "nearest" }));
      }}
      onMouseDown={() => show("")}
      onInput={update}
      onPaste={(e) => {
        e.preventDefault();
        document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
      }}
      onDrop={(e) => e.preventDefault()}
    />
  );
  return (
    <div
      ref={root}
      data-expanded={expanded}
      data-full={full}
      className={[className, ui.description, expanded ? ui.expanded : "", full ? ui.full : ""].join(" ")}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          show("");
          if (!full) {
            // The centered template dialog would move its footer between
            // pointerdown and click. Only Escape collapses its editor.
            if (!collapseOnEscape) expand(false);
            if (dictation === "active") recognition.current?.abort();
          }
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && expanded && !menu && !full && collapseOnEscape) {
          e.preventDefault();
          e.stopPropagation();
          expand(false);
          body.current?.blur();
        } else if (e.key === "Escape" && (menu || full)) {
          e.preventDefault();
          e.stopPropagation();
          show("");
          maximize(false);
          body.current?.focus();
        }
      }}
    >
      {!inline && <span>Mô tả</span>}
      {expanded && (
        <div className={ui.formatBar} role="toolbar" aria-label={inline?.toolbarLabel ?? "Định dạng mô tả"}>
          {tool("Chuyển giọng nói thành văn bản", <Microphone size={15} />, dictation === "off" ? "" : "voice")}
          {tool("Cỡ chữ", "T↕", "fontSize", ["10", "13", "16", "18", "24", "32", "48"])}
          {tool("Phông chữ", "Aa", "fontName", ["Arial", "Times New Roman", "Georgia", "Verdana", "Courier New"])}
          {tool("Emoji", <Smiley size={15} />, "insertText", ["🙂", "👍", "✅", "⭐", "📌", "🔎", "💡"])}
          {tool("Từ khóa động", "{}", "keyword", Object.keys(keywords))}
          {tool("Màu chữ", <u>A</u>, "foreColor", colors)}
          {tool("Màu nền", "▨", "hiliteColor", colors)}
          {tool("Bôi đậm", <TextB size={15} />, "bold")}
          {tool("In nghiêng", <TextItalic size={15} />, "italic")}
          {tool("Gạch ngang", <s>S</s>, "strikeThrough")}
          {tool("Gạch chân", <TextUnderline size={15} />, "underline")}
          {tool("Thụt vào", "⇥", "indent")}
          {tool("Lùi ra", "⇤", "outdent")}
          {tool("Danh sách có thứ tự", <ListNumbers size={15} />, "insertOrderedList")}
          {tool("Danh sách không có thứ tự", <ListBullets size={15} />, "insertUnorderedList")}
          {tool("Liên kết", <LinkSimple size={15} />, "createLink")}
          {tool("Chèn bảng", "▦", "table", ["2 × 2", "2 × 3", "3 × 3", "4 × 4", "5 × 5"])}
          {tool("Xóa liên kết", "⛓︎", "unlink")}
          {tool("Xóa định dạng", <i>Tx</i>, "removeFormat")}
          {tool("Căn chữ", <TextAlignLeft size={15} />, "justify", align)}
          {tool("Hoàn tác", "↶", "undo")}
          {tool("Quay lại", "↷", "redo")}
          {tool("Phóng to", <FitToScreen size={15} />, "zoom")}
        </div>
      )}
      {dictation === "failed" && (
        <div role="alert" className={ui.error}>
          Không nhận được giọng nói. Hãy kiểm tra quyền micrô và thử lại.
        </div>
      )}
      {inline ? (
        <div className={inline.className}>
          <button type="button" aria-label={inline.toolbarLabel} title={inline.toolbarLabel}
            aria-expanded={expanded} onMouseDown={event => event.preventDefault()}
            onClick={() => {
              show("");
              maximize(false);
              expand(!expanded);
            }}>
            {expanded ? <CaretDown size={15} /> : <CaretUp size={15} />}
          </button>
          {field}
          {inline.attachment}
          <inline.InsertMenu insert={value => apply("insertText", value)} />
          {inline.submit}
        </div>
      ) : field}
    </div>
  );
}
