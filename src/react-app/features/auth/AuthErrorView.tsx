import { Link, useSearchParams } from "react-router";

import { t } from "../../translations";
import type { Locale } from "../../translations";

export function AuthErrorView({ locale }: { locale: Locale }) {
  const [params] = useSearchParams();
  const reason = params.get("reason");
  const knownReason = ["cancelled", "expired", "unavailable", "timeout"].includes(reason ?? "")
    ? reason
    : "failed";
  const requestId = params.get("requestId");
  return (
    <div className="grid gap-4">
      <h2 className="font-semibold">{t(locale, "auth.error_title")}</h2>
      <p role="alert" className="text-red-500">
        {t(locale, `auth.error_${knownReason}`)}
      </p>
      <a
        href="/api/auth/google"
        className="bg-foreground/3 disabled:text-foreground/50 cursor-pointer justify-self-start rounded px-4 py-2 disabled:cursor-not-allowed disabled:active:translate-y-0 motion-safe:transition motion-safe:active:translate-y-px"
      >
        {t(locale, "auth.retry")}
      </a>
      <Link to="/body" className="underline">
        {t(locale, "page.home")}
      </Link>
      {requestId && /^[0-9a-f-]{36}$/i.test(requestId) && (
        <p className="text-foreground/50">
          {t(locale, "auth.request_id")}: {requestId}
        </p>
      )}
    </div>
  );
}
