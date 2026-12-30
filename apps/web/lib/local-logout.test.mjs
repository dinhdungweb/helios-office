import test from "node:test";
import assert from "node:assert/strict";
import { localLogoutPair } from "./local-logout.ts";
test("AU-01 local Keycloak and QA ports", () => {
  for (const host of ["localhost", "127.0.0.1", "[::1]"])
    assert.equal(localLogoutPair("http://localhost:8080/realms/local", "http://" + host + ":3276/login"), true);
});
test("AU-01 browser sign-out stays enabled on public and mixed origins", () => {
  const local = "http://localhost:3276";
  for (const other of [
    "https://office.example.com",
    "https://localhost.example.com",
    "https://localhost@other.test",
    "https://127.0.0.1.test",
  ])
    for (const [issuer, target] of [
      [local, other],
      [other, local],
      [other, other],
    ])
      assert.equal(localLogoutPair(issuer, target), false);
});
