import "reflect-metadata";
import { templateDefaults, templateOutputColumns } from "./payroll-template-configuration";
import { previewPayrollTemplate, validatePayrollTemplateColumns } from "./payroll-template-preview";

it("keeps legacy versions unconfigured and never infers an output by title/order", () => {
  expect(templateDefaults(null)).toBeNull();
  expect(templateDefaults([])).toBeNull();
  expect(templateOutputColumns([{ key: "NET" }])).toBeUndefined();
  expect(templateOutputColumns([{ key: "THUC_LINH", inputType: "text" }])).toBeUndefined();
  expect(templateOutputColumns([{ key: "THUC_LINH" }, { key: "TONG_THUNHAP" }])).toEqual({ netKey: "THUC_LINH", grossKey: "TONG_THUNHAP" });
});

it("calculates the configured average exactly and preserves column descriptions", () => {
  const columns = [{ key: "SCORE", label: "Điểm", source: "import" as const, aggregate: "average" as const, description: "Điểm trung bình" }];
  const result = previewPayrollTemplate({ columns, segments: [
    { systemValues: {}, importedValues: { SCORE: "0.1" } }, { systemValues: {}, importedValues: { SCORE: "0.2" } }
  ] });
  expect(result.totals.SCORE).toBe("0.15");
  expect(validatePayrollTemplateColumns(columns)[0].description).toBe("Điểm trung bình");
});
