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
