import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
require("ts-node").register({ transpileOnly: true, skipProject: true, compilerOptions: { jsx: "react-jsx", module: "CommonJS", moduleResolution: "node" } });
const { postThreads, postDiscussion, recordDiscussion, applyDiscussionChange, commentAge } = require("./post-threads.ts");

test("mobile follows the confirmed comment in this list once, including a delayed reply", t => {
  const React = require("react");
  const { useSentCommentScroll: runHook } = require("../components/discussion/use-sent-comment-scroll.ts");
  let mobile = true, target, effect, frame, match;
  const calls = [];
  const list = { current: { querySelector: selector => selector === '[data-comment-id="reply"]' ? match : null } };
  t.mock.method(React, "useRef", () => list);
  t.mock.method(React, "useState", () => [target, id => { target = id; }]);
  t.mock.method(React, "useCallback", fn => fn);
  t.mock.method(React, "useEffect", fn => { effect = fn; });
  const browser = {
    window: { matchMedia: () => ({ matches: mobile }), innerHeight: 600 },
    document: { hidden: false }, CSS: { escape: id => id },
    requestAnimationFrame: fn => { frame = fn; return 1; },
    cancelAnimationFrame: () => { frame = undefined; }
  };
  for (const [key, value] of Object.entries(browser)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => { if (previous) Object.defineProperty(globalThis, key, previous); else delete globalThis[key]; });
  }
  function render() {
    const { reveal } = runHook([]);
    effect();
    const callback = frame;
    frame = undefined;
    callback?.();
    return reveal;
  }
  render()("reply");
  render(); // The saved row isn't in the list yet.
  assert.deepEqual(calls, []);
  match = { getClientRects: () => [{}], getBoundingClientRect: () => ({ height: 70 }),
    scrollIntoView: options => calls.push(options.block) };
  render();
  render();
  assert.deepEqual(calls, ["center"]);
  match.getBoundingClientRect = () => ({ height: 900 });
  render()("reply");
  render();
  assert.deepEqual(calls, ["center", "start"]);
  match.getClientRects = () => [];
  render()("reply");
  render();
  match.getClientRects = () => [{}];
  render();
  mobile = false;
  render()("reply");
  render();
  assert.deepEqual(calls, ["center", "start"]);
});

test("request writes display only the saved message without waiting for a route refresh", async t => {
  const unregister = require("tsconfig-paths").register({
    baseUrl: fileURLToPath(new URL("../", import.meta.url)),
    paths: { "@/*": ["*"], "server-only": ["../../node_modules/next/dist/compiled/server-only/empty.js"] }
  });
  t.after(unregister);
  const refreshed = [];
  for (const [path, exports] of [
    ["./auth-session.ts", { getSessionAccessToken: async () => "test" }],
    ["./api-base.ts", { getApiBaseUrl: () => "https://example.invalid" }],
    ["./request-api.ts", {}],
    ["next/cache", { revalidatePath: path => refreshed.push(path) }]
  ]) {
    const key = require.resolve(path);
    const original = require.cache[key];
    require.cache[key] = { exports, loaded: true };
    t.after(() => { if (original) require.cache[key] = original; else delete require.cache[key]; });
  }
  const { commentRequestAction } = require("./request-actions.ts");
  t.after(() => {
    delete require.cache[require.resolve("./request-actions.ts")];
    delete require.cache[require.resolve("./discussion-api.ts")];
  });
  const at = "2027-01-02T03:00:00.000Z";
  const saved = { id: "c", requestId: "req", parentId: null, createdAt: at, updatedAt: at, deletedAt: null,
    body: "Đã lưu", bodyHtml: "<b>Đã lưu</b>", author: { fullName: "QA" }, attachments: [],
    canEdit: true, canDelete: true, editableUntil: null };
  let response = saved;
  const send = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://example.invalid/requests/req/comments");
    assert.equal(options.method, "POST");
    return response ? Response.json(response, { status: 201 }) : Response.json({ message: "locked" }, { status: 403 });
  });
  const create = parent => commentRequestAction("req", "", "unsanitized", undefined, parent, "created-row");
  const result = await create();
  assert.deepEqual(result.data.comment, { id: "c", at, updatedAt: at, parentId: null, body: saved.body,
    bodyHtml: saved.bodyHtml, author: saved.author, attachments: [], canEdit: true, canDelete: true, editableUntil: null });
  response = { ...saved, parentId: "root", attachments: [{ id: "f", fileName: "abc.pdf", size: 1 }] };
  const reply = await create("child");
  assert.equal(reply.data.comment.parentId, "root");
  assert.deepEqual(reply.data.comment.attachments, response.attachments);
  response = null;
  assert.deepEqual(await create(), { ok: false, error: "locked" });
  assert.equal(send.mock.callCount(), 3);
  assert.deepEqual(refreshed, []);
  for (response of [{ id: "c" }, { ...saved, requestId: "other" }, { ...saved, deletedAt: at }]) {
    assert.deepEqual(await create(), { ok: true, data: { id: "c" } });
    assert.ok(refreshed.includes("/user/requests/detail"));
    refreshed.length = 0;
  }
  response = saved;
  assert.deepEqual(await commentRequestAction("req", "legacy"), { ok: true, data: { id: "c" } });
  assert.ok(refreshed.includes("/user/requests/detail"));
  assert.equal(send.mock.callCount(), 7);
});

test("record threads retain permissions, hide a removed thread and never overwrite a newer edit", () => {
  const root = { id: "r", body: "old", canEdit: false, updatedAt: "2027-01-02T00:00:00Z" };
  const child = { id: "c", parentId: "r" };
  const edit = { id: "r", body: "new", canEdit: true, updatedAt: "2027-01-02T00:00:01Z" };
  const changes = new Map([["r", edit]]);
  const result = recordDiscussion([root, child], changes);
  assert.equal(result.count, 2);
  assert.equal(result.threads[0].root.body, "new");
  assert.equal(result.threads[0].root.canEdit, false);
  const newer = { ...root, body: "latest", updatedAt: "2027-01-02T00:00:02Z" };
  assert.equal(recordDiscussion([newer, child], changes).threads[0].root, newer);
  assert.equal(recordDiscussion([child], changes).count, 0);
  assert.equal(recordDiscussion([root, child], new Map([["c", null]])).count, 1);
  assert.deepEqual(recordDiscussion([root, child], new Map([["r", null]])).comments, []);
});

test("a saved edit updates the body, files and timestamp together without moving or recounting the row", () => {
  const original = "2027-01-01T00:00:00Z";
  const saved = "2027-01-01T00:00:01Z";
  const root = { id: "root", body: "before", updatedAt: original, author: { fullName: "QA" } };
  const reply = { id: "reply", parentId: "root", updatedAt: original, canEdit: true, attachments: [{ id: "file" }] };
  const before = postDiscussion([root, reply]);
  const edit = { postId: "p", body: "after", bodyHtml: "<b>after</b>", updatedAt: saved, editedAt: saved, attachments: [] };
  const updated = applyDiscussionChange(before, { ...edit, id: root.id });
  const both = applyDiscussionChange(updated, { ...edit, id: reply.id });
  assert.equal(both.count, 2);
  assert.equal(both.threads[0].root.author, root.author);
  assert.equal(both.threads[0].root.editedAt, saved);
  assert.equal(both.threads[0].root.bodyHtml, edit.bodyHtml);
  assert.deepEqual(both.threads[0].replies[0], { ...reply, body: edit.body, bodyHtml: edit.bodyHtml,
    updatedAt: saved, editedAt: saved, attachments: [] });
  assert.equal(before.comments[0].body, "before");
  assert.equal(before.comments[1].attachments.length, 1);
  assert.equal(applyDiscussionChange(both, { ...edit, id: root.id, updatedAt: original }), both);
  const empty = applyDiscussionChange(both, []);
  assert.equal(applyDiscussionChange(empty, { ...edit, id: reply.id }), empty);
  assert.equal(applyDiscussionChange(both, null), both);
});

test("edits skip the second request only for confirmed rows on the same post and compatible tabs", async t => {
  const version = "2027-01-01T00:00:00Z";
  const saved = "2027-01-01T00:00:01Z";
  const edit = { id: "comment", postId: "post", body: "clean", bodyHtml: null, editedAt: saved, updatedAt: saved, attachments: [] };
  let result = { ok: true, data: { id: edit.id }, edit };
  for (const [path, exports] of [
    ["./auth-session.ts", { getSessionAccessToken: async () => "test" }],
    ["./api-base.ts", { getApiBaseUrl: () => "https://example.invalid" }],
    ["./discussion-api.ts", { sendDiscussion: async () => result }]
  ]) {
    const key = require.resolve(path);
    const original = require.cache[key];
    require.cache[key] = { exports, loaded: true };
    t.after(() => { if (original) require.cache[key] = original; else delete require.cache[key]; });
  }
  const read = t.mock.method(globalThis, "fetch", async () => Response.json([]));
  const { editPostComment } = require("./post-actions.ts");
  t.after(() => { delete require.cache[require.resolve("./post-actions.ts")]; });
  const send = (mode = "edited-row") => editPostComment("post", "comment", version, [], "draft", undefined, mode);
  assert.deepEqual(await send(), { ok: true, edit });
  assert.equal(read.mock.callCount(), 0);
  assert.deepEqual((await send(null)).comments, []);
  result = { ...result, edit: { ...edit, postId: "other" } };
  assert.deepEqual((await send()).comments, []);
  result = { ok: true, data: { id: edit.id } };
  assert.deepEqual((await send()).comments, []);
  result = { ok: false, error: "conflict" };
  assert.deepEqual(await send(), result);
  assert.equal(read.mock.callCount(), 3);
});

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

test("server HTML cannot accept a draft or a file before the discussion has hydrated", t => {
  const { createElement } = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const { AppRouterContext } = require("next/dist/shared/lib/app-router-context.shared-runtime");
  const unregister = require("tsconfig-paths").register({
    baseUrl: fileURLToPath(new URL("../", import.meta.url)), paths: { "@/*": ["*"] }
  });
  t.after(unregister);
  // Render the actual composer and editor without loading the Next CSS and icon bundles.
  for (const [path, exports] of [
    ["./icons.tsx", { CaretUp: "svg", CaretDown: "svg", Smiley: "svg", Paperclip: "svg", PaperPlaneTilt: "svg" }],
    ["../components/user/appendix.module.css", {}],
    ["../components/discussion/discussion.module.css", {}]
  ]) {
    const key = require.resolve(path);
    const original = require.cache[key];
    require.cache[key] = { exports, loaded: true };
    t.after(() => { if (original) require.cache[key] = original; else delete require.cache[key]; });
  }
  const { DiscussionComposer } = require("../components/discussion/discussion.tsx");
  const markup = renderToStaticMarkup(createElement(AppRouterContext.Provider, { value: {} },
    createElement(DiscussionComposer, { keywords: {}, onSend: assert.fail })));
  assert.doesNotMatch(markup, /contenteditable|<input|<button/i);
  assert.match(markup, /role="status"/);
});
