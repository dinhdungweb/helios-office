import { Workbook } from "exceljs";
import PizZip from "pizzip";
import { templateDescriptionHtml, canApply, configure, starter, workbook } from "./template-catalog";
import {
  includesSalary,
  renderContractDocx,
  validateContractTemplate,
  type ContractTemplateField,
} from "./contract-docx";
import { ContractTemplatesService } from "./contract-templates.service";
import { CONTRACT_VIEW_KEYS } from "./contracts.service";
import type { AuthenticatedUser } from "../auth/auth.types";
const values = {
  "contract.code": "QA-01",
  "employee.fullName": "Hà & Lan",
  "contract.basicSalary": "1,276,543",
  "contract.startDate": "02/01/2098",
} as Record<ContractTemplateField, string>;
const xml = (b: Buffer) => new PizZip(b).file("word/document.xml")!.asText();
function word(extra: string) {
  const zip = new PizZip(starter("contract"));
  zip.file(
    "word/document.xml",
    zip
      .file("word/document.xml")!
      .asText()
      .replace("<w:sectPr>", extra + "<w:sectPr>"),
  );
  return zip.generate({ type: "nodebuffer" });
}
const p = (text: string) => "<w:p><w:r><w:t>" + text + "</w:t></w:r></w:p>";
const user = {
  account: { id: "qa", accountStatus: "active", effectivePermissionKeys: [CONTRACT_VIEW_KEYS[0]] },
} as AuthenticatedUser;
describe("CT-10 and CT-11", () => {
  it.each(["contract", "appendix"])("validates and merges the %s starter", async (kind) => {
    const doc = starter(kind);
    expect(await validateContractTemplate(doc)).toContain("code");
    expect(xml(renderContractDocx(doc, values).body)).toContain("QA-01");
  });
  it("keeps split runs, legacy fields, names and nested functions", async () => {
    const doc = word(
      p(
        "{upp</w:t></w:r><w:r><w:t>er(personnel_name)} {{contract.code}} {Day(date_start)} {upper(remove_accent(personnel_name))}",
      ),
    );
    const text = xml(renderContractDocx(doc, values).body);
    expect(text.replace(/<[^>]+>/g, "")).toContain("HÀ &amp; LAN QA-01 02 HA &amp; LAN");
    await expect(validateContractTemplate(word(p("{foo(personnel_name)}")))).rejects.toThrow();
  });
  it("repeats the table row and masks even nested salary expressions", () => {
    const doc = word(
      "<w:tbl><w:tr><w:tc>" +
        p("{allowance.allow_id} {allowance.money}") +
        "</w:tc></w:tr></w:tbl>" +
        p("{sum(allowance.money)} {read_money(salary)} {sum(1, salary_42)}"),
    );
    const data = {
      allowance: [
        { "allowance.allow_id": "Ăn", "allowance.money": "120,000" },
        { "allowance.allow_id": "Xe", "allowance.money": "20,000" },
      ],
      values: { salary_42: "300" },
    };
    const full = renderContractDocx(doc, values, data);
    expect(includesSalary(full.fields)).toBe(true);
    expect(xml(full.body)).toContain("140000");
    expect(xml(full.body)).toContain("Xe 20,000");
    const hidden = xml(renderContractDocx(doc, values, { masked: true }).body);
    expect(hidden).toContain("******");
    expect(hidden).not.toContain("triệu");
    expect(includesSalary(["sum(1,\tsalary_42)"])).toBe(true);
  });
  it("restricts the audience and signing state independently of document scope", async () => {
    expect(canApply({ target: "both" }, "contract", [])).toBe(true);
    expect(canApply({ target: "appendix" }, "contract", [])).toBe(false);
    expect(canApply({ signing: true }, "appendix", [])).toBe(false);
    expect(canApply({ audience: ["@supervisor:qa"] }, "contract", ["@department:qa"])).toBe(false);
    expect(canApply({ audience: ["@permission:1431"] }, "contract", ["@permission:1431"])).toBe(true);
    await expect(configure({} as never, user, { audience: "" }, ["@user:admin"])).rejects.toThrow();
  });
  it("CT-11 formats the contract and hides individual amounts, totals and repeated rows without salary access", async () => {
    const source = word(
      p("{salary} {allow_salary} {total_salary}") +
        "<w:tbl><w:tr><w:tc>" +
        p("{allowance.allow_id} {allowance.money}") +
        "</w:tc></w:tr><w:tr><w:tc>" +
        p("{salaryexport.method_id} {salaryexport.money}") +
        "</w:tc></w:tr></w:tbl>",
    );
    const row = {
      status: "active",
      target: "contract",
      fields: await validateContractTemplate(source),
      file: { status: "ready" },
    };
    const db = {
      contractTemplate: { findUnique: async () => row },
      auditLog: { create: jest.fn() },
      salaryComponent: { findMany: async () => [] },
      contractComponentSettings: { count: async () => 1 },
    };
    const detail = {
      id: "ct",
      employee: {},
      contractType: {},
      permissions: { canViewSalary: true },
      salary: { basicSalary: 1276543, allowances: [] },
      salaryProfiles: [
        {
          sourceType: "contract",
          sourceId: "ct",
          effectiveFrom: "2098-06-01",
          lines: [
            { kind: "salary", amount: 1276543, name: "QA Salary" },
            { kind: "allowance", amount: 120000, name: "QA Lunch" },
          ],
        },
      ],
    };
    const svc = new ContractTemplatesService(
      db as never,
      { detail: async () => detail } as never,
      null as never,
      { get: async () => source } as never,
      { contextFields: () => ({}) } as never,
    );
    const render = async () =>
      xml((await svc.document(user, "x", { contractId: "ct", format: "word" })).body);
    const full = await render();
    expect(full).toContain("1,276,543 120,000 1,396,543");
    expect(full).toContain("QA Lunch 120,000");
    expect(full).toContain("QA Salary 1,276,543");
    detail.permissions.canViewSalary = false;
    const restricted = await render();
    expect(restricted).toContain("****** ****** ******");
    expect(restricted).not.toMatch(/120,000|1,276,543|1,396,543|QA Lunch|QA Salary/);
  });
  it("CT-11 exports signing templates to Word by scope and never starts signing", async () => {
    const source = word(p("{salary} {allowance.money}"));
    const row = {
      signing: true,
      status: "active",
      target: "contract",
      fields: await validateContractTemplate(source),
      file: { status: "ready", fileName: "Test.docx" },
    };
    const create = jest.fn();
    const db = { contractTemplate: { findUnique: async () => row }, auditLog: { create } };
    const detail = async (_user: unknown, id: string) => {
      if (id === "other") throw new Error("outside");
      return {
        id,
        code: id,
        employee: {},
        contractType: {},
        permissions: { canViewSalary: id === "pay" },
        salary: { basicSalary: 1276543, allowances: [] },
      };
    };
    const svc = new ContractTemplatesService(
      db as never,
      { detail } as never,
      null as never,
      { get: async () => source } as never,
      { contextFields: () => ({}) } as never,
    );
    const generate = (...additionalIds: string[]) =>
      svc.document(user, "tpl", { contractId: "pay", additionalIds, format: "word" });
    await expect(generate("pay")).rejects.toThrow();
    await expect(generate("other")).rejects.toThrow("outside");
    expect(create).not.toHaveBeenCalled();
    const result = await generate("viewer");
    expect(result.type).toBe("application/zip");
    const zip = new PizZip(result.body);
    expect(Object.keys(zip.files)).toEqual(["[pay]Test.docx", "[viewer]Test.docx"]);
    expect(xml(zip.file("[pay]Test.docx")!.asNodeBuffer())).toContain("1,276,543");
    const masked = xml(zip.file("[viewer]Test.docx")!.asNodeBuffer());
    expect(masked).toContain("****** ******");
    expect(masked).not.toContain("1,276,543");
    expect(create).toHaveBeenCalledTimes(2);
    expect(canApply({ signing: true, audience: ["@user:other"] }, "contract", ["@user:qa"])).toBe(false);
    expect(canApply({ signing: true, target: "appendix" }, "contract", [])).toBe(false);
    expect(canApply({ signing: true, target: "both" }, "appendix", [])).toBe(false);
  });
  it("blocks the catalogue and uses scoped contract details for non-persistent downloads", async () => {
    const source = word(p("{salary} {contract.insuranceSalary}"));
    const row = {
      status: "active",
      target: "contract",
      fields: await validateContractTemplate(source),
      file: { status: "ready" },
    };
    const db = { contractTemplate: { findUnique: async () => row }, auditLog: { create: jest.fn() } };
    const api = {
      detail: jest.fn().mockResolvedValue({
        id: "ct",
        employee: {},
        contractType: {},
        permissions: { canViewSalary: false, canViewContractSalary: true },
        salary: { basicSalary: 1276543, allowances: [] },
      }),
    };
    const storage = { get: jest.fn().mockResolvedValue(source) };
    const templates = new ContractTemplatesService(
      db as never,
      api as never,
      null as never,
      storage as never,
      { contextFields: () => ({}) } as never,
    );
    await expect(templates.list(user, true)).rejects.toThrow();
    await expect(templates.preview(user, "x")).rejects.toThrow();
    const result = await templates.document(user, "x", { contractId: "ct", format: "word" });
    expect(xml(result.body)).toContain("****** ******");
    expect(db.auditLog.create).toHaveBeenCalledTimes(1);
    row.target = "appendix";
    await expect(templates.document(user, "x", { contractId: "ct", format: "word" })).rejects.toThrow();
    api.detail.mockRejectedValue(new Error("outside"));
    await expect(templates.document(user, "x", { contractId: "outside", format: "word" })).rejects.toThrow(
      "outside",
    );
    expect(storage.get).toHaveBeenCalledTimes(1);
  });
  it("exports displayed columns, dates, actor and matched audience in input order", async () => {
    const now = new Date("2026-12-23T18:00:00Z");
    const base = {
      target: "contract",
      audience: ["qa"],
      updatedAt: now,
      createdAt: now,
      updatedBy: "B",
      createdBy: "A",
    };
    const bytes = await workbook(
      [
        { ...base, name: "Z" },
        { ...base, name: "A" },
      ],
      [{ name: "QA", key: "qa" }],
    );
    const result = new Workbook();
    await result.xlsx.load(Uint8Array.from(bytes).buffer);
    expect(result.worksheets[0].getRow(2).values).toEqual([
      undefined,
      "DOCX",
      "Z",
      "Hợp đồng lao động",
      "QA",
      "24/12/2026",
      "24/12/2026",
      "B",
      "A",
    ]);
  });
});

describe("CT-10 editor", () => {
  it("preserves formatted descriptions and treats legacy text as literal", () => {
    expect(templateDescriptionHtml("QA <b>text")).toBe("");
    expect(templateDescriptionHtml("<p><strong>QA</strong></p>")).toBe("<p><strong>QA</strong></p>");
    expect(templateDescriptionHtml('<b onclick="bad()">test</b><script>bad()</script><img src="bad">')).toBe(
      "<b>test</b>",
    );
    expect(templateDescriptionHtml("<table><tr><td>QA</td></tr></table>")).toContain("<td>QA</td>");
    expect(templateDescriptionHtml('<a href="javascript:bad()">link</a>')).not.toContain("javascript");
    expect(templateDescriptionHtml("<p>" + "a".repeat(5001) + "</p>")).toBe("");
  });
});
