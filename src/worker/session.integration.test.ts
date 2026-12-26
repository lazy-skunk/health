/// <reference types="node" />
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { SQLInputValue } from "node:sqlite";

import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import worker from "./index";
import type { Env, Statement } from "./index";

let database: DatabaseSync;
let env: Env;
beforeEach(() => {
  database = new DatabaseSync(":memory:");
  const migrations = new URL("../../migrations/", import.meta.url);
  for (const file of readdirSync(migrations)
    .filter((file) => file.endsWith(".sql"))
    .sort())
    database.exec(readFileSync(new URL(file, migrations), "utf8"));
  env = {
    GOOGLE_CLIENT_ID: "test-client",
    GOOGLE_CLIENT_SECRET: "test-secret",
    ASSETS: { fetch: async () => new Response("app") },
    DB: {
      async batch<T>(statements: Statement[]) {
        database.exec("BEGIN");
        try {
          const results = [];
          for (const statement of statements) results.push(await statement.all<T>());
          database.exec("COMMIT");
          return results;
        } catch (error) {
          database.exec("ROLLBACK");
          throw error;
        }
      },
      prepare(sql) {
        const query = database.prepare(sql);
        let values: SQLInputValue[] = [];
        return {
          bind(...input) {
            values = input as SQLInputValue[];
            return this;
          },
          async first<T>() {
            return (query.get(...values) ?? null) as T | null;
          },
          async all<T>() {
            return { results: query.all(...values) as T[] };
          },
          async run() {
            return query.run(...values);
          },
        };
      },
    },
  };
});
afterEach(() => {
  database.close();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function request(
  path: string,
  cookie = "",
  method = "GET",
  body?: unknown,
  owner = "alice",
  revision?: number,
) {
  return new Request(`https://app.example/api/${path}`, {
    method,
    headers: {
      Cookie: cookie,
      Origin: "https://app.example",
      "Content-Type": "application/json",
      "X-Expected-User": owner,
      "If-Match": String(revision ?? 0),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
async function authenticate(id: string, oldCookie = "") {
  const start = await worker.fetch(request("auth/google"), env);
  const target = new URL(start.headers.get("Location")!);
  expect(target.origin).toBe("https://accounts.google.com");
  expect(target.searchParams.get("redirect_uri")).toBe("https://app.example/api/auth/callback");
  expect(target.searchParams.get("code_challenge_method")).toBe("S256");
  expect(target.searchParams.get("state")).toBeTruthy();
  expect(start.headers.get("Set-Cookie")).toContain("HttpOnly; SameSite=Lax; Max-Age=600; Secure");
  const oauthCookie = start.headers.getSetCookie()[0].split(";")[0];
  const verifier = oauthCookie.split("=")[1].split(".")[1];
  const fetcher = vi.fn(async (input: string, init?: RequestInit) => {
    if (input === "https://oauth2.googleapis.com/token") {
      const body = init?.body as URLSearchParams;
      expect(body.get("client_secret")).toBe("test-secret");
      expect(body.get("redirect_uri")).toBe("https://app.example/api/auth/callback");
      expect(body.get("code_verifier")).toBe(verifier);
      expect(body.get("code")).toBe("test-code");
      return Response.json({ access_token: "google-access-token" });
    }
    expect(input).toBe("https://openidconnect.googleapis.com/v1/userinfo");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer google-access-token");
    return Response.json({ sub: id, email: `${id}@example.com`, name: id });
  });
  vi.stubGlobal("fetch", fetcher);
  const response = await worker.fetch(
    request(
      `auth/callback?state=${target.searchParams.get("state")}&code=test-code`,
      [oauthCookie, oldCookie].filter(Boolean).join("; "),
    ),
    env,
  );
  return response;
}
async function login(id: string, oldCookie = "") {
  const response = await authenticate(id, oldCookie);
  expect(response.status).toBe(302);
  expect(response.headers.get("Location")).toBe("/");
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const session = response.headers
    .getSetCookie()
    .find((value) => value.startsWith("__Host-hpt_session="))!;
  expect(session).toContain("HttpOnly; SameSite=Lax; Max-Age=2592000; Secure");
  expect(
    response.headers
      .getSetCookie()
      .some((value) => value.startsWith("__Host-hpt_oauth=;") && value.includes("Max-Age=0")),
  ).toBe(true);
  return session.split(";")[0];
}

describe("OAuth and session integration with the SQLite migration", () => {
  it("rejects cross-origin logout and keeps the session active", async () => {
    const cookie = await login("alice");
    const logout = request("logout", cookie, "POST");
    logout.headers.set("Origin", "https://evil.example");
    expect((await worker.fetch(logout, env)).status).toBe(403);
    expect(await (await worker.fetch(request("session", cookie), env)).json()).toMatchObject({
      user: { id: "alice" },
    });
  });

  it("rejects OAuth callbacks with a mismatched state", async () => {
    const start = await worker.fetch(request("auth/google"), env);
    const cookie = start.headers.getSetCookie()[0].split(";")[0];
    const response = await worker.fetch(
      request("auth/callback?code=forged&state=forged", cookie),
      env,
    );
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/auth/error?reason=expired");
    expect(database.prepare("SELECT COUNT(*) AS count FROM sessions").get()?.count).toBe(0);
  });
  it("keeps the active session if the replacement fails and revokes it after success", async () => {
    const alice = await login("alice");
    database.exec(
      "CREATE TRIGGER reject_login BEFORE INSERT ON sessions BEGIN SELECT RAISE(ABORT, 'test'); END",
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failed = await authenticate("bob", alice);
    expect(failed.status).toBe(303);
    expect(await (await worker.fetch(request("session", alice), env)).json()).toMatchObject({
      user: { id: "alice" },
    });
    database.exec("DROP TRIGGER reject_login");
    const bob = await login("bob", alice);
    expect(await (await worker.fetch(request("session", alice), env)).json()).toEqual({
      user: null,
    });
    expect(await (await worker.fetch(request("session", bob), env)).json()).toMatchObject({
      user: { id: "bob" },
    });
  });

  it("does not create a session when Google returns a non-string subject", async () => {
    const start = await worker.fetch(request("auth/google"), env);
    const target = new URL(start.headers.get("Location")!);
    const cookie = start.headers.getSetCookie()[0].split(";")[0];
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ access_token: "valid" }))
        .mockResolvedValueOnce(Response.json({ sub: 123 })),
    );
    const response = await worker.fetch(
      request(`auth/callback?code=test&state=${target.searchParams.get("state")}`, cookie),
      env,
    );
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/auth/error?reason=failed");
    expect(database.prepare("SELECT COUNT(*) AS count FROM sessions").get()?.count).toBe(0);
  });

  it("rejects stale updates even when only body fat differs", async () => {
    // Arrange
    const cookie = await login("alice");
    const record = { date: "2025-01-01", weight: 60 };

    // Act
    const created = await worker.fetch(request("records", cookie, "PUT", record, "alice", 0), env);

    // Assert
    expect(created.status).toBe(200);
    expect(
      (
        await worker.fetch(
          request("records", cookie, "PUT", { ...record, weight: 61 }, "alice", 1),
          env,
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await worker.fetch(
          request("records", cookie, "PUT", { ...record, weight: 61, body_fat: 21 }, "alice", 1),
          env,
        )
      ).status,
    ).toBe(412);
    expect(await (await worker.fetch(request("records", cookie), env)).json()).toMatchObject([
      { weight: 61, revision: 2 },
    ]);
  });
  it("returns the complete history newest first", async () => {
    // Arrange
    const cookie = await login("alice");
    for (let index = 0; index < 105; index++) {
      const date = new Date(Date.UTC(2025, 0, index + 1)).toISOString().slice(0, 10);
      database
        .prepare(
          "INSERT INTO body_compositions(user_id,date,weight,body_fat) VALUES('alice',?,60,NULL)",
        )
        .run(date);
    }

    // Act
    const body = (await (await worker.fetch(request("records", cookie), env)).json()) as {
      date: string;
    }[];

    // Assert
    expect(body).toHaveLength(105);
    expect(body[0].date).toBe("2025-04-15");
    expect(body[104].date).toBe("2025-01-01");
  });
  it("logs in, saves and updates a record, isolates accounts and revokes logout sessions", async () => {
    // Arrange
    const cookie = await login("alice");
    const rawToken = cookie.split("=")[1];

    // Act
    const row = database.prepare("SELECT token_hash, user_json FROM sessions").get()!;

    // Assert
    expect(row.token_hash).not.toBe(rawToken);
    expect(row.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.user_json).not.toContain("google-access-token");
    expect(await (await worker.fetch(request("session", cookie), env)).json()).toMatchObject({
      user: { id: "alice" },
    });

    // Arrange
    const record = { date: "2025-01-01", weight: 60, body_fat: 19.5 };

    // Act
    const created = await worker.fetch(
      request("records", cookie, "PUT", { ...record, user_id: "bob" }),
      env,
    );

    // Assert
    expect(created.status).toBe(200);
    expect(
      (
        await worker.fetch(
          request("records", cookie, "PUT", { ...record, weight: 61 }, "alice", 1),
          env,
        )
      ).status,
    ).toBe(200);
    const records = await worker.fetch(request("records", cookie), env);
    expect(records.headers.get("Cache-Control")).toBe("no-store");
    expect(await records.json()).toEqual([{ ...record, weight: 61, revision: 2 }]);
    for (const invalid of [
      { ...record, weight: -1 },
      { ...record, body_fat: 100 },
      { ...record, date: "2025-02-30" },
    ])
      expect((await worker.fetch(request("records", cookie, "PUT", invalid), env)).status).toBe(
        400,
      );
    const bob = await login("bob");
    expect(
      await (
        await worker.fetch(request("records?user_id=alice", bob, "GET", undefined, "bob"), env)
      ).json(),
    ).toEqual([]);
    expect(
      (await worker.fetch(request("records", bob, "GET", undefined, "alice"), env)).status,
    ).toBe(409);
    expect((await worker.fetch(request("records", bob, "PUT", record, "alice"), env)).status).toBe(
      409,
    );
    expect(
      database
        .prepare("SELECT COUNT(*) AS count FROM body_compositions WHERE user_id = 'bob'")
        .get()?.count,
    ).toBe(0);

    // Act
    const logout = await worker.fetch(request("logout", cookie, "POST"), env);

    // Assert
    expect(logout.status).toBe(200);
    expect(logout.headers.get("Set-Cookie")).toContain("Max-Age=0");
    expect(await (await worker.fetch(request("session", cookie), env)).json()).toEqual({
      user: null,
    });
    expect((await worker.fetch(request("records", cookie), env)).status).toBe(401);
  });
  it("logs a database failure with a request id without exposing private values", async () => {
    // Arrange
    const cookie = await login("alice");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    database.exec("DROP TABLE sessions");

    // Act
    const response = await worker.fetch(request("session?code=private-code", cookie), env);

    // Assert
    expect(response.status).toBe(500);
    const body = (await response.json()) as { requestId: string };
    expect(response.headers.get("X-Request-ID")).toBe(body.requestId);
    expect(log).toHaveBeenCalledWith(
      "Worker request failed",
      expect.objectContaining({
        requestId: body.requestId,
        route: "/api/session",
      }),
    );
    expect(JSON.stringify(log.mock.calls)).not.toContain("private-code");
    expect(JSON.stringify(log.mock.calls)).not.toContain(cookie);
    expect(JSON.stringify(log.mock.calls)).not.toContain("test-secret");
  });
});

it("deletes only the owner's body record at the expected revision", async () => {
  // Arrange
  const alice = await login("alice");
  const record = { date: "2025-01-01", weight: 60 };
  expect((await worker.fetch(request("records", alice, "PUT", record), env)).status).toBe(200);
  const bob = await login("bob");
  const path = "records?date=" + record.date;

  // Act
  const wrongOwner = await worker.fetch(request(path, bob, "DELETE", undefined, "bob", 1), env);

  // Assert
  expect(wrongOwner.status).toBe(412);
  expect(
    (await worker.fetch(request(path, alice, "DELETE", undefined, "alice", 2), env)).status,
  ).toBe(412);

  expect(await (await worker.fetch(request("records", alice), env)).json()).toHaveLength(1);
  for (const invalid of ["records", "records?date=2025-02-30"]) {
    expect(
      (await worker.fetch(request(invalid, alice, "DELETE", undefined, "alice", 1), env)).status,
    ).toBe(400);
  }
  expect(
    (await worker.fetch(request(path, alice, "DELETE", undefined, "alice", 0), env)).status,
  ).toBe(400);

  // Act
  const deleted = await worker.fetch(request(path, alice, "DELETE", undefined, "alice", 1), env);

  // Assert
  expect(deleted.status).toBe(200);
  expect(await (await worker.fetch(request("records", alice), env)).json()).toEqual([]);
});
