"use client";
import { useState, useRef, useEffect } from "react";
import { Table, TableCell } from "@tiptap/extension-table";
import { noticeStyle } from "./mail-library";
import css from "./mail.module.css";

export const LayoutTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      notice: {
        default: false,
        parseHTML: (el) => el.hasAttribute("data-mail-notice"),
        renderHTML: (attrs) =>
          attrs.notice
            ? {
                "data-mail-notice": "",
                width: "100%",
                align: "center",
                cellpadding: "40",
                cellspacing: "0",
                style: noticeStyle,
              }
            : {},
      },
      layout: {
        default: false,
        parseHTML: (el) => el.hasAttribute("data-mail-block"),
        renderHTML: (attrs) =>
          attrs.layout ? { "data-mail-block": "", width: "100%", cellspacing: "0", cellpadding: "0" } : {},
      },
    };
  },
});
export const LayoutCell = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      layoutWidth: {
        default: null,
        parseHTML: (el) => (el.closest("table[data-mail-block]") ? el.getAttribute("width") : null),
        renderHTML: (attrs) => (attrs.layoutWidth ? { width: attrs.layoutWidth, align: "left", valign: "top" } : {}),
      },
    };
  },
});
export function mailColumns(count: number) {
  const width = ["", "100%", "50%", "33.33%"][count];
  return (
    '<table data-mail-block="" width="100%" cellpadding="0" cellspacing="0"><tbody><tr>' +
    Array.from(
      { length: count },
      (_, index) =>
        '<td width="' +
        width +
        '" align="left" valign="top"><h1>Title ' +
        (index + 1) +
        "</h1><p>Nhập nội dung cho cột này. Bạn có thể thay văn bản mẫu, chèn ảnh hoặc thêm từ khóa động để cá nhân hóa email.</p></td>",
    ).join("") +
    "</tr></tbody></table><p></p>"
  );
}
export function MailBlocks({ pick }: { pick: (count: number) => void }) {
  const [section, set] = useState(-1),
    [pos, position] = useState({ left: 0, top: 0 });
  const box = useRef<HTMLDivElement>(null);
  function open(index: number) {
    const row = box.current?.children[index].getBoundingClientRect();
    if (!row) return;
    const x = row.right + 12,
      h = index ? 62 : 138;
    position({
      left: x + 240 <= innerWidth ? x : Math.max(0, row.left - 252),
      top: Math.max(0, Math.min(row.top, innerHeight - h)),
    });
    set(index);
  }
  return (
    <div
      className={css.blocks}
      ref={box}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") {
          set(-1);
          (box.current?.children[section] as HTMLElement)?.focus();
        }
      }}
    >
      {["Khung dựng sẵn", "Thành phần khác"].map((label, i) => (
        <button
          key={label}
          aria-expanded={section === i}
          onPointerEnter={() => open(i)}
          onClick={() => open(i)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") {
              open(i);
              requestAnimationFrame(() =>
                box.current?.querySelector<HTMLButtonElement>(":scope > div > button")?.focus(),
              );
            }
          }}
        >
          {label}
        </button>
      ))}
      {section >= 0 && (
        <div className={css.blockList} style={pos}>
          {section === 0 ? (
            ["Một cột", "Hai cột", "Ba cột"].map((label, i) => (
              <button key={label} onClick={() => pick(i + 1)}>
                {label}
              </button>
            ))
          ) : (
            <button onClick={() => pick(0)}>Dòng ngăn cách</button>
          )}
        </div>
      )}
    </div>
  );
}

const colors =
  "000000 434343 666666 999999 b7b7b7 cccccc d9d9d9 efefef f3f3f3 ffffff b71c1c e64a19 ff8f00 827717 388e3c 00838f 1565c0 3949ab 6a1b9a 880e4f d32f2f f4511e ffb300 908a1e 43a047 0097a7 1e88e5 3f51b5 8e24aa ad1457 f44336 ff7043 ffc107 9e9d24 4caf50 00acc1 2196f3 5c6bc0 ab47bc c2185b e57373 ffab91 ffd54f cddc39 81c784 4dd0e1 64b5f6 9fa8da ce93d8 f06292 f4c7c3 ffccbc ffecb3 f0f4c3 c8e6c9 b2ebf2 bbdefb c5cae9 e1bee7 f8bbd0".split(
    " ",
  );
const hex = /^#[a-f0-9]{6}$/i;
export function MailPalette({
  apply,
  recent,
  remember,
}: {
  apply: (value: string) => void;
  recent: string[];
  remember: (recent: string[]) => void;
}) {
  const [manual, show] = useState(false),
    [value, set] = useState(""),
    [error, fail] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = picker.current;
    if (!el) return;
    const choose = () => {
      set(el.value);
      show(true);
      fail(false);
    };
    el.addEventListener("change", choose);
    return () => el.removeEventListener("change", choose);
  }, []);
  function submit() {
    const selected = value.trim().toLowerCase();
    if (!hex.test(selected)) return fail(true);
    remember([selected, ...recent.filter((c) => c !== selected)].slice(0, 4));
    apply(selected);
  }
  function swatch(color: string) {
    return (
      <button
        key={color}
        aria-label={color}
        title={color}
        style={{ backgroundColor: color }}
        onClick={() => apply(color)}
      />
    );
  }
  return (
    <div className={css.colors}>
      <div>
        <button onClick={() => apply("")}>Để trống</button>
        <button onClick={() => apply("transparent")}>Trong suốt</button>
        <button onClick={() => show(!manual)}>Nhập tay</button>
      </div>
      <div className={css.palette}>{colors.map((c) => swatch("#" + c))}</div>
      <div>
        <span>Tùy chỉnh</span>
        {recent.map(swatch)}
        <button
          aria-label="Thêm màu"
          onClick={() => {
            show(true);
            set("");
            fail(false);
          }}
        >
          +
        </button>
      </div>
      <div>
        <span>Dải màu</span>
        <input type="color" ref={picker} aria-label="Dải màu" defaultValue="#ffffff" />
      </div>
      {manual && (
        <section className={css.hexBox}>
          <label>
            Mã màu
            <input
              autoFocus
              aria-label="Mã màu"
              placeholder="#xxxxxx"
              value={value}
              onChange={(e) => {
                set(e.target.value);
                fail(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  submit();
                }
              }}
            />
          </label>
          {error && <p role="alert">Nhập mã màu gồm dấu # và 6 ký tự thập lục phân.</p>}
          <button className={css.primary} onClick={submit}>
            Cập nhật
          </button>
          <button className={css.light} onClick={() => show(false)}>
            Hủy bỏ
          </button>
        </section>
      )}
    </div>
  );
}
