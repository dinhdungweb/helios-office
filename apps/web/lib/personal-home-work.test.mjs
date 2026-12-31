import assert from "node:assert/strict";
import test from "node:test";
import { newestFirst, requestWork, splitWorkflowWork, workFilters } from "./personal-home-work.ts";

const run = (id, assigneeIds, status = "running") => ({ id, code: id, title: id, status, template: { id: "t", name: "Mẫu", code: null },
  progress: 0, managerId: "boss", assigneeIds, startAt: "", endAt: null, finishedAt: null, createdAt: `2026-12-0${id.slice(1)}` });

test("a running process waits for its assignee and is only followed by everyone else", () => {
  const { assigned, followed } = splitWorkflowWork([run("r1", ["me"]), run("r2", ["other"]), run("r3", ["me"], "completed")], "me", "Đang thực hiện");
  assert.deepEqual(assigned.map(({ id }) => id), ["r1"]);
  assert.deepEqual(followed.map(({ id }) => id), ["r2"]);
});

test("requests name the requester only when it is someone else", () => {
  const row = (id, requester) => ({ id, type: "leave", typeLabel: "Đơn xin nghỉ", title: id, requester, submittedAt: null, createdAt: "2026-12-05" });
  const items = requestWork([row("a", { id: "me", fullName: "Tôi" }), row("b", { id: "x", fullName: "Lan" })], "me", () => "Chờ duyệt", (id) => `/r/${id}`);
  assert.deepEqual(items.map(({ person }) => person), [undefined, "Lan"]);
});

test("filters list each kind of work once and the newest work comes first", () => {
  const { followed } = splitWorkflowWork([run("r1", []), run("r2", [])], "me", "");
  assert.deepEqual(workFilters(followed), [{ label: "Tất cả", value: "" }, { label: "Quy trình", value: "workflow" }]);
  assert.deepEqual(newestFirst(followed).map(({ id }) => id), ["r2", "r1"]);
});
