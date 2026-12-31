// eslint-disable-next-line @typescript-eslint/no-require-imports -- callable CommonJS export in both Nest and ts-jest
import sanitize = require("sanitize-html");

const color = [/^#[a-f\d]{3,8}$/i, /^rgb\(\s*\d{1,3},\s*\d{1,3},\s*\d{1,3}\s*\)$/];
export function sanitizeFormattedText(html: string) {
  const safe = sanitize(html, {
    allowedTags: [
      "div",
      "p",
      "span",
      "br",
      "b",
      "i",
      "em",
      "strong",
      "strike",
      "s",
      "u",
      "a",
      "ol",
      "ul",
      "li",
      "blockquote",
      "table",
      "thead",
      "tbody",
      "tr",
      "td",
      "th",
      "font",
      "h1",
      "h2",
      "h3"
    ],
    allowedAttributes: { "*": ["style"], a: ["href", "rel", "target"], font: ["size", "face", "color"] },
    allowedStyles: {
      "*": {
        "text-align": [/^(left|right|center|justify)$/],
        "text-decoration": [/^(underline|line-through)$/],
        "font-family": [/^[a-zA-Z0-9 ,"'_-]{1,70}$/],
        "font-size": [/^(?:[89]|[1-6][0-9]|7[0-2])(?:px|pt)$/],
        "font-weight": [/^(bold|[1-9]00)$/],
        "font-style": [/^italic$/],
        color: color,
        "background-color": color,
        "margin-left": [/^\d{1,3}px$/]
      }
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    transformTags: { a: sanitize.simpleTransform("a", { target: "_blank", rel: "noopener noreferrer" }) }
  });
  const text = sanitize(safe.replace(/<br\s*\/?>|<\/(div|li|p|tr)>/gi, "\n").replace(/<\/td>/gi, " "), {
    allowedTags: [],
    allowedAttributes: {}
  })
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .trim();
  return { text, html: safe };
}
