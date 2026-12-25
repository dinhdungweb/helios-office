"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyleKit } from "@tiptap/extension-text-style";
import { TableKit } from "@tiptap/extension-table";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  Mic01Icon,
  TextFontIcon,
  TextColorIcon,
  Happy01Icon,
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
  Table01Icon,
  Unlink01Icon,
  TextClearIcon,
  TextAlignLeft01Icon,
  Undo02Icon,
  Redo02Icon,
  ArrowExpand01Icon,
  ArrowShrink01Icon,
  TextIcon
} from "@hugeicons/core-free-icons";
import css from "./warning.module.css";

export type MailHandle = { insert: (text: string) => void };
type Props = { value: string; onChange: (s: string) => void; openKeys: () => void };
const alignments = { left: "Căn trái", center: "Căn giữa", right: "Căn phải", justify: "Căn đều" };
const sizes = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 48, 72];
const fonts = ["Arial", "Calibri", "Courier New", "Georgia", "Helvetica", "Roboto", "Tahoma", "Times New Roman", "Verdana"];
const colors =
  "000000 434343 666666 999999 cccccc ffffff b71c1c f4511e ff8f00 ffb300 388e3c 0097a7 1565c0 3949ab 6a1b9a 880e4f e57373 ffd54f 81c784 64b5f6".split(
    " "
  );
type Recognition = {
  lang: string;
  processLocally: boolean;
  start: () => void;
  abort: () => void;
  onresult: (e: { results: { transcript: string }[][] }) => void;
  onend: () => void;
  onerror: () => void;
};
export const WarningEmail = forwardRef<MailHandle, Props>(function WarningEmail({ value, onChange, openKeys }, ref) {
  const [menu, setMenu] = useState(""),
    [full, zoom] = useState(false),
    [url, setUrl] = useState(""),
    [error, fail] = useState(""),
    [listening, listen] = useState(false);
  const root = useRef<HTMLDivElement>(null),
    speech = useRef<Recognition | null>(null);
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    content: value,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: false, protocols: ["mailto"] } }),
      TextStyleKit,
      TextAlign.configure({ types: ["paragraph", "heading"] }),
      TableKit
    ],
    editorProps: { attributes: { role: "textbox", "aria-label": "Nội dung", "aria-multiline": "true" } },
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? "" : editor.getHTML())
  });
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setMenu("");
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (menu) setMenu("");
        else zoom(false);
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [menu]);
  useEffect(() => () => speech.current?.abort(), []);
  const insert = (text: string) => {
    editor?.chain().focus().insertContent({ type: "text", text }).run();
    setMenu("");
  };
  useImperativeHandle(ref, () => ({ insert }));
  if (!editor) return null;
  const run = () => editor.chain().focus();
  const dictate = async () => {
    if (listening) {
      speech.current?.abort();
      return;
    }
    const Voice = (
      window as typeof window & {
        SpeechRecognition?: {
          new (): Recognition;
          available?: (v: { langs: string[]; processLocally: boolean }) => Promise<string>;
        };
      }
    ).SpeechRecognition;
    try {
      if ((await Voice?.available?.({ langs: ["vi-VN"], processLocally: true })) !== "available" || !Voice) {
        fail("Trình duyệt chưa có nhận dạng tiếng Việt trên thiết bị.");
        return;
      }
      const r = new Voice();
      speech.current = r;
      r.lang = "vi-VN";
      r.processLocally = true;
      r.onresult = (e) => insert(e.results[0][0].transcript);
      r.onend = () => listen(false);
      r.onerror = () => fail("Không thể nhận dạng giọng nói.");
      r.start();
      listen(true);
    } catch {
      listen(false);
      fail("Không thể bật nhập giọng nói trên thiết bị.");
    }
  };
  const tool = (label: string, icon: IconSvgElement, action?: () => unknown, active?: boolean) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active || menu === label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        fail("");
        setMenu(!action && menu !== label ? label : "");
        action?.();
      }}
    >
      <HugeiconsIcon icon={icon} size={15} strokeWidth={1.55} />
    </button>
  );
  const choose = (label: string, action: () => void) => (
    <button
      key={label}
      onClick={() => {
        action();
        setMenu("");
      }}
    >
      {label}
    </button>
  );
  return (
    <div ref={root} className={css.mail} data-full={full}>
      <div className={css.tools} role="toolbar" aria-label="Soạn email">
        {tool("Chuyển giọng nói thành văn bản", Mic01Icon, dictate, listening)}
        {tool("Cỡ chữ", TextFontIcon)}
        {tool("Phông chữ", TextIcon)}
        {tool("Emoji", Happy01Icon)}
        {tool("Từ khóa động", TextVariableFrontIcon, openKeys)}
        {tool("Màu chữ", TextColorIcon)}
        {tool("Màu nền", PaintBucketIcon)}
        {tool("Bôi đậm", TextBoldIcon, () => run().toggleBold().run(), editor.isActive("bold"))}
        {tool("In nghiêng", TextItalicIcon, () => run().toggleItalic().run(), editor.isActive("italic"))}
        {tool("Gạch ngang", TextStrikethroughIcon, () => run().toggleStrike().run(), editor.isActive("strike"))}
        {tool("Gạch chân", TextUnderlineIcon, () => run().toggleUnderline().run(), editor.isActive("underline"))}
        {tool("Thụt vào", ListIndentIncreaseIcon, () =>
          editor.isActive("listItem") ? run().sinkListItem("listItem").run() : run().setBlockquote().run()
        )}
        {tool("Lùi ra", ListIndentDecreaseIcon, () =>
          editor.isActive("listItem") ? run().liftListItem("listItem").run() : run().unsetBlockquote().run()
        )}
        {tool(
          "Danh sách có thứ tự",
          LeftToRightListNumberIcon,
          () => run().toggleOrderedList().run(),
          editor.isActive("orderedList")
        )}
        {tool(
          "Danh sách không có thứ tự",
          LeftToRightListBulletIcon,
          () => run().toggleBulletList().run(),
          editor.isActive("bulletList")
        )}
        {tool(
          "Liên kết",
          Link02Icon,
          () => {
            setUrl(editor.getAttributes("link").href || "");
            setMenu(menu === "Liên kết" ? "" : "Liên kết");
          },
          editor.isActive("link")
        )}
        {tool("Chèn bảng", Table01Icon)}
        {tool("Xóa liên kết", Unlink01Icon, () => run().extendMarkRange("link").unsetLink().run())}
        {tool("Xóa định dạng", TextClearIcon, () => run().unsetAllMarks().clearNodes().run())}
        {tool("Căn chữ", TextAlignLeft01Icon, undefined, true)}
        {tool("Hoàn tác", Undo02Icon, () => run().undo().run(), editor.can().undo())}
        {tool("Quay lại", Redo02Icon, () => run().redo().run(), editor.can().redo())}
        {tool(full ? "Thu nhỏ" : "Phóng to", full ? ArrowShrink01Icon : ArrowExpand01Icon, () => zoom(!full))}
        {menu && (
          <div className={css.mailPop} aria-label={menu}>
            {menu === "Cỡ chữ" &&
              sizes.map((n) =>
                choose(String(n), () =>
                  run()
                    .setFontSize(n + "px")
                    .run()
                )
              )}
            {menu === "Phông chữ" && fonts.map((f) => choose(f, () => run().setFontFamily(f).run()))}
            {menu === "Emoji" && Array.from("😀😊😍👍👏🙏🎉📅📌✅🔔⚠").map((e) => choose(e, () => insert(e)))}
            {menu === "Căn chữ" && Object.entries(alignments).map(([k, v]) => choose(v, () => run().setTextAlign(k).run()))}
            {menu === "Chèn bảng" && (
              <>
                {[2, 3, 4, 5].map((n) =>
                  choose(n + " × " + n, () => run().insertTable({ rows: n, cols: n, withHeaderRow: false }).run())
                )}
                {editor.isActive("table") && (
                  <>
                    {choose("Thêm hàng", () => run().addRowAfter().run())}
                    {choose("Thêm cột", () => run().addColumnAfter().run())}
                    {choose("Xóa hàng", () => run().deleteRow().run())}
                    {choose("Xóa cột", () => run().deleteColumn().run())}
                    {choose("Xóa bảng", () => run().deleteTable().run())}
                  </>
                )}
              </>
            )}
            {(menu === "Màu nền" || menu === "Màu chữ") && (
              <>
                {colors.map((c) => (
                  <button
                    aria-label={"#" + c}
                    key={c}
                    style={{ background: "#" + c }}
                    onClick={() => {
                      if (menu === "Màu chữ")
                        run()
                          .setColor("#" + c)
                          .run();
                      else
                        run()
                          .setBackgroundColor("#" + c)
                          .run();
                      setMenu("");
                    }}
                  />
                ))}
                {choose("Mặc định", () => (menu === "Màu chữ" ? run().unsetColor().run() : run().unsetBackgroundColor().run()))}
              </>
            )}
            {menu === "Liên kết" && (
              <>
                <input
                  aria-label="Địa chỉ liên kết"
                  placeholder="https://"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                />
                <button
                  onClick={() => {
                    if (!/^(https?:\/\/|mailto:)[^\s{}]+$/i.test(url)) return fail("Chỉ hỗ trợ HTTP, HTTPS hoặc mailto.");
                    const cmd = run().extendMarkRange("link").setLink({ href: url });
                    if (editor.state.selection.empty && !editor.isActive("link"))
                      cmd.insertContent({ type: "text", text: url });
                    cmd.run();
                    setMenu("");
                    fail("");
                  }}
                >
                  Đồng ý
                </button>
              </>
            )}
          </div>
        )}
      </div>
      {error && <small role="alert">{error}</small>}
      <EditorContent editor={editor} className={css.writing} />
    </div>
  );
});
