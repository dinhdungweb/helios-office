import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { AuthService } from "../src/modules/auth/auth.service";
import type { AuthenticatedUser } from "../src/modules/auth/auth.types";

// Boots the real AppModule so every registered route is covered, including routes added later.
// Only the database and Keycloak signature verification are replaced.

const SYNC_TOKEN = "e2e-attendance-sync-token";
const WEB_SERVICE_TOKEN = "e2e-web-service-token";

// Routes that authenticate without a user session. Adding to this list must be a deliberate decision.
const PUBLIC_ROUTES = new Set([
  "POST /api/v1/attendance/sync",
  "GET /api/v1/health",
  // AU-13/14: people who cannot sign in yet (temporary or forgotten password).
  "POST /api/v1/auth/change-temporary-password",
  "POST /api/v1/auth/forgot-password",
  // AU-20: authenticated by WEB_SERVICE_TOKEN instead of a session (tested below).
  "POST /api/v1/auth/login-events"
]);

type Route = { method: string; path: string };

type FakeAccount = {
  id: string;
  adminRole: "system_admin" | "user";
  permissions: string[];
};

const accounts: Record<string, FakeAccount> = {
  "token-no-permissions": { id: "acc-none", adminRole: "user", permissions: [] },
  "token-payroll-viewer": { id: "acc-payroll", adminRole: "user", permissions: ["permission.payroll.view"] },
  "token-approval-viewer": { id: "acc-approval-view", adminRole: "user", permissions: ["permission.approvals.view"] },
  "token-approval-manager": { id: "acc-approval-manage", adminRole: "user", permissions: ["permission.approvals.manage"] },
  "token-hr-dashboard": { id: "acc-hr", adminRole: "user", permissions: ["hr.dashboard.requests.view"] },
  "token-system-admin": { id: "acc-admin", adminRole: "system_admin", permissions: [] }
};

const accountsById = new Map(Object.values(accounts).map((account) => [account.id, account]));

// Any model method resolves to an empty result, so handlers reached by an authorized request
// return 200/404 instead of touching a real database.
function createPrismaStub() {
  const userAccount = {
    findUnique: async ({ where }: { where: { id: string } }) => {
      const account = accountsById.get(where.id);
      return account
        ? {
            id: account.id,
            adminRole: account.adminRole,
            accountStatus: "active",
            customPermissionsEnabled: false,
            customPermissions: null,
            permissionGroup: { status: "active", permissions: account.permissions }
          }
        : null;
    }
  };
  const permissionDefinition = {
    findMany: async () => [...new Set(Object.values(accounts).flatMap((account) => account.permissions))].map((key) => ({ key }))
  };
  const emptyModel = new Proxy({}, {
    get: (_target, method) => (method === "count" ? async () => 0 : method.toString().startsWith("findMany") ? async () => [] : async () => null)
  });

  return new Proxy(
    { userAccount, permissionDefinition, $connect: async () => undefined, $disconnect: async () => undefined },
    { get: (target, key) => (key in target ? target[key as keyof typeof target] : key === "then" ? undefined : emptyModel) }
  );
}

function fakeUser(token: string): AuthenticatedUser {
  const account = accounts[token];
  return {
    sub: account.id,
    roles: [],
    claims: {},
    account: {
      id: account.id,
      email: `${account.id}@helios.test`,
      displayName: account.id,
      employeeId: null,
      adminRole: account.adminRole,
      accountStatus: "active",
      effectivePermissionKeys: account.permissions
    }
  };
}

function listRoutes(app: INestApplication): Route[] {
  const expressApp = app.getHttpAdapter().getInstance();
  const stack = (expressApp.router ?? expressApp._router)?.stack ?? [];

  return stack
    .filter((layer: { route?: unknown }) => layer.route)
    .flatMap((layer: { route: { path: string; methods: Record<string, boolean> } }) =>
      Object.keys(layer.route.methods)
        .filter((method) => method !== "_all")
        .map((method) => ({ method: method.toUpperCase(), path: layer.route.path }))
    );
}

const concretePath = (path: string) => path.replace(/:[A-Za-z0-9_]+/g, "e2e-id");

describe("API authentication and permissions (e2e)", () => {
  let app: INestApplication;
  let routes: Route[];

  beforeAll(async () => {
    process.env.ATTENDANCE_SYNC_TOKEN = SYNC_TOKEN;
    process.env.WEB_SERVICE_TOKEN = WEB_SERVICE_TOKEN;
    // Nothing listens on port 9, so JWKS lookups fail deterministically regardless of local Keycloak.
    process.env.KEYCLOAK_ISSUER = "http://127.0.0.1:9/realms/helios-e2e";
    process.env.KEYCLOAK_ISSUERS = "";

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(createPrismaStub())
      .compile();

    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    const authService = app.get(AuthService);
    const verify = authService.verifyAuthorizationHeader.bind(authService);
    jest.spyOn(authService, "verifyAuthorizationHeader").mockImplementation(async (header) => {
      const token = typeof header === "string" ? header.replace(/^Bearer\s+/i, "") : "";
      return token in accounts ? fakeUser(token) : verify(header);
    });

    routes = listRoutes(app);
  });

  afterAll(async () => {
    await app?.close();
  });

  it("discovers the registered routes", () => {
    expect(routes.length).toBeGreaterThan(50);
  });

  it("restricts payroll previews to managers and evaluates a valid workbook", async () => {
    const server = request(app.getHttpServer());
    const input = {
      columns: [
        { key: "CONG", label: "Số công", source: "system", value: "CAL_WORKDAY", aggregate: "sum" },
        { key: "KET_QUA", label: "Kết quả", source: "formula", value: "=CONG * 100", aggregate: "sum" }
      ],
      segments: [{ systemValues: { CAL_WORKDAY: "1.5" }, importedValues: {} }]
    };
    const path = "/api/v1/payroll-templates/preview";
    await server.post(path).send(input).expect(401);
    await server.post(path).set("Authorization", "Bearer token-payroll-viewer").send(input).expect(403);
    const result = await server.post(path).set("Authorization", "Bearer token-system-admin").send(input).expect(200);
    expect(result.body.totals).toEqual({ CONG: "1.5", KET_QUA: "150" });
    await server.post(path).set("Authorization", "Bearer token-system-admin").send({ ...input, segments: [] }).expect(400);
  });

  it("routes the Excel import preview separately from the calculation preview and enforces payroll permissions", async () => {
    const server = request(app.getHttpServer());
    const path = "/api/v1/payroll-cycles/import/preview";
    const preview = (token: string) => server.post(path).set("Authorization", `Bearer ${token}`)
      .field("name", "Kỳ lương kiểm thử")
      .field("month", "2026-12")
      .field("kind", "primary")
      .field("headerRow", "1")
      .field("firstRow", "2")
      .field("codeColumn", "A")
      .field("nameColumn", "B")
      .field("amountColumn", "C")
      .attach("file", Buffer.from("invalid workbook"), "bang-luong.xlsx");

    await preview("token-payroll-viewer").expect(403);
    const response = await preview("token-system-admin").expect(400);
    expect(response.body.message).toBe("Không đọc được tệp Excel .xlsx.");

    await server.post("/api/v1/payroll-cycles/2ed4dd73-6acc-4bce-b744-a9a94eee1a7a/attachments")
      .set("Authorization", "Bearer token-payroll-viewer")
      .attach("file", Buffer.from("fixture"), "qa.pdf").expect(403);
  });

  it("protects the global comment limit and rejects invalid numbers before writing", async () => {
    const path = "/api/v1/admin-settings/system/comments";
    const server = request(app.getHttpServer());
    await server.get(path).set("Authorization", "Bearer token-no-permissions").expect(403);
    await server.patch(path).set("Authorization", "Bearer token-no-permissions")
      .send({ commentEditLimitHours: 0 }).expect(403);
    for (const commentEditLimitHours of [-1, 0.5, null, "2h"]) {
      await server.patch(path).set("Authorization", "Bearer token-system-admin").send({ commentEditLimitHours }).expect(400);
    }
  });

  // One request per route: the busy build server needs more than the default five seconds.
  it("rejects every non-public route without a token (401)", async () => {
    const failures: string[] = [];

    for (const route of routes) {
      const key = `${route.method} ${route.path}`;
      if (PUBLIC_ROUTES.has(key)) continue;

      const response = await request(app.getHttpServer())[route.method.toLowerCase() as "get"](concretePath(route.path));
      if (response.status !== 401) failures.push(`${key} → ${response.status}`);
    }

    expect(failures).toEqual([]);
  }, 60_000);

  it("only exposes the intended public routes", () => {
    const registered = new Set(routes.map((route) => `${route.method} ${route.path}`));
    for (const route of PUBLIC_ROUTES) expect(registered.has(route)).toBe(true);
  });

  it("answers a malformed token with 401, not 500", async () => {
    await request(app.getHttpServer()).get("/api/v1/auth/me").set("Authorization", "Bearer not-a-jwt").expect(401);
  });

  it("answers 503, not 500, when Keycloak cannot be reached to verify a token", async () => {
    const wellFormedJwt = "eyJhbGciOiJSUzI1NiIsImtpZCI6ImUyZSJ9.eyJzdWIiOiJ4In0.c2lnbmF0dXJl";
    await request(app.getHttpServer()).get("/api/v1/auth/me").set("Authorization", `Bearer ${wellFormedJwt}`).expect(503);
  });

  it("protects attendance sync with the machine token instead of a session", async () => {
    const server = app.getHttpServer();
    await request(server).post("/api/v1/attendance/sync").send({}).expect(401);
    await request(server).post("/api/v1/attendance/sync").set("Authorization", "Bearer token-system-admin").send({}).expect(401);
    const accepted = await request(server).post("/api/v1/attendance/sync").set("Authorization", `Bearer ${SYNC_TOKEN}`).send({});
    expect([401, 403]).not.toContain(accepted.status);
  });

  it("accepts login events only from the web server's service token", async () => {
    const server = app.getHttpServer();
    await request(server).post("/api/v1/auth/login-events").send({}).expect(401);
    await request(server).post("/api/v1/auth/login-events").set("Authorization", "Bearer token-system-admin").send({}).expect(401);
    // Past the guard; the empty body then fails validation.
    await request(server).post("/api/v1/auth/login-events").set("Authorization", `Bearer ${WEB_SERVICE_TOKEN}`).send({}).expect(400);
  });

  describe("permission rules for routes guarded in Phase 0", () => {
    const cases: Array<{ method: "get" | "post" | "patch"; path: string; body?: Record<string, unknown>; allowed: string[]; denied: string[] }> = [
      {
        method: "get",
        path: "/api/v1/payroll-cycles",
        allowed: ["token-payroll-viewer", "token-system-admin"],
        denied: ["token-no-permissions", "token-approval-manager"]
      },
      {
        method: "get",
        path: "/api/v1/payroll-cycles/e2e-cycle/items",
        allowed: ["token-payroll-viewer", "token-system-admin"],
        denied: ["token-no-permissions", "token-approval-manager"]
      },
      {
        method: "get",
        path: "/api/v1/payroll-cycles/scope-options",
        allowed: ["token-system-admin"],
        denied: ["token-payroll-viewer", "token-no-permissions"]
      },
      {
        method: "post",
        path: "/api/v1/payroll-cycles/summary/export",
        body: { cycleIds: ["e2e-cycle"] },
        allowed: ["token-system-admin"],
        denied: ["token-payroll-viewer", "token-no-permissions"]
      },
      {
        method: "get",
        path: "/api/v1/payroll-cycles/e2e-cycle/export",
        allowed: ["token-system-admin"],
        denied: ["token-payroll-viewer", "token-no-permissions", "token-approval-manager"]
      },
      {
        method: "get",
        path: "/api/v1/payroll-cycles/workflow",
        allowed: ["token-payroll-viewer"],
        denied: ["token-no-permissions"]
      },
      // Phase 3: anyone signed in has an inbox; being an assignee of the step is the permission to
      // decide, so accounts without an employee profile (all test accounts) are refused by the engine.
      {
        method: "get",
        path: "/api/v1/approvals",
        allowed: ["token-no-permissions", "token-approval-viewer", "token-payroll-viewer"],
        denied: []
      },
      {
        method: "post",
        path: "/api/v1/approvals/e2e-id/decision",
        body: { action: "approve" },
        allowed: [],
        denied: ["token-approval-manager", "token-system-admin", "token-approval-viewer", "token-no-permissions"]
      },
      {
        method: "get",
        path: "/api/v1/requests",
        allowed: ["token-no-permissions", "token-system-admin"],
        denied: []
      },
      {
        method: "post",
        path: "/api/v1/requests",
        body: { type: "leave", payload: {} },
        allowed: [],
        denied: ["token-no-permissions", "token-system-admin"]
      },
      {
        method: "get",
        path: "/api/v1/leave-requests",
        allowed: ["token-hr-dashboard", "token-system-admin"],
        denied: ["token-no-permissions", "token-payroll-viewer"]
      },
      {
        method: "get",
        path: "/api/v1/audit-logs",
        allowed: ["token-system-admin"],
        denied: ["token-no-permissions", "token-payroll-viewer", "token-approval-manager"]
      },
      {
        method: "get",
        path: "/api/v1/posts",
        allowed: ["token-no-permissions"],
        denied: []
      },
      {
        method: "get",
        path: "/api/v1/announcements",
        allowed: ["token-no-permissions"],
        denied: []
      },
      {
        method: "get",
        path: "/api/v1/notifications/unread",
        allowed: ["token-no-permissions"],
        denied: []
      }
    ];

    const denied = ["token-no-permissions", "token-system-admin"];
    cases.push(
      { method: "post", path: "/api/v1/approvals/e2e-id/forward", body: { employeeId: "peer", version: 1 }, allowed: [], denied },
      { method: "post", path: "/api/v1/approvals/bulk", body: { action: "approve", items: [{ stepId: "step", version: 1 }] }, allowed: [], denied },
      { method: "patch", path: "/api/v1/requests/e2e-id/followers", body: { employeeIds: ["peer"], version: 1 }, allowed: [], denied },
      { method: "post", path: "/api/v1/requests/e2e-id/attachments", allowed: [], denied },
      { method: "get", path: "/api/v1/requests/participants", allowed: [], denied }
    );

    for (const testCase of cases) {
      it(`${testCase.method.toUpperCase()} ${testCase.path}`, async () => {
        const server = app.getHttpServer();
        const body = testCase.body ?? (testCase.method === "post" ? { decision: "approved" } : undefined);

        for (const token of testCase.denied) {
          const response = await request(server)[testCase.method](testCase.path).set("Authorization", `Bearer ${token}`).send(body);
          expect({ token, status: response.status }).toEqual({ token, status: 403 });
        }

        for (const token of testCase.allowed) {
          const response = await request(server)[testCase.method](testCase.path).set("Authorization", `Bearer ${token}`).send(body);
          expect({ token, allowed: ![401, 403].includes(response.status) }).toEqual({ token, allowed: true });
        }
      });
    }
  });
});
