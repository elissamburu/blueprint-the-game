// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// "Generar con IA" (RF-STU-10, RF-STU-11, RF-STU-12, RF-STU-16, RF-STU-17): the use case, the
// level, the areas and optional objectives. The server generates, repairs and saves the draft in
// content/scenarios/<id>/; the dialog shows the result, the errors left, the tokens and the
// estimated cost, opens the draft in the editor and asks for a second opinion. Without a
// configured AI it says why and offers no form.
import { Button } from "@blueprint/ui/components/button";
import { Checkbox } from "@blueprint/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@blueprint/ui/components/dialog";
import { Label } from "@blueprint/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@blueprint/ui/components/select";
import { Textarea } from "@blueprint/ui/components/textarea";
import { LEVELS } from "@blueprint/scenario-schema";
import { SparklesIcon } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import type {
  AiStatus,
  CritiqueResponse,
  GenerateRequest,
  GenerateResponse,
  SharedContent,
} from "../../shared/api";
import { api } from "../api/client";
import type { CreatedState } from "./NewScenarioDialog";

type Level = (typeof LEVELS)[number];
type Area = SharedContent["areas"][number];
type AiCalls = GenerateResponse["ai"];

type Setup =
  | { kind: "loading" }
  | { kind: "failed"; message: string }
  | { kind: "ready"; status: AiStatus; areas: Area[] };

const DEFAULT_LEVEL: Level = 200;
/** The schema of the request: the server checks it again (S10). */
const MIN_USE_CASE = 20;
const MAX_USE_CASE = 2000;

const SEVERITY_ORDER = ["high", "medium", "low"] as const;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

const tokens = new Intl.NumberFormat("es", { useGrouping: "always" });
const usd = new Intl.NumberFormat("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function GenerateDialog() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [setup, setSetup] = useState<Setup>({ kind: "loading" });

  const load = () => {
    setSetup({ kind: "loading" });
    Promise.all([api.aiStatus(), api.getShared()]).then(
      ([status, shared]) => setSetup({ kind: "ready", status, areas: shared.areas }),
      (error: unknown) => setSetup({ kind: "failed", message: messageOf(error) }),
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        setOpen(isOpen);
        if (isOpen) load();
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <SparklesIcon aria-hidden />
          {t("generate.open")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("generate.title")}</DialogTitle>
          <DialogDescription>{t("generate.description")}</DialogDescription>
        </DialogHeader>
        {setup.kind === "loading" && <p role="status">{t("generate.loading")}</p>}
        {setup.kind === "failed" && (
          <p role="alert" className="text-destructive">
            {t("generate.loadFailed", { message: setup.message })}
          </p>
        )}
        {setup.kind === "ready" && !setup.status.available && (
          <div role="alert" className="grid gap-2">
            <p>{t("generate.unavailable", { problem: setup.status.problem ?? "" })}</p>
            <p className="text-sm text-muted-foreground">{t("generate.unavailableHelp")}</p>
          </div>
        )}
        {setup.kind === "ready" && setup.status.available && (
          <GenerateForm status={setup.status} areas={setup.areas} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function GenerateForm({ status, areas }: { status: AiStatus; areas: Area[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const ids = {
    useCase: useId(),
    useCaseHint: useId(),
    useCaseError: useId(),
    level: useId(),
    areas: useId(),
    areasError: useId(),
    objectives: useId(),
    objectivesHint: useId(),
    result: useId(),
  };
  const useCaseInput = useRef<HTMLTextAreaElement>(null);
  const firstArea = useRef<HTMLButtonElement>(null);
  const [useCase, setUseCase] = useState("");
  const [level, setLevel] = useState<Level>(DEFAULT_LEVEL);
  const [chosen, setChosen] = useState<string[]>([]);
  const [objectives, setObjectives] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [result, setResult] = useState<GenerateResponse>();

  const useCaseError =
    !submitted || useCase.trim().length >= MIN_USE_CASE
      ? undefined
      : t("generate.useCase.tooShort", { count: MIN_USE_CASE });
  const areasError = submitted && chosen.length === 0 ? t("generate.areas.required") : undefined;

  const request = (): GenerateRequest => {
    const lines = objectives
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "");
    return {
      useCase: useCase.trim(),
      level,
      areas: chosen,
      ...(lines.length === 0 ? {} : { objectives: lines }),
    };
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (generating) return;
    setSubmitted(true);
    setFailure(undefined);
    if (useCase.trim().length < MIN_USE_CASE) {
      useCaseInput.current?.focus();
      return;
    }
    if (chosen.length === 0) {
      firstArea.current?.focus();
      return;
    }
    setGenerating(true);
    setResult(undefined);
    api.generate(request()).then(
      (response) => {
        setGenerating(false);
        setResult(response);
      },
      (error: unknown) => {
        setGenerating(false);
        setFailure(messageOf(error));
      },
    );
  };

  const toggle = (id: string, on: boolean) =>
    setChosen((current) =>
      on
        ? areas.map((area) => area.id).filter((area) => area === id || current.includes(area))
        : current.filter((area) => area !== id),
    );

  return (
    <div className="grid gap-5">
      <p className="text-sm text-muted-foreground">
        {t("generate.using", {
          provider: t(`generate.providers.${status.provider ?? "fake"}`),
          model: status.model ?? "",
        })}
      </p>
      <form noValidate onSubmit={submit} className="grid gap-5">
        <div className="grid gap-2">
          <Label htmlFor={ids.useCase}>{t("generate.useCase.label")}</Label>
          <Textarea
            ref={useCaseInput}
            id={ids.useCase}
            value={useCase}
            rows={4}
            maxLength={MAX_USE_CASE}
            aria-required
            aria-invalid={useCaseError === undefined ? undefined : true}
            aria-describedby={[ids.useCaseHint, useCaseError === undefined ? "" : ids.useCaseError]
              .join(" ")
              .trim()}
            disabled={generating}
            onChange={(event) => setUseCase(event.target.value)}
          />
          <p id={ids.useCaseHint} className="text-sm text-muted-foreground">
            {t("generate.useCase.hint")}
          </p>
          {useCaseError !== undefined && (
            <p id={ids.useCaseError} className="text-sm text-destructive">
              {useCaseError}
            </p>
          )}
        </div>

        <div className="grid gap-2">
          <Label htmlFor={ids.level}>{t("generate.level")}</Label>
          <Select
            value={String(level)}
            onValueChange={(value) => setLevel(Number(value) as Level)}
            disabled={generating}
          >
            <SelectTrigger id={ids.level} className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LEVELS.map((value) => (
                <SelectItem key={value} value={String(value)}>
                  {t("generate.levelValue", { level: value })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <fieldset
          className="grid gap-2"
          aria-describedby={areasError === undefined ? undefined : ids.areasError}
        >
          <legend id={ids.areas} className="mb-2 text-sm font-medium">
            {t("generate.areas.label")}
          </legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {areas.map((area, index) => {
              const id = `${ids.areas}-${area.id}`;
              return (
                <div key={area.id} className="flex items-center gap-2">
                  <Checkbox
                    ref={index === 0 ? firstArea : undefined}
                    id={id}
                    checked={chosen.includes(area.id)}
                    disabled={generating}
                    aria-invalid={areasError === undefined ? undefined : true}
                    onCheckedChange={(checked) => toggle(area.id, checked === true)}
                  />
                  <Label htmlFor={id} className="font-normal">
                    {area.name}
                  </Label>
                </div>
              );
            })}
          </div>
          {areasError !== undefined && (
            <p id={ids.areasError} className="text-sm text-destructive">
              {areasError}
            </p>
          )}
        </fieldset>

        <div className="grid gap-2">
          <Label htmlFor={ids.objectives}>{t("generate.objectives.label")}</Label>
          <Textarea
            id={ids.objectives}
            value={objectives}
            rows={3}
            aria-describedby={ids.objectivesHint}
            disabled={generating}
            onChange={(event) => setObjectives(event.target.value)}
          />
          <p id={ids.objectivesHint} className="text-sm text-muted-foreground">
            {t("generate.objectives.hint")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={generating}>
            <SparklesIcon aria-hidden />
            {t("generate.submit")}
          </Button>
          {generating && (
            <p role="status" className="text-sm text-muted-foreground">
              {t("generate.generating")}
            </p>
          )}
        </div>
        {failure !== undefined && (
          <p role="alert" className="text-destructive">
            {t("generate.failed", { message: failure })}
          </p>
        )}
      </form>

      {result !== undefined && (
        <section aria-labelledby={ids.result} className="grid gap-3 rounded-md border p-4">
          <h3 id={ids.result} className="font-medium">
            {t("generate.result.title")}
          </h3>
          <GenerateResult
            result={result}
            onOpen={(created) => {
              const state: CreatedState = { created };
              void navigate(`/escenarios/${created.id}`, { state });
            }}
          />
        </section>
      )}
    </div>
  );
}

function GenerateResult({
  result,
  onOpen,
}: {
  result: GenerateResponse;
  onOpen: (created: NonNullable<GenerateResponse["created"]>) => void;
}) {
  const { t } = useTranslation();
  const errors = result.issues.filter((issue) => issue.severity === "error");
  const { created } = result;

  if (created === null) {
    return (
      <>
        <p role="alert" className="text-destructive">
          {t("generate.result.nothingSaved", {
            reason: t(`generate.reasons.${result.failure?.reason ?? "no_output"}`),
          })}
        </p>
        <CallsLine ai={result.ai} />
      </>
    );
  }

  return (
    <>
      <p>{t("generate.result.saved", { id: created.id })}</p>
      {result.status === "invalid" && (
        <>
          <p className="text-destructive">
            {t("generate.result.withErrors", {
              errors: t("generate.result.errors", { count: errors.length }),
              repairs: t("generate.result.repairs", { count: result.repairs }),
            })}
          </p>
          <ul className="list-disc pl-5 text-sm">
            {errors.map((issue, index) => (
              <li key={index}>
                {`${issue.code} · ${issue.path === "" ? t("generate.result.root") : issue.path}: ${issue.message}`}
              </li>
            ))}
          </ul>
        </>
      )}
      <CallsLine ai={result.ai} />
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => onOpen(created)}>{t("generate.result.open")}</Button>
      </div>
      {result.status === "valid" && <SecondOpinion id={created.id} />}
    </>
  );
}

function SecondOpinion({ id }: { id: string }) {
  const { t } = useTranslation();
  const listId = useId();
  const [state, setState] = useState<
    | { kind: "idle" }
    | { kind: "asking" }
    | { kind: "failed"; message: string }
    | { kind: "done"; critique: CritiqueResponse }
  >({ kind: "idle" });

  const ask = () => {
    setState({ kind: "asking" });
    api.critique(id).then(
      (critique) => setState({ kind: "done", critique }),
      (error: unknown) => setState({ kind: "failed", message: messageOf(error) }),
    );
  };

  if (state.kind === "done") {
    const { critique } = state;
    const observations = [...critique.observations].sort(
      (a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity),
    );
    return (
      <div className="grid gap-2">
        <h4 id={listId} className="font-medium">
          {t("generate.critique.title")}
        </h4>
        {critique.failure !== null && (
          <p role="alert" className="text-destructive">
            {t("generate.critique.failed", {
              reason: t(`generate.reasons.${critique.failure.reason}`),
            })}
          </p>
        )}
        {critique.failure === null && observations.length === 0 && (
          <p>{t("generate.critique.none")}</p>
        )}
        {observations.length > 0 && (
          <ul aria-labelledby={listId} className="grid list-disc gap-1 pl-5 text-sm">
            {observations.map((observation, index) => (
              <li key={index}>
                {`${t(`generate.critique.severity.${observation.severity}`)} · ${t(`generate.critique.kind.${observation.kind}`)} · ${observation.target}: ${observation.text}`}
              </li>
            ))}
          </ul>
        )}
        <CallsLine ai={critique.ai} />
      </div>
    );
  }
  return (
    <div className="grid gap-2">
      <div>
        <Button variant="outline" onClick={ask} disabled={state.kind === "asking"}>
          {t("generate.critique.ask")}
        </Button>
      </div>
      {state.kind === "asking" && <p role="status">{t("generate.critique.asking")}</p>}
      {state.kind === "failed" && (
        <p role="alert" className="text-destructive">
          {t("generate.failed", { message: state.message })}
        </p>
      )}
      <p className="text-sm text-muted-foreground">{t("generate.critique.hint")}</p>
    </div>
  );
}

/** RF-STU-17: the calls, the tokens and the estimated cost. */
function CallsLine({ ai }: { ai: AiCalls }) {
  const { t } = useTranslation();
  const cost = ai.cost.known
    ? t("generate.cost.known", { usd: usd.format(ai.cost.usd), date: ai.cost.priceDate })
    : t("generate.cost.unknown");
  return (
    <p className="text-sm text-muted-foreground">
      {`${t("generate.calls", {
        count: ai.calls,
        input: tokens.format(ai.usage.inputTokens),
        output: tokens.format(ai.usage.outputTokens),
      })} · ${cost}`}
    </p>
  );
}
