import { withRequestTimeout } from "../shared/http";

export class ApiError extends Error {
  status: number;
  constructor(status: number) {
    super(`Request failed: ${status}`);
    this.name = "ApiError";
    this.status = status;
  }
}

type Reason = "expired" | "mismatch";
type Invalidation = (reason: Reason, owner: string | null) => void | Promise<void>;
const listeners = new Set<Invalidation>();

export function onSessionInvalidated(listener: Invalidation) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function invalidateSession(reason: Reason, owner: string | null = null) {
  for (const notify of listeners) await notify(reason, owner);
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  try {
    return await withRequestTimeout(async (signal) => {
      const response = await fetch(`/api/${path}`, {
        ...init,
        credentials: "same-origin",
        headers,
        signal,
      });
      if (!response.ok) throw new ApiError(response.status);
      return response.json() as Promise<T>;
    }, init?.signal);
  } catch (error) {
    if (
      path !== "session" &&
      error instanceof ApiError &&
      (error.status === 401 || error.status === 409)
    ) {
      await invalidateSession(
        error.status === 409 ? "mismatch" : "expired",
        headers.get("X-Expected-User"),
      );
    }
    throw error;
  }
}
