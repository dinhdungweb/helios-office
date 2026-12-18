import { BadRequestException } from "@nestjs/common";
import {
  normalizeWorkflowDefinition,
  normalizeWorkflowFormValues,
  workflowAlias,
  workflowDefinitionReferences,
  workflowExpectedEnd,
  workflowProgress
} from "./workflow-definition";

const node = (name: string, extra: Record<string, unknown> = {}) => ({ name, assigneeIds: ["emp-001"], duration: 1, unit: "day", ...extra });

describe("workflow definition (WF-03 / WF-04)", () => {
  it("suggests aliases from Vietnamese names like Trial", () => {
    expect(workflowAlias("Lý do đề nghị")).toBe("ly_do_de_nghi");
    expect(workflowAlias("Đơn giá")).toBe("don_gia");
    expect(workflowAlias("2 người")).toBe("f_2_nguoi");
    expect(workflowAlias("***")).toBe("truong");
  });

  it("normalizes form fields with alias, width and unique generated aliases", () => {
    const definition = normalizeWorkflowDefinition({
      form: {
        name: "Đề xuất",
        fields: [
          { name: "Lý do", type: "text" },
          { name: "Lý do", type: "char", width: 50 },
          { name: "Số lượng", type: "integer", alias: "ly_do_2" }
        ]
      },
      nodes: [node("Soạn đề xuất")]
    });
    expect(definition.form.fields.map((field) => [field.alias, field.width])).toEqual([["ly_do", 100], ["ly_do_3", 50], ["ly_do_2", 100]]);
    expect(definition.manager).toEqual({ mode: "creator", employeeIds: [] });
    expect(definition.nodes[0]).toMatchObject({ type: "task", name: "Soạn đề xuất", duration: 1, unit: "day" });
    expect(definition.nodes[0].id).toEqual(expect.any(String));
  });

  it("refuses duplicate aliases, bad widths, steps without people and object fields", () => {
    expect(() => normalizeWorkflowDefinition({ form: { fields: [{ name: "A", type: "char", alias: "a" }, { name: "B", type: "char", alias: "a" }] } })).toThrow("bị trùng");
    expect(() => normalizeWorkflowDefinition({ form: { fields: [{ name: "A", type: "char", width: 40 }] } })).toThrow("Chiều rộng");
    expect(() => normalizeWorkflowDefinition({ nodes: [{ name: "Bước 1", assigneeIds: [] }] })).toThrow("Chọn người thực hiện");
    expect(() => normalizeWorkflowDefinition({ form: { fields: [{ name: "Hợp đồng", type: "objects", objectType: "contract" }] } })).toThrow(BadRequestException);
    expect(() => normalizeWorkflowDefinition({ manager: { mode: "employees", employeeIds: [] } })).toThrow("người quản lý");
  });

  it("keeps Người tạo công việc as a step assignee without looking it up", () => {
    const definition = normalizeWorkflowDefinition({ nodes: [node("B1", { assigneeIds: ["emp-001", "$creator"] })] });
    expect(definition.nodes[0].assigneeIds).toEqual(["$creator", "emp-001"]);
    expect([...workflowDefinitionReferences(definition).employees]).toEqual(["emp-001"]);
    expect(() => normalizeWorkflowDefinition({ nodes: [node("B1", { assigneeIds: ["$other"] })] })).toThrow("Người thực hiện");
  });

  it("collects referenced employees from steps, manager and field defaults", () => {
    const definition = normalizeWorkflowDefinition({
      manager: { mode: "employees", employeeIds: ["emp-002"] },
      followerIds: ["emp-003"],
      form: { fields: [{ name: "Người đề nghị", type: "user", defaultValue: "emp-004" }] },
      nodes: [node("B1")]
    });
    expect([...workflowDefinitionReferences(definition).employees].sort()).toEqual(["emp-001", "emp-002", "emp-003", "emp-004"]);
  });

  it("validates run form values by field id, including table rows", () => {
    const definition = normalizeWorkflowDefinition({
      form: {
        fields: [
          { id: "f-reason", name: "Lý do", type: "text", required: true },
          { id: "f-items", name: "Tài sản", type: "tableplus", children: [{ id: "0b0e1c56-1f3a-4c2e-9d55-111111111111", name: "Tên", type: "char" }, { id: "0b0e1c56-1f3a-4c2e-9d55-222222222222", name: "Người nhận", type: "user" }] }
        ]
      }
    });
    const result = normalizeWorkflowFormValues(definition.form.fields, { "f-reason": "Mua chuột", "f-items": [{ "0b0e1c56-1f3a-4c2e-9d55-111111111111": "Chuột", "0b0e1c56-1f3a-4c2e-9d55-222222222222": "emp-009" }] });
    expect(result.values).toEqual({ "f-reason": "Mua chuột", "f-items": [{ "0b0e1c56-1f3a-4c2e-9d55-111111111111": "Chuột", "0b0e1c56-1f3a-4c2e-9d55-222222222222": "emp-009" }] });
    expect([...result.employees]).toEqual(["emp-009"]);
    expect(() => normalizeWorkflowFormValues(definition.form.fields, {})).toThrow("Nhập Lý do");
    expect(() => normalizeWorkflowFormValues(definition.form.fields, { "f-reason": "x", other: 1 })).toThrow("không tồn tại");
  });

  it("computes the expected end and progress", () => {
    const start = new Date("2026-12-18T02:00:00.000Z");
    const definition = normalizeWorkflowDefinition({ nodes: [node("A", { duration: 2, unit: "hour" }), node("B", { duration: 1, unit: "day" })] });
    expect(workflowExpectedEnd(start, definition.nodes).toISOString()).toBe("2026-12-19T04:00:00.000Z");
    expect(workflowProgress([{ status: "done" }, { status: "doing" }, { status: "waiting" }])).toBe(33);
    expect(workflowProgress([])).toBe(0);
  });
});
