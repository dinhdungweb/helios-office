import assert from "node:assert/strict";
import { test } from "node:test";
import { reserveDeploymentReload } from "./deployment-recovery.ts";
import { requestPasswordReset } from "./forgot-password-client.ts";

test("CORE-31: only one recovery per tab in a 30 second window", () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  };
  assert.equal(reserveDeploymentReload(storage, 100), true);
  assert.equal(reserveDeploymentReload(storage, 100), false);
  assert.equal(reserveDeploymentReload(storage, 30099), false);
  assert.equal(reserveDeploymentReload(storage, 30100), true);
  assert.deepEqual([...values.values()], ["30100"]);
});

test("AU-14: use a stable same-origin URL and send just the login", async t => {
  const result = { ok: true, message: "Đã gửi" };
  const fetchMock = t.mock.method(globalThis, "fetch", async () => Response.json(result));
  const form = new FormData();
  form.set("login", "qa");
  form.set("other", "ignored");
  assert.deepEqual(await requestPasswordReset({ ok: false }, form), result);
  assert.equal(fetchMock.mock.callCount(), 1);
  const [url, options] = fetchMock.mock.calls[0].arguments;
  assert.equal(url, "/api/auth/forgot-password");
  assert.equal(options.method, "POST");
  assert.equal(options.cache, "no-store");
  assert.equal(options.redirect, "error");
  assert.deepEqual(JSON.parse(options.body), { login: "qa" });
});

test("AU-14: do not repeat a request on missing or invalid responses", async t => {
  for (const respond of [
    async () => { throw new Error("network"); },
    async () => new Response(null, { status: 503 }),
    async () => new Response("<html>")
  ]) {
    const fetchMock = t.mock.method(globalThis, "fetch", respond);
    const result = await requestPasswordReset({ ok: false }, new FormData());
    assert.equal(result.ok, false);
    assert.ok(result.error);
    assert.equal(fetchMock.mock.callCount(), 1);
    fetchMock.mock.restore();
  }
});

test("AT-01: an existing tab polls a stable URL after deployment, preserving its page and search", async t => {
  const { attendanceReportChanged } = await import("./attendance-report-version.ts");
  const controller = new AbortController();
  const poll = () => attendanceReportChanged("board", "2026-12", 2, "Hà & An", "before", controller.signal);
  const responses = [
    Response.json({ version: "before" }), new Response(null, { status: 503 }),
    Response.json({}), Response.json({ version: "after" }), Response.json({ version: null })
  ];
  const mock = t.mock.method(globalThis, "fetch", async () => responses.shift());
  for (const expected of [false, false, false, true, true]) assert.equal(await poll(), expected);
  assert.equal(mock.mock.callCount(), 5);
  for (const { arguments: [url, options] } of mock.mock.calls) {
    assert.equal(url, "/api/attendance/report-version?id=board&month=2026-12&page=2&q=H%C3%A0+%26+An");
    assert.equal(options.cache, "no-store");
    assert.equal(options.credentials, "same-origin");
    assert.equal(options.redirect, "error");
    assert.equal(options.signal, controller.signal);
  }
});

test("AT-01: version endpoint forwards only the authenticated report scope and returns no cached data", async t => {
  const { registerHooks } = await import("node:module");
  const stubs = new Map([
    ["@/lib/api-base", 'export const getApiBaseUrl = () => "https://api.test/api/v1"'],
    ["@/lib/auth-session", 'export let token = null; export const getSessionAccessToken = () => token; export const login = () => { token = "fixture" }']
  ]);
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (stubs.has(name)) return { url: "data:text/javascript," + encodeURIComponent(stubs.get(name)), shortCircuit: true };
      return next(name, context);
    }
  });
  t.after(() => hooks.deregister());
  const { GET } = await import("../app/api/attendance/report-version/route.ts");
  const { login } = await import("@/lib/auth-session");
  const id = "00000000-0000-4000-8000-000000000001";
  const url = "https://office.test/api/attendance/report-version?id=" + id + "&month=2026-12&page=2&q=A%26B&limit=200&shared=1";
  const read = async (input, status) => {
    const response = await GET(new Request(input));
    assert.equal(response.status, status);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    return response;
  };
  const upstream = t.mock.method(globalThis, "fetch", async () => Response.json({ version: "new", privateData: "ignored" }));
  await read(url, 401);
  login();
  await read(url.replace(id, ".."), 400);
  await read(url.replace("page=2", "page=0"), 400);
  assert.equal(upstream.mock.callCount(), 0);
  assert.deepEqual(await (await read(url, 200)).json(), { version: "new" });
  const [path, options] = upstream.mock.calls[0].arguments;
  assert.equal(path, "https://api.test/api/v1/attendance-templates/" + id + "/report-version?month=2026-12&page=2&limit=50&q=A%26B");
  assert.equal(options.headers.Authorization, "Bearer fixture");
  assert.equal(options.cache, "no-store");
  upstream.mock.mockImplementation(async () => new Response(null, { status: 403 }));
  await read(url, 403);
  upstream.mock.mockImplementation(async () => Response.json({ version: null }));
  assert.deepEqual(await (await read(url, 200)).json(), { version: null });
});

const dayId = "00000000-0000-4000-8000-000000000015";
const sampleDay = {
  id: dayId, employee: { id: "qa" }, workDate: "2026-12-25",
  flags: [], punches: [], adjustments: [], status: "absent"
};

test("AT-15: a tab reads the same day across builds without an action id or stale response", async t => {
  const { readAttendanceDay } = await import("./attendance-day-client.ts");
  const signal = new AbortController().signal;
  const upstream = t.mock.method(globalThis, "fetch", async () => Response.json(sampleDay));
  assert.deepEqual(await readAttendanceDay(dayId, signal), { ok: true, data: sampleDay });
  const recalculated = { ...sampleDay, status: "missing_checkout", punches: [{ direction: "in" }] };
  upstream.mock.mockImplementation(async () => Response.json(recalculated));
  assert.deepEqual(await readAttendanceDay(dayId, signal), { ok: true, data: recalculated });
  for (const { arguments: [url, options] } of upstream.mock.calls) {
    assert.equal(url, "/api/attendance/day?id=" + dayId);
    assert.deepEqual(options, { cache: "no-store", credentials: "same-origin", redirect: "error", signal });
  }
});

test("AT-15: a failed, cancelled or mismatched read resolves to an error without posting or retrying", async t => {
  const { readAttendanceDay } = await import("./attendance-day-client.ts");
  for (const respond of [
    async () => { throw new TypeError("offline"); },
    async () => { throw new DOMException("expired", "TimeoutError"); },
    async () => { throw new DOMException("cancelled", "AbortError"); },
    async () => Response.json({ ...sampleDay, id: "wrong" }),
    async () => Response.json({ id: dayId }),
    async () => new Response("<html>"),
    ...[401, 403, 404, 502].map(status => async () => new Response(null, { status }))
  ]) {
    const request = t.mock.method(globalThis, "fetch", respond);
    const result = await readAttendanceDay(dayId, new AbortController().signal);
    assert.equal(result.ok, false);
    assert.ok(result.error);
    assert.equal(request.mock.callCount(), 1);
    request.mock.restore();
  }
});

test("AT-15: day route uses the session and a single scoped UUID, never caches or forwards upstream errors", async t => {
  const { registerHooks } = await import("node:module");
  const modules = new Map([
    ["@/lib/api-base", 'export const getApiBaseUrl = () => "https://day.test/api/v1"'],
    ["@/lib/auth-session", 'let loggedIn = false; export const getSessionAccessToken = () => loggedIn ? "user" : null; export const signIn = () => { loggedIn = true }']
  ]);
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (modules.has(name)) return { url: "data:text/javascript," + encodeURIComponent(modules.get(name)), shortCircuit: true };
      return next(name, context);
    }
  });
  t.after(() => hooks.deregister());
  const { GET } = await import("../app/api/attendance/day/route.ts");
  const { signIn } = await import("@/lib/auth-session");
  const upstream = t.mock.method(globalThis, "fetch", async () => Response.json(sampleDay));
  const read = async (id, status) => {
    const request = new Request("https://office.test/api/attendance/day?id=" + id + "&employeeId=other&shared=1");
    const response = await GET(request);
    assert.equal(response.status, status);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    if (!response.ok) assert.equal(await response.text(), "");
    return response;
  };
  await read(dayId, 401);
  signIn();
  await read("..%2Fusers", 400);
  assert.equal(upstream.mock.callCount(), 0);
  assert.deepEqual(await (await read(dayId, 200)).json(), sampleDay);
  const [url, options] = upstream.mock.calls[0].arguments;
  assert.equal(url, "https://day.test/api/v1/attendance/" + dayId);
  assert.deepEqual(options.headers, { Authorization: "Bearer user" });
  assert.equal(options.cache, "no-store");
  assert.equal(options.redirect, "error");
  for (const status of [401, 403, 404, 500]) {
    upstream.mock.mockImplementation(async () => new Response("private", { status }));
    await read(dayId, status === 500 ? 502 : status);
  }
  upstream.mock.mockImplementation(async () => Response.json({ ...sampleDay, id: "wrong" }));
  await read(dayId, 502);
});
