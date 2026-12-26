import type { User } from "../shared/auth";
import { withRequestTimeout } from "../shared/http";
import { perform } from "./http";
import type { Env } from "./index";
import { cookie, randomToken, replaceSession, setCookie } from "./session";

const oauthSeconds = 600;

async function googleRequest(operation: "token" | "userinfo", url: string, init: RequestInit) {
  return perform(`google.${operation}`, () =>
    withRequestTimeout(async (signal) => {
      const response = await fetch(url, { ...init, signal });
      if (!response.ok) {
        console.warn("Google authentication failed", { operation, status: response.status });
        return null;
      }
      const value: unknown = await response.json();
      return value && typeof value === "object" ? value : null;
    }),
  );
}

export function authFailure(url: URL, reason: string, requestId?: string) {
  const params = new URLSearchParams({ reason });
  if (requestId) params.set("requestId", requestId);
  return new Response(null, {
    status: 303,
    headers: {
      Location: `/auth/error?${params}`,
      "Cache-Control": "no-store",
      "Set-Cookie": setCookie(url, "oauth", "", 0),
    },
  });
}

export async function startLogin(env: Env, url: URL) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return authFailure(url, "unavailable");
  const state = randomToken();
  const verifier = randomToken();
  const challenge = btoa(
    String.fromCharCode(
      ...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))),
    ),
  )
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  const target = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  target.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: `${url.origin}/api/auth/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString();
  return new Response(null, {
    status: 302,
    headers: {
      Location: target.href,
      "Cache-Control": "no-store",
      "Set-Cookie": setCookie(url, "oauth", `${state}.${verifier}.${Date.now()}`, oauthSeconds),
    },
  });
}

async function googleUser(
  env: Env,
  url: URL,
  code: string,
  verifier: string,
): Promise<User | null> {
  const token = await googleRequest("token", "https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${url.origin}/api/auth/callback`,
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
  });
  if (
    !token ||
    !("access_token" in token) ||
    typeof token.access_token !== "string" ||
    !token.access_token
  )
    return null;
  const info = await googleRequest("userinfo", "https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${token.access_token}` },
  });
  if (!info || !("sub" in info) || typeof info.sub !== "string" || !info.sub) return null;
  return {
    id: info.sub,
    email: "email" in info && typeof info.email === "string" ? info.email : undefined,
    user_metadata: {
      full_name: "name" in info && typeof info.name === "string" ? info.name : "",
      avatar_url: "picture" in info && typeof info.picture === "string" ? info.picture : "",
    },
  };
}

export async function finishLogin(request: Request, env: Env, url: URL) {
  const [state, verifier, issued] = (cookie(request, url, "oauth") ?? "").split(".");
  const age = Date.now() - Number(issued);
  if (
    !state ||
    !verifier ||
    !Number.isFinite(age) ||
    age < 0 ||
    age > oauthSeconds * 1000 ||
    state !== url.searchParams.get("state")
  )
    return authFailure(url, "expired");
  if (url.searchParams.get("error") === "access_denied") return authFailure(url, "cancelled");
  const code = url.searchParams.get("code");
  if (!code) return authFailure(url, "failed");
  const user = await googleUser(env, url, code, verifier);
  if (!user) return authFailure(url, "failed");
  const headers = new Headers({ Location: "/", "Cache-Control": "no-store" });
  headers.append("Set-Cookie", setCookie(url, "oauth", "", 0));
  headers.append("Set-Cookie", await replaceSession(request, env, url, user));
  return new Response(null, { status: 302, headers });
}
