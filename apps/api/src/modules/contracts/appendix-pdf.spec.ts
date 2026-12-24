import { ForbiddenException } from "@nestjs/common";
import PizZip from "pizzip";
import type { AuthenticatedUser } from "../auth/auth.types";
import { appendixSummary } from "./appendix-document";
import { ContractTemplatesService } from "./contract-templates.service";

function sample(canViewSalary: boolean, unit: string | null = "day") {
  const user = {
    account: { effectivePermissionKeys: ["permission.hrm-contracts.view"] }
  } as unknown as AuthenticatedUser;
  const child = {
    id: "qa",
    code: "QA_PL01",
    signedDate: null,
    effectiveFrom: "2098-06-01",
    effectiveTo: "2098-07-31",
    changes: { workMode: "fulltime" },
    note: "QA <A> & B\n{{employee.code}}"
  };
  const parent = {
    employee: { id: "e", fullName: "QA Employee", code: "NV123" },
    code: "QA",
    contractType: { name: "QA" },
    permissions: { canViewSalary, canViewContractSalary: true },
    appendices: [child],
    appendixAllowanceUnits: { meal: unit },
    salaryProfiles: [
      {
        sourceType: "appendix",
        sourceId: "qa",
        effectiveFrom: child.effectiveFrom,
        insuranceSalary: 315679,
        lines: [
          { kind: "salary", amount: 1276543 },
          { kind: "allowance", componentId: "meal", name: "Ăn trưa & ca", amount: 120000 }
        ]
      }
    ]
  };
  const detail = jest.fn().mockResolvedValue(parent);
  const writeAudit = jest.fn();
  const get = jest.fn();
  const svc = Object.assign(Object.create(ContractTemplatesService.prototype), {
    contracts: { detail },
    writeAudit,
    storage: { get },
    prisma: {
      contractTemplate: {
        findUnique: async () => ({ status: "active", file: { status: "ready", objectKey: "custom" } })
      },
      contractAppendix: { findUnique: async () => ({ contractId: "parent" }) },
      employee: { findUnique: async () => null }
    }
  }) as ContractTemplatesService;
  const render = (format: "pdf" | "preview" | "word", templateId = "summary") =>
    svc.renderAppendix(user, "qa", { templateId, format });
  return { render, writeAudit, get, detail };
}
const xml = (bytes: Buffer) => new PizZip(bytes).file("word/document.xml")!.asText();

describe("CT-07 appendix document parity", () => {
  it.each([true, false])(
    "uses the same scoped Word content for PDF and preview with salary access %s",
    async (visible) => {
      const { render, writeAudit } = sample(visible);
      const word = xml((await render("word")).body);
      expect(word).toContain("QA &lt;A&gt; &amp; B");
      expect(word).toContain("{{employee.code}}");
      expect(word).toContain("Toàn thời gian");
      expect(word).toContain('<w:pgSz w:w="11906" w:h="16838"/>');
      expect(word).toContain("<w:tblHeader/>");
      if (visible) {
        for (const value of ["1,276,543", "120,000", "315,679", "Ăn trưa &amp; ca", "Theo ngày"])
          expect(word).toContain(value);
        expect(word).not.toContain("1,396,543");
      } else {
        expect(word.match(/\*+/g)).toEqual(["******", "******", "******"]);
        expect(word).not.toMatch(/1,276|120,000|315,679|Ăn trưa|Theo ngày/);
      }
      const sources: string[] = [];
      const convert = jest.spyOn(globalThis, "fetch").mockImplementation(async (_, options) => {
        const file = (options!.body as FormData).get("files") as Blob;
        sources.push(xml(Buffer.from(await file.arrayBuffer())));
        return new Response("%PDF-fixture", { headers: { "Content-Type": "application/pdf" } });
      });
      try {
        for (const format of ["pdf", "preview"] as const) expect((await render(format)).type).toBe("application/pdf");
        expect(sources).toEqual([word, word]);
        expect(writeAudit.mock.calls.map((call) => call[4].masked)).toEqual([!visible, !visible, !visible]);
        expect(JSON.stringify(writeAudit.mock.calls.map((call) => call[4]))).not.toMatch(/1276543|120000|315679/);
      } finally {
        convert.mockRestore();
      }
    }
  );
  it("never adds daily or unconfigured allowances or insurance to a monthly total", async () => {
    expect(xml((await sample(true, "month").render("word")).body)).toContain("1,396,543");
    expect(xml((await sample(true, null).render("word")).body)).not.toContain("1,396,543");
  });
  it("keeps the uploaded layout, masks money and checks scope before loading the file", async () => {
    const { render, get, detail } = sample(false);
    const custom = new PizZip(appendixSummary());
    custom.file("word/document.xml", custom.file("word/document.xml")!.asText().replace("PHỤ LỤC HỢP ĐỒNG", "MẪU QA"));
    get.mockResolvedValue(custom.generate({ type: "nodebuffer" }));
    const body = xml((await render("word", "company")).body);
    expect(body).toContain("MẪU QA");
    expect(body.match(/\*+/g)).toEqual(["******", "******", "******"]);
    expect(body).not.toMatch(/1,276|120,000|315,679/);
    detail.mockRejectedValue(new ForbiddenException());
    await expect(render("pdf", "company")).rejects.toThrow(ForbiddenException);
    expect(get).toHaveBeenCalledTimes(1);
  });
});
