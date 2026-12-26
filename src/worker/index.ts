import { RequestTimeoutError } from "../shared/http";
import { authFailure, finishLogin, startLogin } from "./auth";
import { handleBodyRecords } from "./body-records";
import { json, OperationError, perform } from "./http";
import { currentUser, logout } from "./session";

export interface Statement {
  bind(...values: unknown[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
export interface Env {
  DB: {
    prepare(query: string): Statement;
    batch<T = unknown>(statements: Statement[]): Promise<{ results: T[] }[]>;
  };
  ASSETS: { fetch(request: Request): Promise<Response> };
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
}

export async function handleRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  if (!path.startsWith("/api/")) return env.ASSETS.fetch(request);
  if (!["GET", "HEAD"].includes(request.method) && request.headers.get("Origin") !== url.origin)
    return json({ error: "Invalid origin" }, 403);

  if (request.method === "GET") {
    if (path === "/api/auth/google") return startLogin(env, url);
    if (path === "/api/auth/callback") return finishLogin(request, env, url);
    if (path === "/api/session") return json({ user: await currentUser(request, env, url) });
  }
  if (path === "/api/logout" && request.method === "POST") return logout(request, env, url);

  if (path !== "/api/records") return json({ error: "Not found" }, 404);
  const user = await currentUser(request, env, url);
  if (!user) return json({ error: "Unauthorized" }, 401);
  const expectedUser = request.headers.get("X-Expected-User");
  if (!expectedUser) return json({ error: "Expected user is required" }, 400);
  if (expectedUser !== user.id) return json({ error: "Session changed" }, 409);
  return perform("database.records", () => handleBodyRecords(request, env, user.id));
}
export default {
  async fetch(request: Request, env: Env) {
    try {
      return await handleRequest(request, env);
    } catch (error) {
      const requestId = crypto.randomUUID();
      const pathname = new URL(request.url).pathname;
      const route = [
        "/api/session",
        "/api/logout",
        "/api/records",
        "/api/auth/google",
        "/api/auth/callback",
      ].includes(pathname)
        ? pathname
        : "other";
      // Do not log cookies, OAuth responses, query strings, SQL values or raw error messages.
      console.error("Worker request failed", {
        requestId,
        route,
        method: request.method,
        operation: error instanceof OperationError ? error.operation : "request",
        errorType: error instanceof Error ? error.name : "UnknownError",
      });
      const timedOut =
        error instanceof RequestTimeoutError ||
        (error instanceof OperationError && error.cause instanceof RequestTimeoutError);
      if (route === "/api/auth/google" || route === "/api/auth/callback")
        return authFailure(new URL(request.url), timedOut ? "timeout" : "failed", requestId);
      const response = json(
        { error: timedOut ? "Request timed out" : "Internal server error", requestId },
        timedOut ? 504 : 500,
      );
      response.headers.set("X-Request-ID", requestId);
      return response;
    }
  },
};
