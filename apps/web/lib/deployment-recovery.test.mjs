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
