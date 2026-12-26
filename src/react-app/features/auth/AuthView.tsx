import { useEffect, useId, useRef, useState } from "react";

import type { User } from "../../../shared/auth";
import { t } from "../../translations";
import type { Locale } from "../../translations";
import { signOut } from "./session";

export function AuthView({ user, locale }: { user: User | null; locale: Locale }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const name =
    user?.user_metadata.full_name ||
    user?.user_metadata.name ||
    user?.email ||
    t(locale, "auth.account");
  const avatar = user?.user_metadata.avatar_url || user?.user_metadata.picture;

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target))
        setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  async function authenticate() {
    setBusy(true);
    setError(false);
    try {
      if (user) await signOut();
      else window.location.assign("/api/auth/google");
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const action = (
    <button
      className={
        user
          ? "disabled:bg-foreground/3 disabled:text-foreground/50 dark:disabled:bg-foreground/3 dark:disabled:text-foreground/50 cursor-pointer rounded bg-green-100 px-4 py-2 text-green-900 disabled:cursor-not-allowed disabled:active:translate-y-0 motion-safe:transition motion-safe:active:translate-y-px dark:bg-green-900 dark:text-green-100"
          : "inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2.5 rounded border border-[#747775] bg-white px-4 font-[Arial,sans-serif] text-sm font-medium whitespace-nowrap text-[#1f1f1f] hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:translate-y-0 motion-safe:transition motion-safe:active:translate-y-px"
      }
      disabled={busy}
      aria-busy={busy}
      onClick={() => void authenticate()}
      type="button"
    >
      {!user && (
        <img
          src={`${import.meta.env.BASE_URL}branding/google-g.svg`}
          alt=""
          width={20}
          height={20}
          className="shrink-0"
        />
      )}
      {busy ? t(locale, "status.loading") : t(locale, user ? "form.sign_out" : "auth.google")}
    </button>
  );
  const failure = (
    <div role="alert" className="empty:absolute">
      {error && (
        <p className="text-red-500 motion-safe:transition-opacity motion-safe:starting:opacity-0">
          {t(locale, "auth.failed")}
        </p>
      )}
    </div>
  );
  return (
    <div
      ref={container}
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      {user ? (
        <>
          <button
            ref={trigger}
            type="button"
            aria-label={t(locale, "auth.account")}
            aria-expanded={open}
            aria-controls={panelId}
            className="bg-foreground/3 ring-foreground flex size-10 cursor-pointer items-center justify-center overflow-hidden rounded-full focus-visible:ring-2 focus-visible:ring-offset-2 motion-safe:transition motion-safe:active:translate-y-px"
            onClick={() => setOpen(!open)}
          >
            {typeof avatar === "string" && avatar && !imageFailed ? (
              <img
                src={avatar}
                alt=""
                referrerPolicy="no-referrer"
                className="size-full object-cover"
                onError={() => setImageFailed(true)}
              />
            ) : (
              String(name).slice(0, 1).toUpperCase()
            )}
          </button>
          {open && (
            <div
              id={panelId}
              className="bg-background border-foreground/10 absolute top-full right-0 z-20 mt-2 grid w-64 max-w-[calc(100vw-2rem)] gap-4 rounded border p-4 shadow-lg motion-safe:transition-opacity motion-safe:starting:opacity-0"
            >
              <div className="min-w-0">
                <p className="break-words">{name}</p>
                <p className="text-foreground/50 break-words">{user.email}</p>
              </div>
              {action}
              {failure}
            </div>
          )}
        </>
      ) : (
        <>
          {action}
          {failure}
        </>
      )}
    </div>
  );
}
