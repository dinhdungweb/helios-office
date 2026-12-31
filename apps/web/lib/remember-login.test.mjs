import test from "node:test";
import assert from "node:assert/strict";
import { isOfflineToken, sessionCookieMaxAges } from "./remember-login.ts";

const token = (claims) => `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;

test("AU-26 an unticked box makes cookies that end with the browser", () => {
  assert.deepEqual(sessionCookieMaxAges({ expires_in: 300, refresh_expires_in: 1800 }, false), {});
});
test("AU-26 a ticked box keeps the cookies as long as the session", () => {
  assert.deepEqual(sessionCookieMaxAges({ expires_in: 300, refresh_expires_in: 0 }, true), { access: 300, refresh: 2592000 });
  assert.deepEqual(sessionCookieMaxAges({ expires_in: 300, refresh_expires_in: 1800 }, true), { access: 300, refresh: 1800 });
});
test("AU-26 tells remembered refresh tokens from normal ones", () => {
  assert.equal(isOfflineToken(token({ typ: "Offline", name: "Dũng?>~" })), true);
  assert.equal(isOfflineToken(token({ typ: "Refresh" })), false);
  for (const bad of [undefined, "", "abc", "a.%.c"]) assert.equal(isOfflineToken(bad), false);
});
