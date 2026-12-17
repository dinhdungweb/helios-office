"use client";

import { useId, useRef, useState } from "react";
import { Eye, ListBullets, TextB, TextItalic } from "@/lib/icons";

// A small formatting subset rendered as React text nodes, with no HTML or external links.
function InlineDescription({ text }: { text: string }) {
  return text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g).map((chunk, index) => {
    if (index % 2 === 0) return chunk;
    return chunk.startsWith("**")
      ? <strong key={index}>{chunk.slice(2, -2)}</strong>
      : <em key={index}>{chunk.slice(1, -1)}</em>;
  });
}

export function RequestDescriptionText({ value }: { value: string }) {
  const blocks = value.split(/\n+/).reduce<{ list: boolean; lines: string[] }[]>((current, line) => {
    const list = line.startsWith("- ");
    const tail = current.at(-1);
    if (list && tail?.list) tail.lines.push(line.slice(2));
    else current.push({ list, lines: [list ? line.slice(2) : line] });
    return current;
  }, []);

  return (
    <div className="request-description-text">
      {blocks.map(({ list, lines }, index) => list
        ? <ul key={index}>{lines.map((line, item) => <li key={item}><InlineDescription text={line} /></li>)}</ul>
        : <p key={index}><InlineDescription text={lines[0]} /></p>)}
    </div>
  );
}

export function RequestDescription({ value, onChange, onFormat, formatted, required }: {
  required?: boolean;
  value: string;
  onChange: (value: string) => void;
  onFormat: () => void;
  formatted: boolean;
}) {
  const id = useId();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState(false);
  const maxLength = 5000;

  function format(mode: "bold" | "italic" | "list") {
    const input = textarea.current;
    if (!input) return;
    const { selectionStart: start, selectionEnd: end } = input;
    const selected = value.slice(start, end);
    const marker = mode === "bold" ? "**" : "*";
    const prefix = mode === "list" ? "\n- " : marker;
    const replacement = mode === "list"
      ? prefix + selected.replace(/\n/g, "\n- ")
      : `${marker}${selected}${marker}`;
    const next = value.slice(0, start) + replacement + value.slice(end);
    if (next.length > maxLength) return;
    onFormat();
    onChange(next);
    requestAnimationFrame(() => {
      input.focus();
      if (selected) input.setSelectionRange(start, start + replacement.length);
      else input.setSelectionRange(start + prefix.length, start + prefix.length);
    });
  }

  return (
    <fieldset className="request-description leave-description">
      <legend><label htmlFor={id}>Mô tả{required && <> <strong>*</strong></>}</label></legend>
      <div className="request-description-toolbar" role="group" aria-label="Định dạng mô tả">
        <button className="icon-button" type="button" aria-label="In đậm" title="In đậm" disabled={preview} onClick={() => format("bold")}><TextB size={16} aria-hidden="true" /></button>
        <button className="icon-button" type="button" aria-label="In nghiêng" title="In nghiêng" disabled={preview} onClick={() => format("italic")}><TextItalic size={16} aria-hidden="true" /></button>
        <button className="icon-button" type="button" aria-label="Danh sách gạch đầu dòng" title="Danh sách gạch đầu dòng" disabled={preview} onClick={() => format("list")}><ListBullets size={16} aria-hidden="true" /></button>
        <button className="icon-button" type="button" aria-label="Xem trước định dạng" title="Xem trước định dạng" aria-pressed={preview} onClick={() => setPreview((open) => !open)}><Eye size={16} aria-hidden="true" /></button>
      </div>
      {preview ? (
        <div className="request-description-preview" aria-label="Xem trước mô tả">
          {value.trim() ? formatted ? <RequestDescriptionText value={value} /> : value : "Chưa nhập mô tả."}
        </div>
      ) : (
        <textarea id={id} ref={textarea} value={value} onChange={(event) => onChange(event.target.value)} maxLength={maxLength} placeholder="Nhập mô tả" required={required} />
      )}
    </fieldset>
  );
}
