import { ConfigService } from "@nestjs/config";
import { KeycloakAdminService } from "./keycloak-admin.service";

// Keycloak 26 as observed: user logout ends online sessions only, and an offline session is only
// found by DELETE with isOffline=true.
function fakeKeycloak(online: string[], offline: string[]) {
  const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body, text: async () => "" });
  return jest.fn(async (input: URL | string, init?: { method?: string }) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/token")) return json({ access_token: "admin", expires_in: 300 });
    if (url.pathname.endsWith("/clients")) return json(url.searchParams.get("clientId") === "web" ? [{ id: "web-uuid" }] : []);
    if (url.pathname.endsWith("/users/kc-1/logout")) { online.length = 0; return json(null, 204); }
    if (url.pathname.endsWith("/users/kc-1/sessions")) return json(online.map((id) => ({ id })));
    if (url.pathname.endsWith("/users/kc-1/offline-sessions/web-uuid")) return json(offline.map((id) => ({ id })));
    if (init?.method === "DELETE") {
      const from = url.searchParams.get("isOffline") === "true" ? offline : online;
      const at = from.indexOf(url.pathname.split("/").at(-1)!);
      if (at < 0) return json(null, 404);
      from.splice(at, 1);
      return json(null, 204);
    }
    throw new Error(`unexpected ${url}`);
  });
}

function setup(online: string[], offline: string[]) {
  global.fetch = fakeKeycloak(online, offline) as never;
  return new KeycloakAdminService(new ConfigService({ KEYCLOAK_ISSUER: "http://kc.test/realms/qa", KEYCLOAK_CLIENT_ID: "web" }));
}

describe("AU-26 remembered sessions", () => {
  const original = global.fetch;
  afterEach(() => { global.fetch = original; });

  it("lists remembered sessions with the normal ones", async () => {
    const sessions = await setup(["a"], ["b"]).listUserSessions("kc-1");
    expect(sessions.map((session) => session.id)).toEqual(["a", "b"]);
  });

  it("ends remembered sessions on force logout", async () => {
    const online = ["a"], offline = ["b", "c"];
    await setup(online, offline).logoutUser("kc-1");
    expect([online, offline]).toEqual([[], []]);
  });

  it.each(["a", "b", "gone"])("ends only session %s", async (id) => {
    const online = ["a", "x"], offline = ["b", "y"];
    await setup(online, offline).deleteSession(id);
    expect([...online, ...offline]).toEqual(["a", "x", "b", "y"].filter((item) => item !== id));
  });
});
