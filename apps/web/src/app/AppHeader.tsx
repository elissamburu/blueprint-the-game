// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Top bar (docs/design/pantallas/02): brand, navigation and the player's rank. There is no
// "Nv. N" nor streak: the player has a rank (RF-GAM-01) and "level" is a scenario difficulty. The
// account (sign in, or the menu of a signed-in player) goes next to the rank (ADR-0029). Below lg
// the four sections do not fit next to the sign-in buttons, so the navigation is a bar fixed at the
// bottom; on a phone the brand keeps only its icon. Between lg and 1400 px the sections have no icon. The
// header blurs what scrolls under it only from lg: a backdrop-filter makes it the containing block of its fixed
// children, which would pin that bottom bar to the header instead of the screen.
import { rankForXp } from "@blueprint/game-engine";
import { cn } from "@blueprint/ui/lib/utils";
import {
  BoxIcon,
  CloudIcon,
  MedalIcon,
  RouteIcon,
  SparklesIcon,
  UserIcon,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, NavLink } from "react-router";
import { AccountArea } from "../auth/AccountArea";
import { useContentStore } from "../content/content-store";
import { useProgressStore } from "../progress/progress-store";

export function AppHeader() {
  const { t } = useTranslation();
  // Without editions there is no section to open (RF-NAV-09); until the content loads, neither.
  const hasEditions = useContentStore((s) => (s.bundle?.index.editions.length ?? 0) > 0);
  return (
    <header className="sticky top-0 z-30 grid h-[68px] grid-cols-[1fr_auto] items-center border-b bg-card px-4 md:px-[4vw] lg:grid-cols-[auto_1fr_auto] lg:gap-3 lg:bg-card/95 lg:backdrop-blur-md">
      <Link
        to="/"
        aria-label={t("app.home")}
        className="inline-flex items-center gap-[0.65rem] justify-self-start rounded-md text-[1.05rem] font-extrabold focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <span className="inline-grid size-[34px] place-items-center rounded-lg bg-primary text-primary-foreground shadow-[0_5px_16px_color-mix(in_oklab,var(--primary)_24%,transparent)]">
          <BoxIcon aria-hidden className="size-[18px]" />
        </span>
        <span className="hidden sm:inline">{t("app.name")}</span>
      </Link>
      <nav
        aria-label={t("nav.label")}
        className="fixed inset-x-0 bottom-0 z-40 flex justify-center gap-[0.35rem] border-t bg-card p-[0.45rem] lg:static lg:border-0 lg:bg-transparent lg:p-0"
      >
        <NavItem to="/escenarios" icon={CloudIcon} label={t("nav.scenarios")} />
        <NavItem to="/rutas" icon={RouteIcon} label={t("nav.routes")} />
        {hasEditions && <NavItem to="/ediciones" icon={SparklesIcon} label={t("nav.editions")} />}
        <NavItem to="/perfil" icon={UserIcon} label={t("nav.profile")} />
      </nav>
      <div className="flex min-w-0 items-center gap-2 justify-self-end sm:gap-3">
        <RankPill />
        <AccountArea />
      </div>
    </header>
  );
}

function NavItem({ to, icon: Icon, label }: { to: string; icon: LucideIcon; label: string }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          "inline-flex h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-md border px-1 text-xs font-medium sm:h-10 sm:flex-none sm:flex-row sm:gap-2 sm:px-4 sm:text-sm lg:px-2 min-[1400px]:px-4 transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
          isActive
            ? "border-primary bg-secondary text-foreground"
            : "border-transparent text-foreground hover:bg-muted",
        )
      }
    >
      <Icon aria-hidden className="size-4 lg:hidden min-[1400px]:block" />
      {label}
    </NavLink>
  );
}

/**
 * Rank from game-rules.yaml and the XP of the stored progress. Without progress (before the
 * onboarding, or while it is incompatible) there is no rank to show.
 */
function RankPill() {
  const { t } = useTranslation();
  const rules = useContentStore((s) => s.bundle?.rules ?? null);
  const xp = useProgressStore((s) => s.progress?.xp ?? null);
  if (rules === null || xp === null) return <span aria-hidden className="hidden lg:block" />;
  const rank = rankForXp(xp, rules);
  return (
    <p className="flex items-center gap-[0.45rem] text-sm font-bold">
      <MedalIcon aria-hidden className="size-[17px] text-warning" />
      <span className="sr-only">{t("nav.rank")}:</span>
      <span className="rounded-md bg-secondary px-[0.6rem] py-[0.35rem] text-primary">
        {rank.name}
      </span>
    </p>
  );
}
