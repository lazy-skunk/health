import type { User } from "../shared/auth";
import { json, OperationError, perform } from "./http";
import type { Env } from "./index";

const sessionSeconds = 60 * 60 * 24 * 30;
type CookieName = "session" | "oauth";

export const randomToken = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");

async function hash(value: string) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
}

function cookieName(url: URL, kind: CookieName) {
  return `${url.protocol === "https:" ? "__Host-" : ""}hpt_${kind}`;
}

export function cookie(request: Request, url: URL, kind: CookieName) {
  const name = cookieName(url, kind);
  return request.headers
    .get("Cookie")
    ?.split(";")
    .map((v) => v.trim())
    .find((v) => v.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

export function setCookie(url: URL, kind: CookieName, value: string, seconds: number) {
  return `${cookieName(url, kind)}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${url.protocol === "https:" ? "; Secure" : ""}`;
}

function prepare(env: Env, sql: string) {
  try {
    return env.DB.prepare(sql);
  } catch (cause) {
    throw new OperationError("database.prepare", cause);
  }
}

export async function currentUser(request: Request, env: Env, url: URL): Promise<User | null> {
  const token = cookie(request, url, "session");
  if (!token) return null;
  const lookup = prepare(
    env,
    "SELECT user_json FROM sessions WHERE token_hash = ? AND expires_at > ?",
  ).bind(await hash(token), Date.now());
  const session = await perform("database.read", () => lookup.first<{ user_json: string }>());
  return session ? JSON.parse(session.user_json) : null;
}

async function revokeSession(env: Env, token: string) {
  return prepare(env, "DELETE FROM sessions WHERE token_hash = ?").bind(await hash(token));
}

export async function replaceSession(request: Request, env: Env, url: URL, user: User) {
  const old = cookie(request, url, "session");
  const token = randomToken();
  const now = Date.now();
  const statements = [
    prepare(env, "DELETE FROM sessions WHERE expires_at <= ?").bind(now),
    prepare(env, "INSERT INTO sessions (token_hash, user_json, expires_at) VALUES (?, ?, ?)").bind(
      await hash(token),
      JSON.stringify(user),
      now + sessionSeconds * 1000,
    ),
  ];
  if (old) statements.unshift(await revokeSession(env, old));
  await perform("database.write", () => env.DB.batch(statements));
  return setCookie(url, "session", token, sessionSeconds);
}

export async function logout(request: Request, env: Env, url: URL) {
  const token = cookie(request, url, "session");
  if (token) {
    const revoke = await revokeSession(env, token);
    await perform("database.write", () => revoke.run());
  }
  const response = json({ ok: true });
  response.headers.append("Set-Cookie", setCookie(url, "session", "", 0));
  return response;
}
