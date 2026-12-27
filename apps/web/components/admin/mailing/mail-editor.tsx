"use client";
import { useEffect, useState, useRef } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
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
import { Field, Modal, Select } from "./mail-form";
import { MailKeywords } from "./mail-keywords";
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
const palettes =
  "000000 434343 666666 999999 cccccc ffffff b71c1c f4511e ff8f00 ffb300 388e3c 0097a7 1565c0 3949ab 6a1b9a 880e4f e57373 ffd54f 81c784 64b5f6".split(
    " ",
  );
type Card = { name: string; topic: string; object: string; html: string; mine?: boolean };
const starters: Card[] = [
  {
    name: "Chúc mừng sinh nhật",
    object: "Hồ sơ nhân sự",
    topic: "Sinh nhật",
    html: "<h2>Chúc mừng sinh nhật {name}!</h2><p>Chúc bạn một tuổi mới nhiều niềm vui và sức khỏe.</p>",
  },
  {
    name: "Thông báo lịch phỏng vấn",
    object: "Hồ sơ ứng viên",
    topic: "Thông báo",
    html: "<h2>Thư mời phỏng vấn</h2><p>Chào {name},</p><p>Cảm ơn bạn đã ứng tuyển. Vui lòng xác nhận lịch phỏng vấn qua email này.</p>",
  },
];
function Library({ close, insert }: { close: () => void; insert: (html: string) => void }) {
  const [rows, set] = useState<Card[]>([]),
    [term, filter] = useState(""),
    [object, choose] = useState(""),
    [topic, select] = useState(""),
    [tab, pick] = useState(0),
    [status, report] = useState("Đang tải…");
  useEffect(() => {
    mailTemplates()
      .then((all) => {
        set(all.filter((v) => !v.id.startsWith("wage.")));
        report("");
      })
      .catch(() => report("Không thể tải thư viện mẫu."));
  }, []);
  const group = tab === 1 ? starters : rows.filter((r) => (tab === 0 ? r.mine : !r.mine));
  const cards = group.filter(
    (r) =>
      (!object || r.object === object) &&
      (!topic || r.topic === topic) &&
      r.name.toLowerCase().includes(term.trim().toLowerCase()),
  );
  return (
    <Modal title="Chọn email mẫu để soạn thảo" close={close}>
      <div className={css.library}>
        <nav>
          {["Mẫu của tôi", "Mẫu sẵn từ Helios Office", "Mẫu được chia sẻ"].map((s, i) => (
            <button
              key={s}
              aria-pressed={i === tab}
              onClick={() => {
                pick(i);
                choose("");
                select("");
                filter("");
              }}
            >
              {s}
            </button>
          ))}
        </nav>
        <div>
          <Select
            label="Đối tượng"
            options={["Tất cả", ...new Set(group.map((c) => c.object).filter(Boolean))]}
            value={object}
            set={(v) => choose(v === "Tất cả" ? "" : v)}
          />
          <Select
            label="Chủ đề"
            options={["Tất cả", ...new Set(group.map((c) => c.topic).filter(Boolean))]}
            value={topic}
            set={(v) => select(v === "Tất cả" ? "" : v)}
          />
          <Field label="Tìm theo tên..." value={term} set={filter} />
        </div>
        <section>
          {cards.map((c, i) => (
            <button
              key={i}
              onClick={() => {
                insert(c.html);
                close();
              }}
            >
              <iframe
                title={c.name}
                sandbox=""
                tabIndex={-1}
                srcDoc={
                  "<meta http-equiv='Content-Security-Policy' content=\"default-src 'none'; style-src 'unsafe-inline'; img-src data:\">" +
                  c.html
                }
              />
              {c.name}
            </button>
          ))}
          {!cards.length && (status || "Không có dữ liệu")}
        </section>
      </div>
    </Modal>
  );
}
const pref = "/api/user-preferences/mail.signatures";
type Signature = { name: string; text: string };
function Signatures({ insert, close }: { insert: (s: string) => void; close: () => void }) {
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
      <input placeholder="Tìm kiếm" aria-label="Tìm kiếm chữ ký" value={q} onChange={(e) => filter(e.target.value)} />
      <button onClick={() => insert("")}>Không có chữ ký</button>
      {rows
        .filter((r) => r.name.toLowerCase().includes(q.toLowerCase()))
        .map((r, i) => (
          <button key={i} onClick={() => insert(r.text)}>
            {r.name}
          </button>
        ))}
      <hr />
      <button disabled={!ready} onClick={() => show(true)}>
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
export function MailEditor({ value, set, object }: { value: string; set: (s: string) => void; object?: string }) {
  const [menu, toggle] = useState(""),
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
      TextAlign.configure({ types: ["paragraph", "heading"] }),
      TableKit,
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
      if (!root.current?.contains(e.target as Node)) toggle("");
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
      el.style.left = Math.max(4, Math.min(b.left, window.innerWidth - el.offsetWidth - 5)) + "px";
      el.style.top = Math.max(4, Math.min(b.bottom + 4, window.innerHeight - el.offsetHeight - 6)) + "px";
    };
    layout();
    window.addEventListener("resize", layout);
    window.addEventListener("scroll", layout, true);
    return () => {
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
      {menu === "Thư viện mẫu" && <Library close={close} insert={(html) => chain().insertContent(html).run()} />}
      {popup && (
        <div
          ref={pop}
          className={css.editorPopup}
          onClick={(ev) => {
            if (menu !== "Chữ ký" && (ev.target as Element).closest("button")) close();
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
                style={{ fontSize: 24 - level * 2 }}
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
            <div className={css.palette}>
              {palettes.map((hex) => (
                <button
                  key={hex}
                  aria-label={"#" + hex}
                  style={{ backgroundColor: "#" + hex }}
                  onClick={() =>
                    menu === "Màu chữ"
                      ? chain()
                          .setColor("#" + hex)
                          .run()
                      : chain()
                          .setBackgroundColor("#" + hex)
                          .run()
                  }
                />
              ))}
            </div>
          )}
          {menu === "Khối dựng sẵn" && (
            <>
              <strong>Khung dựng sẵn</strong>
              {[1, 2, 3].map((cols) => (
                <button key={cols} onClick={() => chain().insertTable({ rows: 1, cols, withHeaderRow: false }).run()}>
                  {cols} cột
                </button>
              ))}
              <strong>Thành phần khác</strong>
              <button onClick={() => chain().setHorizontalRule().run()}>Đường phân cách</button>
            </>
          )}
          {menu === "Chữ ký" && <Signatures insert={sign} close={close} />}
        </div>
      )}
      {(menu === "Liên kết" || menu === "Chèn ảnh") && (
        <Modal title={menu} close={close}>
          <div className={css.sendFields}>
            {menu === "Chèn ảnh" && (
              <nav>
                <button aria-pressed={upload} onClick={() => mode(true)}>
                  Tải lên
                </button>
                <button aria-pressed={!upload} onClick={() => mode(false)}>
                  Địa chỉ (URL)
                </button>
              </nav>
            )}
            {menu === "Chèn ảnh" && upload ? (
              <label className={css.drop}>
                Click vào đây để tải ảnh lên
                <input
                  hidden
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
              <Field label="Đường dẫn" required value={url} set={change} />
            )}
            {error && <p role="alert">{error}</p>}
          </div>
          <footer>
            {!(menu === "Chèn ảnh" && upload) && (
              <button className={css.primary} onClick={apply}>
                Cập nhật
              </button>
            )}
            <button className={css.light} onClick={close}>
              Hủy bỏ
            </button>
          </footer>
        </Modal>
      )}
    </div>
  );
}
