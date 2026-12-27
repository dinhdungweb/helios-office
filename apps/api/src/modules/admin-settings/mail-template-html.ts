// eslint-disable-next-line @typescript-eslint/no-require-imports -- Nest and ts-jest use the CommonJS export.
import sanitize = require("sanitize-html");

const color = [/^#[a-f\d]{3,8}$/i, /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i];
// Custom templates only. Do not use for payroll, alerts or other system notifications.
export function cleanTemplateEmail(input: string) {
  return sanitize(input, {
    allowedTags:
      "img p div span br h1 h2 h3 h4 h5 h6 b strong i em s strike u sub sup a blockquote pre code ul ol li table tr thead tbody tfoot td th hr".split(
        " ",
      ),
    allowedAttributes: {
      "*": ["style"],
      img: ["src", "alt"],
      a: ["href", "target", "rel"],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan"],
      table: ["border", "cellpadding", "cellspacing"],
    },
    allowedStyles: {
      "*": {
        color,
        "background-color": color,
        "text-align": [/^(left|center|right|justify)$/],
        "font-family": [
          /^['"]?(Arial|Verdana|Impact|Trebuchet MS|Comic Sans MS|Tahoma|Georgia|Times New Roman|Courier New|Roboto|Helvetica|Calibri)['"]?$/i,
        ],
        "font-size": [/^(?:[89]|[1-6]\d|7[0-2])(?:px|pt)$/],
        "font-weight": [/^(?:bold|[1-9]00)$/],
        "font-style": [/^italic$/],
        "text-decoration": [/^(?:underline|line-through)$/],
      },
    },
    transformTags: {
      a: (_, attr) => ({
        tagName: "a",
        attribs:
          attr.href && !/[{}]/.test(attr.href) && /^(https?:\/\/|mailto:)/i.test(attr.href)
            ? { href: attr.href, target: "_blank", rel: "noopener noreferrer" }
            : ({} as Record<string, string>),
      }),
      table: () => ({ tagName: "table", attribs: { border: "1", cellpadding: "5", cellspacing: "0" } }),
    },
    allowedSchemesByTag: { img: ["https", "data"] },
    exclusiveFilter: (frame) =>
      frame.tag === "img" &&
      !/^(?:https:\/\/[^\s{}]+|data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+=*)$/i.test(frame.attribs.src || ""),
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    nonTextTags: ["style", "script", "textarea", "option", "noscript", "iframe", "svg", "math", "template"],
  }).trim();
}
