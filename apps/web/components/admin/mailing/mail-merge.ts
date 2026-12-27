// Manual previews and the send dialog only use values entered here. Never resolve arbitrary HR data from a token.
const token = /\{([\w.-]+)\}/g;
export function messageKeys(subject: string, html: string) {
  return Array.from(new Set(Array.from((subject + " " + html.replace(/<[^>]*>/g, " ")).matchAll(token), (m) => m[1])));
}
export function mergeMail(subject: string, html: string, values: Record<string, string>) {
  const get = (raw: string, k: string) => (Object.hasOwn(values, k) ? values[k] : raw);
  return {
    subject: subject.replace(token, (raw, k) => get(raw, k).replace(/[\r\n]/g, " ")),
    html: html
      .split(/(<[^>]*>)/g)
      .map((part, i) =>
        i % 2
          ? part
          : part.replace(token, (raw, k) =>
              get(raw, k)
                .replaceAll("&", "&amp;")
                .replaceAll("<", "&lt;")
                .replaceAll(">", "&gt;")
                .replaceAll('"', "&quot;")
                .replaceAll("'", "&#39;"),
            ),
      )
      .join(""),
  };
}
