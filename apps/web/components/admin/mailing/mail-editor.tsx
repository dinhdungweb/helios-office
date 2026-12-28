"use client";
import { useEffect, useLayoutEffect, useState, useRef } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import { MailFormatting } from "./mail-formatting";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyleKit } from "@tiptap/extension-text-style";
import { TableKit } from "@tiptap/extension-table";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  Folder01Icon,
  GridViewIcon,
  Image01Icon,
  CodeIcon,
  SignatureIcon,
  Heading01Icon,
  TextFontIcon,
  TextColorIcon,
  TextVariableFrontIcon,
  PaintBucketIcon,
  TextBoldIcon,
  TextItalicIcon,
  TextStrikethroughIcon,
  TextUnderlineIcon,
  ListIndentIncreaseIcon,
  ListIndentDecreaseIcon,
  LeftToRightListNumberIcon,
  LeftToRightListBulletIcon,
  Link02Icon,
  Unlink01Icon,
  TextClearIcon,
  TextAlignLeft01Icon,
  Undo02Icon,
  Redo02Icon,
  ArrowExpand01Icon,
  ArrowShrink01Icon,
} from "@hugeicons/core-free-icons";
import Image from "@tiptap/extension-image";
import { MailBlocks, mailColumns, MailPalette, LayoutTable, LayoutCell } from "./mail-tools";
import { FileText, GearSix, X, Check } from "@/lib/icons";
import { Field, Modal, Select } from "./mail-form";
import { MailKeywords } from "./mail-keywords";
import { type Card, type Filters, objects, topics, objectGroups, libraryRows, mailPreviewHead } from "./mail-library";
import { mailTemplates } from "./mail-actions";
import css from "./mail.module.css";

const fonts = [
  "Arial",
  "Times New Roman",
  "Georgia",
  "Courier New",
  "Verdana",
  "Tahoma",
  "Trebuchet MS",
  "Impact",
  "Comic Sans MS",
];
const align = { left: "Căn trái", right: "Căn phải", justify: "Căn đều", center: "Căn giữa" };
function Library({ close, insert }: { close: () => void; insert: (item: Card) => void }) {
  const [rows, set] = useState<Card[]>([]),
    [selected, inspect] = useState<Card>(),
    [tab, pick] = useState(0),
    [status, report] = useState("Đang tải…");
  const [filters, update] = useState<Filters[]>(() =>
    Array.from({ length: 3 }, () => ({ term: "", object: "", topic: "" })),
  );
  const active = filters[tab];
  const change = (patch: Partial<Filters>) =>
    update((prev) => prev.map((f, i) => (i === tab ? { ...f, ...patch } : f)));
  const lastCard = useRef<HTMLButtonElement | null>(null);
  const library = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLElement>(null);
  // The reader follows the filtered grid, even when the grid scrolls outside the dialog.
  useLayoutEffect(() => {
    const grid = library.current;
    const reader = preview.current;
    if (!grid || !reader) return;
    const sync = () => {
      reader.style.setProperty("--library-height", grid.offsetHeight + "px");
      reader.style.setProperty("--library-width", grid.clientWidth + "px");
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [selected]);
  const back = () => {
    inspect(undefined);
    requestAnimationFrame(() => lastCard.current?.focus({ preventScroll: true }));
  };
  useEffect(() => {
    mailTemplates()
      .then((all) => {
        set(all.filter((v) => !v.id.startsWith("wage.")));
        report("");
      })
      .catch(() => report("Không thể tải thư viện mẫu."));
  }, []);
  const cards = libraryRows(rows, tab, active);
  return (
    <Modal title="Chọn email mẫu để soạn thảo" close={close}>
      <div
        ref={library}
        className={css.library}
        onKeyDown={(e) => {
          if (selected && e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            back();
          }
        }}
      >
        <nav aria-label="Nguồn email mẫu">
          {["Mẫu của tôi", "Mẫu sẵn từ Helios Office", "Mẫu được chia sẻ"].map((s, i) => (
            <button
              type="button"
              key={s}
              aria-pressed={i === tab}
              onClick={() => {
                inspect(undefined);
                pick(i);
              }}
            >
              {s}
            </button>
          ))}
        </nav>
        <div className={css.libraryBody} inert={!!selected} key={tab}>
          <div className={css.filters}>
            {tab !== 1 && (
              <div>
                Đối tượng
                <Select
                  clearable
                  placeholder="Chọn một"
                  label="Đối tượng"
                  options={["Tất cả", ...objects.filter((o) => o !== "Cơ hội" || rows.some((r) => r.object === o))]}
                  groups={objectGroups}
                  value={active.object}
                  set={(v) => change({ object: v === "Tất cả" ? "" : v })}
                />
              </div>
            )}
            <div>
              Chủ đề
              <Select
                clearable
                placeholder="Chọn một"
                label="Chủ đề"
                options={["Tất cả", ...topics]}
                value={active.topic}
                set={(v) => change({ topic: v === "Tất cả" ? "" : v })}
              />
            </div>
            <div>
              Tìm kiếm
              <input
                type="search"
                aria-label="Tìm theo tên..."
                placeholder="Tìm theo tên..."
                value={active.term}
                onChange={(e) => change({ term: e.target.value })}
              />
            </div>
          </div>
          {cards.length ? (
            <section className={css.libraryCards} aria-label="Danh sách email mẫu">
              {cards.map((c, i) => (
                <button
                  type="button"
                  key={i}
                  onClick={(e) => {
                    lastCard.current = e.currentTarget;
                    inspect(c);
                  }}
                >
                  <span>{c.name}</span>
                </button>
              ))}
            </section>
          ) : (
            <div className={css.noCards} role="status">
              <FileText size={28} weight="duotone" aria-hidden="true" />
              {(tab !== 1 && status) || "Không tìm thấy kết quả nào"}
            </div>
          )}
        </div>
        {selected && (
          <article ref={preview} className={css.libraryPreview} aria-label={selected.name}>
            <div>
              <strong title={selected.name}>{selected.name}</strong>
              <button
                autoFocus
                type="button"
                className={css.primary}
                onClick={() => {
                  insert(selected);
                  close();
                }}
              >
                Chọn mẫu này
              </button>
              <button type="button" aria-label="Quay lại danh sách mẫu" onClick={back}>
                <X size={20} />
              </button>
            </div>
            <iframe
              title="Nội dung email mẫu"
              sandbox=""
              referrerPolicy="no-referrer"
              srcDoc={mailPreviewHead + selected.html}
            />
          </article>
        )}
      </div>
    </Modal>
  );
}
const pref = "/api/user-preferences/mail.signatures";
type Signature = { name: string; text: string };
function Signatures({ insert, close, current }: { current: string; insert: (s: string) => void; close: () => void }) {
  const [rows, set] = useState<Signature[]>([]),
    [q, filter] = useState(""),
    [edit, show] = useState(false),
    [error, fail] = useState(""),
    [ready, loaded] = useState(false);
  useEffect(() => {
    fetch(pref, { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const { value } = await r.json();
        if (Array.isArray(value)) set(value.filter((v) => typeof v?.name === "string" && typeof v?.text === "string"));
        loaded(true);
      })
      .catch(() => fail("Không thể tải chữ ký."));
  }, []);
  async function save() {
    const res = await fetch(pref, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value: rows.filter((v) => v.name.trim() && v.text.trim()) }),
    }).catch(() => null);
    if (!res?.ok) return fail("Không thể lưu chữ ký.");
    close();
  }
  return edit ? (
    <Modal title="Quản lý chữ ký" close={close}>
      <div className={css.sendFields}>
        {rows.map((row, i) => (
          <div key={i}>
            <Field
              label="Tên chữ ký"
              value={row.name}
              set={(name) => set(rows.map((r) => (r === row ? { ...row, name } : r)))}
            />
            <textarea
              aria-label="Nội dung chữ ký"
              value={row.text}
              onChange={(e) => set(rows.map((r) => (r === row ? { ...row, text: e.target.value } : r)))}
            />
            <button onClick={() => set(rows.filter((r) => r !== row))}>Xóa</button>
          </div>
        ))}
        <button onClick={() => set([...rows, { name: "", text: "" }])}>+ Thêm chữ ký</button>
        {error}
      </div>
      <footer>
        <button className={css.primary} onClick={save}>
          Cập nhật
        </button>
        <button className={css.light} onClick={close}>
          Hủy bỏ
        </button>
      </footer>
    </Modal>
  ) : (
    <>
      {rows.length > 0 && (
        <input placeholder="Tìm kiếm" aria-label="Tìm kiếm chữ ký" value={q} onChange={(e) => filter(e.target.value)} />
      )}
      <button aria-pressed={!current} onClick={() => insert("")}>
        Không có chữ ký {!current && <Check size={15} />}
      </button>
      {rows
        .filter((r) => r.name.toLowerCase().includes(q.toLowerCase()))
        .map((r, i) => (
          <button key={i} aria-pressed={current === r.text} onClick={() => insert(r.text)}>
            {r.name}
          </button>
        ))}
      <hr />
      <button disabled={!ready} onClick={() => show(true)}>
        <GearSix size={15} />
        Quản lý chữ ký
      </button>
      {error}
    </>
  );
}
async function encode(file: File) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 10 * 1024 * 1024) throw Error();
  const bitmap = await createImageBitmap(file);
  try {
    const c = document.createElement("canvas");
    for (const width of [960, 640, 480, 320]) {
      const ratio = Math.min(1, width / Math.max(bitmap.width, bitmap.height));
      c.width = Math.max(1, Math.round(bitmap.width * ratio));
      c.height = Math.max(1, Math.round(bitmap.height * ratio));
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(bitmap, 0, 0, c.width, c.height);
      const data = c.toDataURL("image/jpeg", 0.82);
      if (data.length < 39000) return data;
    }
    throw Error();
  } finally {
    bitmap.close();
  }
}
export function MailEditor({
  value,
  set,
  object,
  onTemplate,
}: {
  onTemplate?: (item: Card) => void;
  value: string;
  set: (s: string) => void;
  object?: string;
}) {
  const [menu, toggle] = useState(""),
    [recent, remember] = useState(["#ffffff", "#000000", "#ff6600"]),
    [signed, selectSignature] = useState(""),
    [full, zoom] = useState(false),
    [source, code] = useState(false),
    [url, change] = useState(""),
    [upload, mode] = useState(true),
    [error, fail] = useState("");
  const root = useRef<HTMLDivElement>(null),
    last = useRef(value),
    pop = useRef<HTMLDivElement>(null),
    signature = useRef("");
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    content: value,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: false } }),
      TextStyleKit,
      MailFormatting,
      TextAlign.configure({ types: ["paragraph", "heading"] }),
      TableKit.configure({ table: false, tableCell: false }),
      LayoutTable,
      LayoutCell,
      Image.configure({ allowBase64: true, inline: true }),
    ],
    editorProps: { attributes: { role: "textbox", "aria-label": "Nội dung", "aria-multiline": "true" } },
    onUpdate: ({ editor: e }) => {
      last.current = e.isEmpty ? "" : e.getHTML();
      set(last.current);
    },
  });
  useEffect(() => {
    if (editor && !source && value !== last.current) {
      editor.commands.setContent(value, { emitUpdate: false });
      last.current = value;
    }
  }, [editor, value, source]);
  useEffect(() => {
    function outside(e: PointerEvent) {
      const target = e.target as Element;
      if (
        !root.current?.contains(target) ||
        (target.closest('[contenteditable="true"],textarea') && !target.closest("dialog"))
      )
        toggle("");
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape" && !root.current?.querySelector("dialog[open]") && (menu || full)) {
        e.preventDefault();
        if (menu) toggle("");
        else zoom(false);
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [menu, full]);
  useEffect(() => {
    if (!pop.current) return;
    const el = pop.current;
    const layout = () => {
      const b = root.current?.querySelector("[aria-pressed=true][data-popup]")?.getBoundingClientRect();
      if (!b) return;
      const w = el.offsetWidth,
        h = el.offsetHeight;
      const x = menu === "Chữ ký" ? b.right - w : b.left;
      const y = b.bottom + h <= innerHeight ? b.bottom : b.top >= h ? b.top - h - 2 : innerHeight - h;
      el.style.left = Math.max(0, Math.min(x, innerWidth - w)) + "px";
      el.style.top = Math.max(0, y) + "px";
    };
    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(el);
    window.addEventListener("resize", layout);
    window.addEventListener("scroll", layout, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", layout);
      window.removeEventListener("scroll", layout, true);
    };
  }, [menu]);
  if (!editor) return <div />;
  const e = editor,
    chain = () => e.chain().focus(),
    close = () => toggle("");
  function tool(title: string, icon: IconSvgElement, action?: () => void, active = false, allow = false) {
    return (
      <button
        type="button"
        title={title}
        aria-label={title}
        data-popup={!action || undefined}
        aria-pressed={active || menu === title}
        disabled={source && !allow}
        onMouseDown={(ev) => ev.preventDefault()}
        onClick={() => {
          fail("");
          change(title === "Liên kết" ? e.getAttributes("link").href || "" : "");
          mode(true);
          if (action) {
            close();
            action();
          } else toggle(menu === title ? "" : title);
        }}
      >
        <HugeiconsIcon icon={icon} size={15} />
      </button>
    );
  }
  function apply() {
    const href = url.trim();
    if (menu === "Chèn ảnh") {
      if (!/^https:\/\/[^\s{}]+$/i.test(href)) return fail("Nhập địa chỉ ảnh HTTPS.");
      chain().setImage({ src: href }).run();
    } else {
      if (!/^(?:https?:\/\/|mailto:)[^\s{}]+$/i.test(href)) return fail("Nhập đường dẫn hợp lệ.");
      const c = chain().extendMarkRange("link");
      if (e.state.selection.empty && !e.isActive("link"))
        c.insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run();
      else c.setLink({ href }).run();
    }
    close();
  }
  const popup = menu && !["Từ khóa động", "Thư viện mẫu", "Liên kết", "Chèn ảnh"].includes(menu);
  function sign(text: string) {
    const part = text
      ? "<p>" +
        text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replace(/\r?\n/g, "<br>") +
        "</p>"
      : "";
    const html = source ? value : e.getHTML();
    const updated =
      (signature.current && html.endsWith(signature.current) ? html.slice(0, -signature.current.length) : html) + part;
    signature.current = part;
    selectSignature(text);
    if (source) set(updated);
    else e.commands.setContent(updated);
    close();
  }
  return (
    <div ref={root} className={css.editor} data-zoom={full}>
      <div role="toolbar" aria-label="Soạn thảo email">
        {tool("Thư viện mẫu", Folder01Icon)}
        {tool("Khối dựng sẵn", GridViewIcon)}
        {tool("Từ khóa động", TextVariableFrontIcon)}
        <i />
        {tool("Chèn ảnh", Image01Icon)}
        {tool("Tiêu đề", Heading01Icon)}
        {tool("Phông chữ", TextFontIcon)}
        {tool("Bôi đậm", TextBoldIcon, () => chain().toggleBold().run(), e.isActive("bold"))}
        {tool("In nghiêng", TextItalicIcon, () => chain().toggleItalic().run(), e.isActive("italic"))}
        {tool("Gạch ngang", TextStrikethroughIcon, () => chain().toggleStrike().run(), e.isActive("strike"))}
        {tool("Gạch chân", TextUnderlineIcon, () => chain().toggleUnderline().run(), e.isActive("underline"))}
        {tool("Màu chữ", TextColorIcon)}
        {tool("Màu nền", PaintBucketIcon)}
        {tool("Liên kết", Link02Icon)}
        {tool("Xóa liên kết", Unlink01Icon, () => chain().extendMarkRange("link").unsetLink().run())}
        {tool(
          "Danh sách có thứ tự",
          LeftToRightListNumberIcon,
          () => chain().toggleOrderedList().run(),
          e.isActive("orderedList"),
        )}
        {tool(
          "Danh sách không có thứ tự",
          LeftToRightListBulletIcon,
          () => chain().toggleBulletList().run(),
          e.isActive("bulletList"),
        )}
        {tool("Căn chữ", TextAlignLeft01Icon)}
        {tool("Thụt vào", ListIndentIncreaseIcon, () =>
          e.isActive("listItem") ? chain().sinkListItem("listItem").run() : chain().wrapIn("blockquote").run(),
        )}
        {tool("Lùi ra", ListIndentDecreaseIcon, () =>
          e.isActive("listItem") ? chain().liftListItem("listItem").run() : chain().lift("blockquote").run(),
        )}
        {tool("Xóa định dạng", TextClearIcon, () => chain().unsetAllMarks().clearNodes().run())}
        {tool("Hoàn tác", Undo02Icon, () => chain().undo().run())}
        {tool("Quay lại", Redo02Icon, () => chain().redo().run())}
        {tool("Chỉnh sửa HTML", CodeIcon, () => code(!source), source, true)}
        {tool(
          full ? "Thu nhỏ" : "Phóng to",
          full ? ArrowShrink01Icon : ArrowExpand01Icon,
          () => zoom(!full),
          full,
          true,
        )}
        {tool("Chữ ký", SignatureIcon, undefined, false, true)}
      </div>
      {source ? (
        <textarea
          className={css.source}
          aria-label="Chỉnh sửa HTML"
          value={value}
          onChange={(ev) => set(ev.target.value)}
        />
      ) : (
        <EditorContent className={css.rich} editor={editor} />
      )}
      {menu === "Từ khóa động" && (
        <MailKeywords object={object} close={close} insert={(token) => chain().insertContent(token).run()} />
      )}
      {menu === "Thư viện mẫu" && (
        <Library
          close={close}
          insert={(item) => {
            signature.current = "";
            selectSignature("");
            if (chain().setContent(item.html).run()) onTemplate?.(item);
          }}
        />
      )}
      {popup && (
        <div
          ref={pop}
          className={css.editorPopup}
          data-kind={menu}
          onClick={(ev) => {
            if (["Tiêu đề", "Phông chữ", "Căn chữ"].includes(menu) && (ev.target as Element).closest("button")) close();
          }}
        >
          {menu === "Phông chữ" &&
            fonts.map((font) => (
              <button style={{ fontFamily: font }} key={font} onClick={() => chain().setFontFamily(font).run()}>
                {font}
              </button>
            ))}
          {menu === "Tiêu đề" &&
            ([6, 5, 4, 3, 2, 1] as const).map((level) => (
              <button
                key={level}
                style={{ fontSize: [0, 28, 21, 16.38, 14, 11.62, 9.38][level] }}
                onClick={() => chain().toggleHeading({ level }).run()}
              >
                Tiêu đề {level}
              </button>
            ))}
          {menu === "Căn chữ" &&
            Object.entries(align).map(([key, name]) => (
              <button key={key} onClick={() => chain().setTextAlign(key).run()}>
                {name}
              </button>
            ))}
          {menu.startsWith("Màu ") && (
            <MailPalette
              key={menu}
              recent={recent}
              remember={remember}
              apply={(color) => {
                const c = chain();
                if (menu === "Màu chữ") {
                  if (color) c.setColor(color);
                  else c.unsetColor();
                } else {
                  if (color) c.setBackgroundColor(color);
                  else c.unsetBackgroundColor();
                }
                c.run();
                close();
              }}
            />
          )}
          {menu === "Khối dựng sẵn" && (
            <MailBlocks
              pick={(n) => {
                if (n) chain().insertContent(mailColumns(n)).run();
                else chain().setHorizontalRule().run();
                close();
              }}
            />
          )}
          {menu === "Chữ ký" && <Signatures current={signed} insert={sign} close={close} />}
        </div>
      )}
      {menu === "Liên kết" && (
        <Modal title={menu} close={close}>
          <div className={css.linkFields}>
            <Field label="Đường dẫn" required value={url} set={change} />
            {error && <p role="alert">{error}</p>}
          </div>
          <footer>
            <button className={css.primary} onClick={apply}>
              Cập nhật
            </button>
            <button className={css.light} onClick={close}>
              Hủy bỏ
            </button>
          </footer>
        </Modal>
      )}
      {menu === "Chèn ảnh" && (
        <Modal title={menu} close={close}>
          <div className={css.imageForm}>
            <nav>
              <button
                aria-pressed={upload}
                onClick={() => {
                  mode(true);
                  fail("");
                }}
              >
                Tải lên
              </button>
              <button
                aria-pressed={!upload}
                onClick={() => {
                  mode(false);
                  fail("");
                }}
              >
                Địa chỉ (URL)
              </button>
              <button aria-label="Đóng cửa sổ ảnh" onClick={close}>
                <X size={18} />
              </button>
            </nav>
            {upload ? (
              <label className={css.drop}>
                Click vào đây để tải ảnh lên
                <input
                  aria-label="Chọn ảnh tải lên"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={async (ev) => {
                    const file = ev.target.files?.[0];
                    if (!file) return;
                    try {
                      const src = await encode(file);
                      if (src.length + value.length > 49800) return fail("Nội dung email quá dài để chèn thêm ảnh.");
                      chain().setImage({ src, alt: file.name }).run();
                      close();
                    } catch {
                      fail("Chọn ảnh JPG, PNG hoặc WebP nhỏ hơn 10 MB.");
                    }
                  }}
                />
              </label>
            ) : (
              <div>
                <input
                  type="url"
                  aria-label="Địa chỉ ảnh"
                  placeholder="Nhập URL của hình ảnh vào đây"
                  value={url}
                  onChange={(ev) => change(ev.target.value)}
                />
                <button className={css.primary} onClick={apply}>
                  Chèn vào
                </button>
              </div>
            )}
            {error && <p role="alert">{error}</p>}
          </div>
        </Modal>
      )}
    </div>
  );
}
