import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
require("ts-node").register({ transpileOnly: true, skipProject: true, compilerOptions: { module: "CommonJS", moduleResolution: "node" } });
const { postThreads, commentAge } = require("./post-threads.ts");

test("newest roots first, oldest reply first, with no change to the input order", () => {
  const rows = [{ id: "a" }, { id: "b" }, { id: "c", parentId: "b" }, { id: "d", parentId: "a" },
    { id: "e", parentId: "a" }, { id: "f", parentId: "a" }];
  const threads = postThreads(rows);
  assert.deepEqual(threads.map(t => t.root.id), ["b", "a"]);
  assert.deepEqual(threads[1].replies.map(r => r.id), ["d", "e", "f"]);
  assert.deepEqual(threads[0].replies.map(r => r.id), ["c"]);
  assert.equal(rows[0].id, "a");
});

test("a missing root never promotes its replies to standalone comments", () => {
  const rows = [{ id: "c", parentId: "a" }, { id: "a", parentId: null },
    { id: "legacy" }, { id: "d", parentId: "missing" }];
  const threads = postThreads(rows);
  assert.deepEqual(threads.map(t => t.root.id), ["legacy", "a"]);
  assert.deepEqual(threads[1].replies.map(r => r.id), ["c"]);
});

test("removing a reply keeps its siblings while removing the root hides the thread", () => {
  const rows = [{ id: "original" }, { id: "root" }, { id: "middle", parentId: "root" }, { id: "last", parentId: "root" }];
  const afterReply = postThreads(rows.filter(r => r.id !== "middle"));
  assert.deepEqual(afterReply[0].replies.map(r => r.id), ["last"]);
  assert.deepEqual(postThreads(rows.filter(r => r.id !== "root")), [{ root: rows[0], replies: [] }]);
});

test("relative timestamps show the same minute and week transitions", () => {
  const at = "2027-01-01T01:00:00Z";
  assert.equal(commentAge(at, Date.parse(at) - 1), "vừa xong");
  assert.equal(commentAge(at, Date.parse(at) + 60000), "1 phút trước");
  assert.equal(commentAge(at, Date.parse(at) + 604800000), "1 tuần trước");
});
