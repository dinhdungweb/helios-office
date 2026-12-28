import { cleanTemplateEmail } from "./mail-template-html";
describe("ST-11 mail layouts", () => {
  it("retains equal columns and safe colors after reopening without accepting arbitrary attributes", () => {
    const draft =
      '<table data-mail-block="x" width="90%" onclick="alert(1)"><tr><td width="50%" valign="top" align="left" style="color:transparent"><h1>Title 1</h1></td><td width="50%">QA</td></tr></table>';
    const safe = cleanTemplateEmail(draft);
    expect(cleanTemplateEmail(safe)).toEqual(safe);
    expect(safe).toContain('width="100%"');
    expect(safe.match(/width="50%"/g)).toHaveLength(2);
    expect(safe).toContain("color:transparent");
    expect(safe).not.toMatch(/onclick|alert|90%|border=/);
  });
  it("keeps ordinary table borders and rejects unexpected width values", () => {
    const safe = cleanTemplateEmail('<table><tr><td width="auto" align="x" valign="y">QA</td></tr></table>');
    expect(safe).toContain('border="1"');
    expect(safe).not.toMatch(/width|align/);
  });
});
it("ST-11 confines the notice layout to a centered 640px table after save and reload", () => {
  const html = cleanTemplateEmail(
    '<table data-mail-notice="ignored" onclick="alert(1)" align="right" style="max-width:999px;position:fixed"><tr><td>{code} – {name}</td></tr></table>',
  );
  expect(html).toMatch(/data-mail-notice(="")?\s/);
  expect(html).toContain('align="center"');
  expect(html).toContain("max-width:640px");
  expect(html).toContain("{code} – {name}");
  expect(html).not.toMatch(/ignored|999px|fixed|onclick|right/);
  expect(cleanTemplateEmail(html)).toEqual(html);
});
it.each([
  ["slip", "34px", "#ff3621"],
  ["month", "40px", "#cc2021"],
])("keeps only the trusted %s payroll button after saving twice", (kind, padding, color) => {
  const url = "https://office.sunrockgroup.vn/user/payroll";
  const raw = `<p data-mail-format="intro" style="margin:16px 0 0;line-height:30px;position:fixed"><a href="${url}" data-mail-format="${kind}" style="padding:200px;position:fixed" onclick="alert(1)">{name}</a></p>`;
  const safe = cleanTemplateEmail(raw);
  expect(safe).toEqual(cleanTemplateEmail(safe));
  for (const str of [
    color,
    "padding:16px " + padding,
    "text-decoration:none",
    "display:inline-block",
    "line-height:30px",
    "margin:16px 0 0",
    "{name}",
    'data-mail-format="intro"',
  ])
    expect(safe).toContain(str);
  expect(safe).not.toMatch(/onclick|position|200px/);
  for (const bad of [url + ".invalid", "https://example.invalid/", "javascript:alert(1)", "{url}"]) {
    const other = cleanTemplateEmail(raw.replace(url, bad));
    expect(other).not.toMatch(/padding|display|javascript|\{url\}|onclick|position|background-color/);
  }
});
it("limits line heights and margins on pasted mail", () => {
  const safe = cleanTemplateEmail(
    '<p style="line-height:9999px;margin:-4px"><span style="line-height:1.38">offer</span><span style="line-height:24px">news</span></p>',
  );
  expect(safe).not.toMatch(/9999|margin/);
  expect(safe).toContain("line-height:1.38");
  expect(safe).toContain("line-height:24px");
});
