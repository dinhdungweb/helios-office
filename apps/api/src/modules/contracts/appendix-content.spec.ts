import { BadRequestException, ForbiddenException, ServiceUnavailableException } from "@nestjs/common";
import PizZip from "pizzip";
import { appendixDescription, appendixMeta, applicableReasons } from "./appendix-content";
import { appendixPdf, appendixSummary } from "./appendix-document";
import { validateContractTemplate } from "./contract-docx";
import { ContractTemplatesService } from "./contract-templates.service";
import { ContractsService } from "./contracts.service";
import type { AuthenticatedUser } from "../auth/auth.types";

describe("CT-07 appendix content", () => {
  it("preserves formatting and constructs a safe plain-text fallback", () => {
    const result = appendixDescription(
      '<b><i>QA &amp; A</i></b><br><u>Thử</u><img src="x" onerror="bad()"><script>bad()</script>'
    );
    expect(result.text).toBe("QA & A\nThử");
    expect(result.html).toContain("<b><i>");
    expect(result.html).not.toMatch(/script|img|bad/);
    expect(appendixDescription("")).toEqual({ text: "", html: "" });
    expect(() => appendixDescription("a".repeat(5001))).toThrow(BadRequestException);
  });
  it("also sanitizes old HTML on read without changing the original dates", () => {
    const termination = { reason: "new_contract", originalEnd: null, date: "2098-07-15" };
    const data = appendixMeta({
      termination,
      noteHtml: '<a href="javascript:alert(1)" style="color:#ff0000;position:absolute">link</a>'
    });
    expect(data.termination).toEqual(termination);
    expect(data.noteHtml).not.toMatch(/javascript|position/);
    expect(data.noteHtml).toContain("noopener noreferrer");
    expect(appendixMeta(null)).toEqual({ termination: null, noteHtml: null });
    expect(applicableReasons("dept", null, "user").OR).toHaveLength(3);
  });
  it("rejects a non-PDF conversion response and never substitutes Word", async () => {
    const call = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("error", { headers: { "Content-Type": "application/pdf" } }));
    try {
      await expect(appendixPdf(appendixSummary())).rejects.toThrow(ServiceUnavailableException);
    } finally {
      call.mockRestore();
    }
  });
  it("validates the supplied template and its appendix placeholders", async () => {
    expect(await validateContractTemplate(appendixSummary())).toEqual(
      expect.arrayContaining(["appendix.parentCode", "contract.code", "appendix.terminatedAt", "appendix.note"])
    );
  });
  it("limits exports to the scoped appendix, with or without salary permission", async () => {
    const user = {
      account: { effectivePermissionKeys: ["permission.hrm-contracts.view"] }
    } as unknown as AuthenticatedUser;
    const parent = {
      code: "HD",
      contractType: { name: "Loại" },
      employee: { id: "employee", code: "NV", fullName: "QA" },
      permissions: { canViewSalary: false },
      appendices: [{ id: "child", code: "PL", changes: {}, termination: { date: "2098-07-15" } }],
      salaryProfiles: [
        ["other", "2098-05-01", 999999],
        ["child", "2098-07-16", 888888],
        ["child", "2098-06-01", 123456]
      ].map(([sourceId, effectiveFrom, amount]) => ({
        sourceType: "appendix",
        sourceId,
        effectiveFrom,
        lines: [{ kind: "salary", amount }]
      }))
    };
    const detail = jest.fn().mockResolvedValue(parent);
    const svc = Object.assign(Object.create(ContractTemplatesService.prototype), {
      prisma: {
        employee: { findUnique: async () => ({ legalEntity: "QA & Co" }) },
        contractAppendix: { findUnique: async () => ({ contractId: "parent" }) }
      },
      contracts: { detail },
      writeAudit: jest.fn()
    }) as ContractTemplatesService;
    const render = async () =>
      new PizZip((await svc.renderAppendix(user, "child", { templateId: "summary", format: "word" })).body)
        .file("word/document.xml")!
        .asText();
    const masked = await render();
    expect(masked.match(/\*+/g)).toEqual(["******", "******", "******"]);
    expect(masked).toContain("QA &amp; CO");
    expect(masked).toContain("NGƯỜI LAO ĐỘNG");
    expect(masked).toContain("NGƯỜI SỬ DỤNG LAO ĐỘNG");
    expect(masked).not.toContain("123,456");
    expect(detail).toHaveBeenCalledWith(user, "parent");
    parent.permissions.canViewSalary = true;
    const doc = await render();
    expect(doc).toContain("123,456");
    expect(doc).not.toMatch(/999.999|888.888|\*{5}/);
    detail.mockRejectedValue(new ForbiddenException());
    await expect(render()).rejects.toThrow(ForbiddenException);
  });
  it("does not allow a read-only user to start liquidation", async () => {
    const svc = Object.assign(Object.create(ContractsService.prototype), {
      appendixParent: jest.fn().mockRejectedValue(new ForbiddenException())
    }) as ContractsService;
    const actor = {} as AuthenticatedUser;
    await expect(
      svc.terminateAppendix(actor, "child", { reason: "new_contract", terminatedAt: "2098-07-15" })
    ).rejects.toThrow(ForbiddenException);
    expect(svc["appendixParent"]).toHaveBeenCalledWith(actor, "child", "manage");
  });
});
