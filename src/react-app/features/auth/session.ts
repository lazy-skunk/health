import { useEffect, useState } from "react";

import type { User } from "../../../shared/auth";
import { api, ApiError, onSessionInvalidated, invalidateSession } from "../../cloudflare";
import { writeLocalValue } from "../../storage";

const authStorageKey = "health-progress-tracker.auth.changed";

type Session = { status: "loading"; user: null } | { status: "ready" | "error"; user: User | null };

function announceAuthChange() {
  writeLocalValue(authStorageKey, crypto.randomUUID?.() ?? String(Date.now()));
}

export async function signOut() {
  await api("logout", { method: "POST" });
  await invalidateSession("expired");
  announceAuthChange();
}

function isUser(value: unknown): value is User {
  return (
    value !== null &&
    typeof value === "object" &&
    "id" in value &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    (!("email" in value) || typeof value.email === "string") &&
    "user_metadata" in value &&
    value.user_metadata !== null &&
    typeof value.user_metadata === "object" &&
    !Array.isArray(value.user_metadata) &&
    Object.values(value.user_metadata).every((item) => typeof item === "string")
  );
}

export function useSession() {
  const [session, setSession] = useState<Session>({ status: "loading", user: null });
  useEffect(() => watchSession(setSession), []);
  return session;
}

export function watchSession(changed: (session: Session) => void) {
  let revision = 0;
  let user: User | null = null;

  async function refresh() {
    const current = ++revision;
    try {
      const { user: next } = await api<{ user: unknown }>("session");
      if (current !== revision) return;
      if (next !== null && !isUser(next)) throw new Error("Invalid session");
      user = next;
      changed({ status: "ready", user });
    } catch (error) {
      if (current !== revision) return;
      const expired = error instanceof ApiError && error.status === 401;
      if (expired) user = null;
      changed({ status: expired ? "ready" : "error", user });
    }
  }

  const unsubscribe = onSessionInvalidated((reason, owner) => {
    if (owner && owner !== user?.id) return;
    revision++;
    user = null;
    changed({ status: "ready", user });
    if (reason === "mismatch") return refresh();
  });
  const onStorage = (event: StorageEvent) => {
    if (event.key === authStorageKey) void refresh();
  };
  window.addEventListener("focus", refresh);
  window.addEventListener("storage", onStorage);
  queueMicrotask(() => {
    if (revision !== 0) return;
    announceAuthChange();
    void refresh();
  });
  return () => {
    revision++;
    unsubscribe();
    window.removeEventListener("focus", refresh);
    window.removeEventListener("storage", onStorage);
  };
}
