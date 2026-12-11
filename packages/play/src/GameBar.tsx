// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// The single bar of the game screen (layout v2; it replaces the global header): back, level and
// title, progress, score, "Ver caso", "Reproducir flujo" (RF-PLAY-03, RF-PLAY-15), "Modo foco",
// "Finalizar" and the "⋯" menu with "Ver solución de este casillero", "Ver solución completa"
// (RF-PLAY-14), "Empezar de nuevo" (RF-PLAY-18), "Versión imprimible" (RF-PLAY-16) and "Reportar un
// problema" (RF-PLAY-13). In focus mode, a minimal
// floating bar: progress, "Ver caso", "Finalizar" and "Salir del foco". On narrow screens (or a
// large browser zoom) the bar wraps, the progress bar goes first and then "Ver caso" and "Modo
// foco" keep only their icon, with the same accessible name; "Reproducir flujo" always keeps its
// text (CA RF-PLAY-15). Every action stays visible. "Modo texto" (RF-PLAY-19, ADR-0022) is a toggle
// button with a fixed name and aria-pressed; in text mode the bar does not offer "Reproducir
// flujo" nor "Modo foco": the list of steps is the flow, and there is no board to make room for.
// Lovable: .game-topbar, .scenario-title, .game-progress, .score-box, .focus-bar (src/styles.css),
// capturas 13 y 15.
import type { Scenario } from "@blueprint/scenario-schema";
import { Button } from "@blueprint/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@blueprint/ui/components/dropdown-menu";
import { LevelBadge } from "@blueprint/ui/components/level-badge";
import { Progress } from "@blueprint/ui/components/progress";
import { formatNumber } from "@blueprint/ui/lib/format";
import {
  EllipsisIcon,
  ExternalLinkIcon,
  EyeIcon,
  EyeOffIcon,
  FileTextIcon,
  FlagIcon,
  FocusIcon,
  Minimize2Icon,
  PlayIcon,
  PrinterIcon,
  RotateCcwIcon,
  StarIcon,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@blueprint/ui/components/tooltip";
import { useId, useState, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ExitButton } from "./ExitButton";
import type { GameHost } from "./host";

export interface GameProgress {
  resolved: number;
  total: number;
  score: number;
  completed: boolean;
}

interface Actions {
  caseOpen: boolean;
  onViewCase: () => void;
  finishing: boolean;
  onFinish: () => void;
}

/** "Ver solución" entries of the "⋯" menu (RF-PLAY-14); availability comes from game-engine. */
export interface SolutionActions {
  /** A selected (or just evaluated) slot is unresolved: revealSolution(slot) would be accepted. */
  slotAvailable: boolean;
  /** Some slot is unresolved: revealSolution(null) would be accepted. */
  allAvailable: boolean;
  onSlot: () => void;
  onAll: () => void;
}

/** "Empezar de nuevo" of the "⋯" menu (RF-PLAY-18). */
export interface RestartAction {
  /** Some command was played: there is a game to discard. */
  available: boolean;
  onRestart: () => void;
}

export interface GameBarProps extends Actions {
  scenario: Scenario;
  progress: GameProgress;
  onFocusMode: () => void;
  onPlayFlow: () => void;
  /** The text mode is showing instead of the board (RF-PLAY-19). */
  textMode: boolean;
  onTextModeChange: (textMode: boolean) => void;
  solution: SolutionActions;
  restart: RestartAction;
  exit: GameHost["exit"];
  /** Route of the printable version; without it the menu does not offer it. */
  printHref?: string | undefined;
  /** Without it the menu does not offer "Reportar un problema". */
  reportUrl?: string | undefined;
  focusModeRef?: Ref<HTMLButtonElement>;
  moreRef?: Ref<HTMLButtonElement>;
  finishRef?: Ref<HTMLButtonElement>;
  /** Element the "⋯" menu is portaled into: inside `main`, so its items are in a landmark. */
  menuContainer?: HTMLElement | null;
}

const percent = ({ resolved, total }: GameProgress) =>
  total === 0 ? 100 : (resolved / total) * 100;

export function GameBar({
  scenario,
  progress,
  caseOpen,
  onViewCase,
  onFocusMode,
  finishing,
  onFinish,
  onPlayFlow,
  textMode,
  onTextModeChange,
  solution,
  restart,
  exit,
  printHref,
  reportUrl,
  focusModeRef,
  moreRef,
  finishRef,
  menuContainer,
}: GameBarProps) {
  const { t } = useTranslation("play");
  return (
    <header className="relative z-20 flex min-h-16 flex-none flex-wrap items-center gap-x-3 gap-y-2 border-b bg-card px-3 py-2">
      <ExitButton exit={exit} />
      <div className="flex min-w-[min(16rem,100%)] flex-1 items-center gap-3">
        <LevelBadge level={scenario.level} variant="solid" className="shrink-0 text-sm" />
        <h1 className="text-base leading-snug font-bold">{scenario.title}</h1>
      </div>
      <SlotsProgress progress={progress} barClassName="hidden w-[8.25rem] xl:block" />
      <p className="flex items-center gap-2">
        <StarIcon aria-hidden className="size-5 text-warning" />
        <span className="flex flex-col leading-tight">
          <span className="text-sm text-muted-foreground">{t("top.score")}</span>
          <strong className="text-lg text-warning tabular-nums">
            {formatNumber(progress.score)}
          </strong>
        </span>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <ViewCaseButton open={caseOpen} onClick={onViewCase} />
        <Button
          variant={textMode ? "default" : "outline"}
          className="text-sm"
          aria-pressed={textMode}
          data-text-mode-toggle=""
          onClick={() => onTextModeChange(!textMode)}
        >
          <FileTextIcon aria-hidden />
          <span className="sr-only sm:not-sr-only">{t("top.textMode")}</span>
        </Button>
        {!textMode && (
          <>
            <Button
              variant="outline"
              className="text-sm"
              aria-label={t("top.playFlow")}
              onClick={onPlayFlow}
            >
              <PlayIcon aria-hidden />
              {/* A phone keeps a short visible text, the start of the name (WCAG 2.5.3, CA RF-PLAY-15). */}
              <span className="sm:hidden">{t("top.playFlowShort")}</span>
              <span className="hidden sm:inline">{t("top.playFlow")}</span>
            </Button>
            <Button
              ref={focusModeRef}
              variant="outline"
              // Not on a phone: the bar has no room and the board already takes the whole screen.
              className="hidden sm:inline-flex"
              onClick={onFocusMode}
              title={t("top.focusMode")}
            >
              <FocusIcon aria-hidden />
              <span className="sr-only lg:not-sr-only">{t("top.focusMode")}</span>
            </Button>
          </>
        )}
        <FinishButton
          ref={finishRef}
          progress={progress}
          finishing={finishing}
          onFinish={onFinish}
        />
        {/* Not modal: a modal menu hides the rest of the screen with aria-hidden, the bar with it,
            while it lives inside main (so its items are in a landmark). Esc and a click outside
            still close it, and the focus still moves into it and back to "⋯". */}
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button ref={moreRef} variant="ghost" size="icon" aria-label={t("top.more")}>
              <EllipsisIcon aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" container={menuContainer}>
            {/* Disabled items stay in the menu and say why, so the option is not a mystery. */}
            <DropdownMenuItem
              disabled={!solution.slotAvailable}
              onSelect={solution.onSlot}
              className="items-start"
            >
              <EyeIcon aria-hidden className="mt-[0.2rem]" />
              <span className="flex flex-col">
                {t("top.solutionSlot")}
                {!solution.slotAvailable && (
                  <span className="text-sm text-muted-foreground">
                    {t("top.solutionSlotUnavailable")}
                  </span>
                )}
              </span>
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!solution.allAvailable} onSelect={solution.onAll}>
              <EyeOffIcon aria-hidden />
              {t("top.solutionAll")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={!restart.available}
              onSelect={restart.onRestart}
              className="items-start"
            >
              <RotateCcwIcon aria-hidden className="mt-[0.2rem]" />
              <span className="flex flex-col">
                {t("top.restart")}
                {!restart.available && (
                  <span className="text-sm text-muted-foreground">
                    {t("top.restartUnavailable")}
                  </span>
                )}
              </span>
            </DropdownMenuItem>
            {(printHref !== undefined || reportUrl !== undefined) && <DropdownMenuSeparator />}
            {printHref !== undefined && (
              <DropdownMenuItem asChild>
                {/* In another tab, so the game stays open next to it. */}
                <Link to={printHref} target="_blank" rel="noreferrer">
                  <PrinterIcon aria-hidden />
                  {t("top.print")}
                  <ExternalLinkIcon aria-hidden className="ml-auto" />{" "}
                  <span className="sr-only">{t("external")}</span>
                </Link>
              </DropdownMenuItem>
            )}
            {reportUrl !== undefined && (
              <DropdownMenuItem asChild>
                <a href={reportUrl} target="_blank" rel="noreferrer">
                  <FlagIcon aria-hidden />
                  {t("top.report")}
                  <span className="sr-only">{t("external")}</span>
                </a>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

export interface FocusBarProps extends Actions {
  title: string;
  progress: GameProgress;
  onExit: () => void;
  exitRef?: Ref<HTMLButtonElement>;
}

/** Minimal bar of focus mode, floating over the top of the board (captura 15, without the X). */
export function FocusBar({
  title,
  progress,
  caseOpen,
  onViewCase,
  finishing,
  onFinish,
  onExit,
  exitRef,
}: FocusBarProps) {
  const { t } = useTranslation("play");
  return (
    <div
      data-slot="focus-bar"
      className="absolute top-3 left-1/2 z-30 flex w-max max-w-[calc(100%-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-lg border bg-card py-[0.45rem] pr-[0.55rem] pl-[0.9rem] shadow-[0_10px_32px_color-mix(in_oklab,var(--foreground)_16%,transparent)]"
    >
      {/* The bar with the title is gone: the page keeps its heading for screen readers. */}
      <h1 className="sr-only">{title}</h1>
      <SlotsProgress progress={progress} strong barClassName="hidden w-[6.25rem] md:block" />
      <ViewCaseButton open={caseOpen} onClick={onViewCase} size="sm" />
      <FinishButton progress={progress} finishing={finishing} onFinish={onFinish} size="sm" />
      <Button ref={exitRef} variant="outline" size="sm" className="text-sm" onClick={onExit}>
        <Minimize2Icon aria-hidden />
        {t("top.exitFocus")}
      </Button>
    </div>
  );
}

function SlotsProgress({
  progress,
  strong = false,
  barClassName,
}: {
  progress: GameProgress;
  strong?: boolean;
  barClassName: string;
}) {
  const { t } = useTranslation("play");
  const text = t("top.slots", { resolved: progress.resolved, total: progress.total });
  return (
    <div className="flex items-center gap-3 text-sm">
      {strong ? (
        <strong className="whitespace-nowrap">{text}</strong>
      ) : (
        <span className="whitespace-nowrap text-muted-foreground">{text}</span>
      )}
      <Progress value={percent(progress)} aria-label={t("top.progress")} className={barClassName} />
    </div>
  );
}

function ViewCaseButton({
  open,
  onClick,
  size,
}: {
  open: boolean;
  onClick: () => void;
  size?: "sm";
}) {
  const { t } = useTranslation("play");
  return (
    <Button
      variant="outline"
      size={size}
      aria-haspopup="dialog"
      aria-expanded={open}
      title={t("top.viewCase")}
      onClick={onClick}
      className="text-sm"
    >
      <EyeIcon aria-hidden />
      <span className={size === "sm" ? undefined : "sr-only lg:not-sr-only"}>
        {t("top.viewCase")}
      </span>
    </Button>
  );
}

/**
 * "Finalizar". While slots are missing it is aria-disabled instead of disabled: it stays in the
 * tab order and its description says how many are left, for keyboard and screen reader users
 * too; the tooltip shows the same text on hover and focus.
 */
function FinishButton({
  progress,
  finishing,
  onFinish,
  size,
  ref,
}: {
  progress: GameProgress;
  finishing: boolean;
  onFinish: () => void;
  size?: "sm";
  ref?: Ref<HTMLButtonElement> | undefined;
}) {
  const { t } = useTranslation("play");
  const id = useId();
  const missing = progress.total - progress.resolved;
  const blocked = !progress.completed || finishing;
  const reason = progress.completed ? null : t("top.finishMissing", { count: missing });
  const [tooltipOpen, setTooltipOpen] = useState(false);
  // The tooltip stays mounted so the button keeps its element (and the focus) when it enables.
  return (
    <>
      <TooltipProvider>
        <Tooltip open={reason !== null && tooltipOpen} onOpenChange={setTooltipOpen}>
          <TooltipTrigger asChild>
            <Button
              ref={ref}
              size={size}
              className="text-sm aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
              aria-disabled={blocked}
              aria-describedby={reason === null ? undefined : `${id}-reason`}
              onClick={() => {
                if (!blocked) onFinish();
              }}
            >
              {t("top.finish")}
            </Button>
          </TooltipTrigger>
          <TooltipContent aria-hidden="true" className="text-sm">
            {reason}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      {reason !== null && (
        <span id={`${id}-reason`} className="sr-only">
          {reason}
        </span>
      )}
    </>
  );
}
