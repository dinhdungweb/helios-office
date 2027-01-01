import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
require("ts-node").register({ transpileOnly: true, skipProject: true, compilerOptions: { module: "CommonJS", moduleResolution: "node" } });
const { postThreads, postDiscussion, commentAge } = require("./post-threads.ts");

test("the badge follows the rendered roots and replies including a final zero", () => {
  const root = { id: "root" };
  const first = { id: "first", parentId: root.id };
  const second = { id: "second", parentId: root.id };
  const edited = { ...first, body: "updated" };
  const snapshots = [[], [root], [root, first], [root, edited], [root, edited, second],
    [root, second], [second], []].map(postDiscussion);
  assert.deepEqual(snapshots.map(d => d.count), [0, 1, 2, 2, 3, 2, 0, 0]);
  assert.equal(snapshots[3].threads[0].replies[0].body, "updated");
  assert.equal(snapshots[6].threads.length, 0);
});

test("each successful post action returns the refreshed discussion and failed writes never load rows", async t => {
  const calls = [];
  let success = true;
  const stub = (path, exports) => {
    const key = require.resolve(path);
    const original = require.cache[key];
    require.cache[key] = { exports, loaded: true };
    t.after(() => { if (original) require.cache[key] = original; else delete require.cache[key]; });
  };
  stub("./auth-session.ts", { getSessionAccessToken: async () => "test" });
  stub("./api-base.ts", { getApiBaseUrl: () => "https://example.invalid" });
  stub("./discussion-api.ts", { sendDiscussion: async (channel, id, body, html, files, change) => {
    calls.push([channel, id, change?.type ?? "create"]);
    return success ? { ok: true, data: { id: "comment" } } : { ok: false, error: "conflict" };
  } });
  let rows = [{ id: "comment" }];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push([url, options.cache]);
    if (rows === null) throw new Error("read unavailable");
    return Response.json(rows);
  });
  const { commentOnPost, editPostComment, deletePostComment } = require("./post-actions.ts");
  t.after(() => { delete require.cache[require.resolve("./post-actions.ts")]; });
  const version = "2027-01-01T00:00:00Z";
  assert.deepEqual((await commentOnPost("post", "body")).comments, rows);
  rows = [...rows, { id: "reply", parentId: "comment" }];
  assert.deepEqual((await commentOnPost("post", "body", undefined, "comment")).comments, rows);
  rows[1].body = "edited";
  assert.deepEqual((await editPostComment("post", "reply", version, [], "edited")).comments, rows);
  rows = [];
  assert.deepEqual((await deletePostComment("post", "comment", version)).comments, []);
  rows = null;
  const committed = await commentOnPost("post", "body");
  assert.equal(committed.ok, true);
  assert.equal(committed.comments, null);
  success = false;
  assert.deepEqual(await deletePostComment("post", "comment", version), { ok: false, error: "conflict" });
  const read = ["https://example.invalid/posts/post/comments", "no-store"];
  assert.deepEqual(calls, [
    ["posts", "post", "create"], read, ["posts", "post", "reply"], read,
    ["posts", "reply", "edit"], read, ["posts", "comment", "delete"], read,
    ["posts", "post", "create"], read, ["posts", "comment", "delete"]
  ]);
});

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
