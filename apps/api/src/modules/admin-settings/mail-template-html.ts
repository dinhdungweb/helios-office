// eslint-disable-next-line @typescript-eslint/no-require-imports -- Nest and ts-jest use the CommonJS export.
import sanitize = require("sanitize-html");

const color = [
  /^transparent$/i,
  /^rgba\(\s*0,\s*0,\s*0,\s*0\s*\)$/i,
  /^#[a-f\d]{3,8}$/i,
  /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i,
];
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
      td: ["colspan", "rowspan", "width", "valign", "align"],
      th: ["colspan", "rowspan"],
      table: ["border", "cellpadding", "cellspacing", "data-mail-block", "data-mail-notice", "width", "align"],
    },
    allowedStyles: {
      table: { "max-width": [/^640px$/], margin: [/^0 auto$/] },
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
      table: (_, attr) =>
        ({
          tagName: "table",
          attribs: Object.hasOwn(attr, "data-mail-notice")
            ? {
                "data-mail-notice": "",
                width: "100%",
                align: "center",
                cellpadding: "40",
                cellspacing: "0",
                style: "max-width:640px;margin:0 auto;background-color:#ffffff",
              }
            : Object.hasOwn(attr, "data-mail-block")
              ? { "data-mail-block": "", width: "100%", cellpadding: "0", cellspacing: "0" }
              : { border: "1", cellpadding: "5", cellspacing: "0" },
        }) as { tagName: string; attribs: Record<string, string> },
      td: (_, attr) => {
        if (!["100%", "50%", "33.33%"].includes(attr.width)) delete attr.width;
        if (attr.valign !== "top") delete attr.valign;
        if (attr.align !== "left") delete attr.align;
        return { tagName: "td", attribs: attr };
      },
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
