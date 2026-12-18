import { BadRequestException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import {
  type EmployeeFieldDefinition,
  employeeFieldMany,
  normalizeEmployeeField,
  normalizeEmployeeFieldValue
} from "../employee-fields/employee-field-values";

// WF-03 / WF-04: the definition a work process template stores, and a run freezes.
// Form fields reuse the custom field types of the employee profile (Trial's Form Builder offers the
// same kinds); "user"/"users" here pick employees and "objects" is not offered yet (WF-09).
export const WORKFLOW_FIELD_WIDTHS = [25, 33, 50, 67, 75, 100] as const;
export type WorkflowFieldWidth = (typeof WORKFLOW_FIELD_WIDTHS)[number];
export type WorkflowField = EmployeeFieldDefinition & { id: string; alias: string; width: WorkflowFieldWidth };
export type WorkflowDurationUnit = "hour" | "day";
export type WorkflowTaskNode = {
  id: string;
  type: "task";
  name: string;
  assigneeIds: string[];
  duration: number;
  unit: WorkflowDurationUnit;
  description: string;
};
export type WorkflowDefinition = {
  form: { name: string; alias: string; fields: WorkflowField[] };
  manager: { mode: "creator" | "employees"; employeeIds: string[] };
  allowManagerChange: boolean;
  followerIds: string[];
  nodes: WorkflowTaskNode[];
};

const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;
// Trial's "Người tạo công việc": resolved to whoever starts the process.
export const WORKFLOW_CREATOR = "$creator";
const ALIAS = /^[a-z][a-z0-9_]{0,49}$/;

const fail = (message: string): never => {
  throw new BadRequestException(message);
};
const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const text = (value: unknown, max: number, label: string) =>
  value == null ? "" : typeof value === "string" && value.length <= max ? value.trim() : fail(`${label} không hợp lệ.`);

function ids(value: unknown, max: number, label: string) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > max || value.some((id) => typeof id !== "string" || !ID.test(id))) fail(`${label} không hợp lệ.`);
  return [...new Set(value as string[])];
}

// "Lý do đề nghị" → "ly_do_de_nghi", like the alias Trial suggests from a field name.
export function workflowAlias(name: string) {
  const slug = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 50);
  return !slug ? "truong" : /^[0-9]/.test(slug) ? `f_${slug}`.slice(0, 50) : slug;
}

function normalizeField(raw: unknown, taken: Set<string>): WorkflowField {
  const value = record(raw);
  if (value.type === "objects") fail("Trường Đối tượng hệ thống chưa dùng được trong form quy trình.");
  const field = normalizeEmployeeField(raw);
  const id = value.id === undefined ? randomUUID() : typeof value.id === "string" && ID.test(value.id) ? value.id : fail("ID trường không hợp lệ.");
  let alias = text(value.alias, 50, "Từ khóa hiển thị").replace(/^\{|\}$/g, "");
  if (!alias) {
    const base = workflowAlias(field.name);
    alias = base;
    for (let n = 2; taken.has(alias); n += 1) alias = `${base.slice(0, 46)}_${n}`;
  }
  if (!ALIAS.test(alias)) fail(`Từ khóa hiển thị của ${field.name} chỉ gồm chữ thường không dấu, số và dấu gạch dưới.`);
  if (taken.has(alias)) fail(`Từ khóa {${alias}} bị trùng.`);
  taken.add(alias);
  const width = value.width === undefined ? 100 : Number(value.width);
  if (!WORKFLOW_FIELD_WIDTHS.includes(width as WorkflowFieldWidth)) fail("Chiều rộng trường không hợp lệ.");
  return { ...field, id, alias, width: width as WorkflowFieldWidth };
}

function normalizeNode(raw: unknown): WorkflowTaskNode {
  const value = record(raw);
  if (value.type !== undefined && value.type !== "task") fail("Loại bước không hợp lệ.");
  const name = text(value.name, 200, "Tên công việc");
  if (!name) fail("Nhập tên công việc.");
  const people = value.assigneeIds;
  const creator = Array.isArray(people) && people.includes(WORKFLOW_CREATOR);
  const assigneeIds = [...(creator ? [WORKFLOW_CREATOR] : []), ...ids(Array.isArray(people) ? people.filter((id) => id !== WORKFLOW_CREATOR) : people, 50, "Người thực hiện")];
  if (!assigneeIds.length) fail(`Chọn người thực hiện cho công việc "${name}".`);
  const duration = value.duration === undefined || value.duration === "" ? 1 : Number(value.duration);
  if (!Number.isInteger(duration) || duration < 0 || duration > 10000) fail(`Thời gian của "${name}" phải là số nguyên từ 0 đến 10000.`);
  const unit = value.unit === undefined ? "day" : value.unit;
  if (unit !== "hour" && unit !== "day") fail("Đơn vị thời gian không hợp lệ.");
  const id = value.id === undefined ? randomUUID() : typeof value.id === "string" && ID.test(value.id) ? value.id : fail("ID bước không hợp lệ.");
  return { id, type: "task", name, assigneeIds, duration, unit: unit as WorkflowDurationUnit, description: text(value.description, 2000, "Mô tả") };
}

export function normalizeWorkflowDefinition(raw: unknown): WorkflowDefinition {
  const value = record(raw);
  const form = record(value.form);
  const rawFields = Array.isArray(form.fields) ? form.fields : [];
  if (rawFields.length > 100) fail("Form có tối đa 100 trường.");
  const taken = new Set<string>();
  // Fields that already carry an alias claim it first, so a generated alias never steals one.
  const fields: WorkflowField[] = new Array(rawFields.length);
  rawFields.forEach((field, index) => {
    if (text(record(field).alias, 50, "Từ khóa hiển thị")) fields[index] = normalizeField(field, taken);
  });
  rawFields.forEach((field, index) => {
    if (!fields[index]) fields[index] = normalizeField(field, taken);
  });
  if (new Set(fields.map((field) => field.id)).size !== fields.length) fail("ID trường không được trùng nhau.");
  const formAlias = text(form.alias, 50, "Form alias");
  if (formAlias && !ALIAS.test(formAlias)) fail("Form alias chỉ gồm chữ thường không dấu, số và dấu gạch dưới.");
  const rawNodes = Array.isArray(value.nodes) ? value.nodes : [];
  if (rawNodes.length > 50) fail("Quy trình có tối đa 50 bước.");
  const nodes = rawNodes.map(normalizeNode);
  if (new Set(nodes.map((node) => node.id)).size !== nodes.length) fail("ID bước không được trùng nhau.");
  const manager = record(value.manager);
  const mode = manager.mode === undefined ? "creator" : manager.mode;
  if (mode !== "creator" && mode !== "employees") fail("Người quản lý công việc không hợp lệ.");
  const managerIds = mode === "employees" ? ids(manager.employeeIds, 1, "Người quản lý công việc") : [];
  if (mode === "employees" && !managerIds.length) fail("Chọn người quản lý công việc sinh ra bởi quy trình.");
  if (value.allowManagerChange !== undefined && typeof value.allowManagerChange !== "boolean") fail("Cờ cấu hình không hợp lệ.");
  return {
    form: { name: text(form.name, 200, "Tên form"), alias: formAlias, fields },
    manager: { mode: mode as "creator" | "employees", employeeIds: managerIds },
    allowManagerChange: value.allowManagerChange === true,
    followerIds: ids(value.followerIds, 50, "Người theo dõi"),
    nodes
  };
}

// Every employee and department id the definition points at, so the service can check they exist.
export function workflowDefinitionReferences(definition: WorkflowDefinition) {
  const employees = new Set<string>([...definition.manager.employeeIds, ...definition.followerIds]);
  definition.nodes.forEach((node) => node.assigneeIds.forEach((id) => id !== WORKFLOW_CREATOR && employees.add(id)));
  const departments = new Set<string>();
  const collect = (field: EmployeeFieldDefinition, value: unknown) => {
    const list = Array.isArray(value) ? value : value == null ? [] : [value];
    if (field.type === "user" || field.type === "users") list.forEach((id) => employees.add(String(id)));
    if (field.type === "department") list.forEach((id) => departments.add(String(id)));
  };
  definition.form.fields.forEach((field) => {
    collect(field, field.defaultValue);
    field.children.forEach((child) => collect(child, child.defaultValue));
  });
  return { employees, departments };
}

// Employees and departments named by stored form values (already checked when the run started).
export function workflowValueReferences(fields: WorkflowField[], values: Record<string, unknown>) {
  const employees = new Set<string>();
  const departments = new Set<string>();
  const collect = (field: EmployeeFieldDefinition, item: unknown) => {
    const list = Array.isArray(item) ? item : item == null ? [] : [item];
    if (field.type === "user" || field.type === "users") list.forEach((id) => employees.add(String(id)));
    if (field.type === "department") list.forEach((id) => departments.add(String(id)));
  };
  for (const field of fields) {
    const value = values[field.id];
    if (field.type === "tableplus" && Array.isArray(value)) {
      for (const row of value as Record<string, unknown>[]) field.children.forEach((child) => collect(child, row?.[child.id!]));
    } else collect(field, value);
  }
  return { employees, departments };
}

// Run form values, keyed by field id. Unknown keys are refused rather than silently kept.
// When a run starts nothing is required yet: Trial fills the form later, in "Tài liệu & Form".
export function normalizeWorkflowFormValues(fields: WorkflowField[], raw: unknown, requireAll = true) {
  const value = record(raw);
  const known = new Set(fields.map((field) => field.id));
  if (Object.keys(value).some((key) => !known.has(key))) fail("Form có trường không tồn tại trong quy trình.");
  const values: Record<string, unknown> = {};
  for (const field of fields) {
    const checked = requireAll ? field : { ...field, required: false, children: field.children.map((child) => ({ ...child, required: false })) };
    values[field.id] = normalizeEmployeeFieldValue(checked, Object.hasOwn(value, field.id) ? value[field.id] : field.defaultValue);
  }
  return { values, ...workflowValueReferences(fields, values) };
}

export const workflowFieldMany = employeeFieldMany;

const HOUR = 3_600_000;
export const workflowNodeMillis = (node: Pick<WorkflowTaskNode, "duration" | "unit">) =>
  node.duration * (node.unit === "hour" ? HOUR : 24 * HOUR);

// Expected end of a run: its start plus every step's time, as Trial shows "Kết thúc dự kiến".
export function workflowExpectedEnd(start: Date, nodes: WorkflowTaskNode[]) {
  return new Date(start.getTime() + nodes.reduce((sum, node) => sum + workflowNodeMillis(node), 0));
}

// The people of a step once the process has a creator.
export const workflowAssignees = (node: Pick<WorkflowTaskNode, "assigneeIds">, creatorId: string) =>
  [...new Set(node.assigneeIds.map((id) => (id === WORKFLOW_CREATOR ? creatorId : id)))];

export function workflowProgress(tasks: { status: string }[]) {
  if (!tasks.length) return 0;
  return Math.round((tasks.filter((task) => task.status === "done").length * 100) / tasks.length);
}
