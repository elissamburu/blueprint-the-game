// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// The account in the top bar (ADR-0029): nothing without a login configured, "Ingresar o crear
// cuenta" (and "Continuar con Google" when the user pool has it) for a guest, and the account menu
// once signed in. The menu (dropdown and dialogs) is a
// chunk of its own: guests never load it.
import { Button } from "@blueprint/ui/components/button";
import { LogInIcon } from "lucide-react";
import { lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";
import { useAuthStore } from "./auth-store";
import { GOOGLE_SIGN_IN } from "./config";

const AccountMenu = lazy(() => import("./AccountMenu"));

export function AccountArea() {
  const { t } = useTranslation();
  const status = useAuthStore((s) => s.status);
  const signIn = useAuthStore((s) => s.signIn);
  const location = useLocation();
  if (status === "disabled") return null;
  if (status === "signed-in") {
    return (
      <Suspense fallback={<WorkingButton label={t("auth.working")} />}>
        <AccountMenu />
      </Suspense>
    );
  }
  if (status === "working") return <WorkingButton label={t("auth.working")} />;
  const returnTo = `${location.pathname}${location.search}`;
  return (
    <div className="flex items-center gap-2">
      {/* Below 1400 px the visible text is shorter, to leave room for the sections, and the name starts with it (WCAG 2.5.3). */}
      <Button
        size="sm"
        variant="outline"
        aria-label={t("auth.signIn")}
        onClick={() => void signIn(returnTo)}
      >
        <LogInIcon aria-hidden />
        <span className="min-[1400px]:hidden">{t("auth.signInShort")}</span>
        <span className="hidden min-[1400px]:inline">{t("auth.signIn")}</span>
      </Button>
      {/* Straight to Google (identity_provider=Google), only when the user pool has it. */}
      {GOOGLE_SIGN_IN && (
        // The whole text also on a phone: a shorter one ("Google") would not be the start of the
        // name, and a voice-control user says what they see (WCAG 2.5.3).
        <Button size="sm" variant="outline" onClick={() => void signIn(returnTo, "Google")}>
          {t("auth.google")}
        </Button>
      )}
    </div>
  );
}

function WorkingButton({ label }: { label: string }) {
  return (
    <Button
      size="sm"
      variant="outline"
      aria-disabled
      aria-busy
      className="aria-disabled:opacity-70"
    >
      {label}
    </Button>
  );
}
