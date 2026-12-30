# Ediciones especiales Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A "Ediciones especiales" section with two editions, ARTEX (4 scenarios) and Novedades re:Invent 2026 (3 scenarios).

**Architecture:** A new shared content file `content/editions.yaml` holds each edition's copy, sources and ordered route. Schema in `scenario-schema`, integrity rules in `content-lint`, IO in `tools/content`, pages in `apps/web` reusing `routeProgress` and `ScenarioCard`. Scenarios carry no edition tag.

**Tech Stack:** TypeScript strict, Zod 4, Vitest, React + React Router + react-i18next, Playwright.

**Spec:** [2026-12-29-ediciones-especiales-design.md](../specs/2026-12-29-ediciones-especiales-design.md)

## Global Constraints
- Four PRs, one branch each from updated `main`; the maintainer merges. PR 2 needs PR 1 merged; PRs 3 and 4 need PR 2.
- Pure packages without `fs`/`fetch`; Zod at boundaries; no `any`; no new dependencies.
- Code and commits in English; docs, UI and content in Spanish. `git commit -s`. Never edit generated files. Prettier only from the repo root.
- Coverage ≥ 90 % in `game-engine` and `content-lint`.
- No preview service in `optimal` or `acceptable`. Every `optimal` has a reference on `docs.aws.amazon.com` or `aws.amazon.com` that was opened and supports the rationale; otherwise `TODO(verificar)` and tell the maintainer.
- Defensive content only: no attack steps, commands, real victims, credentials, account ids or ARNs.
- New scenarios: `status: beta`, `version: 1`.

## Review Focus
1. An edition whose scenarios are all unlisted: hidden from the menu and the list, its URL is Not found (Task 3).
2. Edition copy that names a hidden service: validation error (Task 2).
3. Unknown id in `/ediciones/xyz`: Not found, no crash (Task 3).
4. Newcomer with everything locked: cards show the lock reason, the page still renders (Task 3).
5. Header at 320 px with a fourth item: no horizontal scroll, every item reachable (Task 3).

---

## PR 1 · `docs/ediciones-especiales`

### Task 1: Decision and requirements

**Files:**
- Create: `docs/adr/0032-ediciones-especiales.md`
- Modify: `docs/adr/README.md`, `docs/01-requerimientos-funcionales.md`, `docs/03-modelo-de-escenarios.md`, `docs/05-roadmap.md`

- [ ] **Step 1:** ADR-0032 from the README template, `Estado: Propuesto`; accepted when the maintainer merges. Decision: the chosen approach, the preview rule, no scenario tag. Alternatives: the other two in the spec. Consequence: `index.json` moves to `schemaVersion: 3`.
- [ ] **Step 2:** RF-NAV-09, priority C, phase F5.1, with acceptance criteria: order and progress shown; locks follow RF-NAV-03; preview items only under «Para seguir de cerca»; edition copy leaks no answer; editions without listed scenarios are not shown.
- [ ] **Step 3:** docs/03: `editions.yaml` in the tree and in §6, rules C016 and C017 (Task 2).
- [ ] **Step 4:** Roadmap: section `F5.1 · Ediciones especiales` with the four PRs. DoD: a guest opens each edition and sees its route in order (e2e); axe without `critical` or `serious`; `content:validate` passes; initial JS stays < 250 KB gzip.
- [ ] **Step 5:** Check relative links resolve; commit `docs: add special editions (RF-NAV-09, ADR-0032)`.

---

## PR 2 · `feat/ediciones-especiales`

### Task 2: Schema, integrity rules and bundle

**Files:**
- Create: `packages/scenario-schema/src/editions.ts`, `packages/content-lint/src/editions.ts`, a `.test.ts` beside each, `content/editions.yaml` (`[]` plus a header comment), `apps/web/e2e/fixtures/content/editions.yaml`
- Modify: `packages/scenario-schema/src/{parse,bundle,index}.ts`, `packages/content-lint/src/{index.ts,rules/l005-leaks.ts}`, `tools/content/src/{content,validate,build}.ts` and their tests, `apps/web/src/content/testing/bundle-fixture.ts`

**Interfaces:**
- Produces:
  - `EditionSchema = z.strictObject({ id: kebabId(), title: text(≤80), summary: text(≤200), intro: text(≤1200), updatedAt: z.iso.date(), sources: {title, url: httpsUrl()}[] min 1, watch: {title, note, url: httpsUrl()}[] optional, route: kebabId()[] min 1 })`; `EditionsFileSchema` array; types `Edition`; `parseEditions(input: unknown): ParseResult<Edition[]>`. Repeated edition id or route id is an issue on the repeated element.
  - `BundleIndexSchema.editions: EditionsFileSchema`; `BUNDLE_SCHEMA_VERSION = 3`.
  - `lintEditions(editions: readonly Edition[], scenarios: readonly Scenario[], servicesById: ReadonlyMap<string, Service>): Issue[]`.
  - From l005: `answerLeaks(scenario, servicesById, text): string[]`, the matched text of any answer not shown as a fixed node; `l005` keeps its behavior.
- C016 (error): a route id does not exist. Path `["editions", i, "route", k]`.
- C017 (error): `title`, `summary`, `intro`, a source title or a watch title/note names an answer of a scenario in that route. Path of the field.

- [ ] **Step 1:** Failing tests: `parses an edition`; `rejects a repeated scenario in a route` (path `[0, "route", 1]`); `rejects an http source`; `C016 flags a missing scenario`; `C017 flags an intro naming an optimal service`; `C017 ignores a service shown as a fixed node`; `C017 flags a watch note`.
- [ ] **Step 2:** Failing tool tests: `validate reports C016 on editions.yaml`; `build drops unlisted scenarios from an edition`; `build drops an edition left without scenarios`; `build accepts an empty editions file`.
- [ ] **Step 3:** Run `pnpm --filter @blueprint/scenario-schema --filter @blueprint/content-lint test` and the `tools/content` tests: they fail for the missing exports.
- [ ] **Step 4:** Implement. `editions.yaml` is required, like `certifications.yaml`.
- [ ] **Step 5:** `pnpm test && pnpm typecheck && pnpm lint && pnpm content:validate`: all pass. Commit `feat(content): add special editions to the content model (RF-NAV-09)`.

### Task 3: Pages and menu

**Files:**
- Create: `apps/web/src/features/editions/{EditionsPage,EditionPage}.tsx` and `.test.tsx`, `apps/web/e2e/mvp/editions.spec.ts`
- Modify: `apps/web/src/app/{App,AppHeader}.tsx`, `apps/web/src/i18n/locales/es.json`

**Interfaces:**
- Consumes: `bundle.index.editions`, `routeProgress`, `scenarioStatus`, `ScenarioCard`, `RequireProgress`, `RequireContent`.
- Produces: lazy routes `/ediciones` and `/ediciones/:id`; i18n keys under `editions` and `nav.editions` («Ediciones»).

Page order: title and progress, `intro`, scenarios, «Para seguir de cerca» (visible label «En preview» on each item), «Fuentes», `updatedAt` in Spanish long format. The header must not block its first render on the content bundle: the item shows once the index is loaded.

- [ ] **Step 1:** Failing tests: `lists editions with progress`; `shows scenarios in route order`; `shows the lock reason to a newcomer`; `labels watch items as preview`; `omits the watch section when absent`; `unknown edition shows Not found`; `hides the menu item without editions`.
- [ ] **Step 2:** Implement and pass.
- [ ] **Step 3:** e2e with the fixture edition: open from the menu, enter it, see the order, start a scenario; axe on both pages; no horizontal scroll at 320 px.
- [ ] **Step 4:** Full checks plus `pnpm e2e` and the bundle size check; look at both pages in the browser in light and dark. Commit `feat(web): add the special editions section (RF-NAV-09)`.

---

## Content tasks: shared method (Tasks 4–10)

Use the `nuevo-escenario` skill. **Files** per task: `content/scenarios/<id>/scenario.yaml`, the generated files, and the id added to `content/editions.yaml`. The tables fix slots and answers; the writer opens the documentation before each rationale. If the documentation contradicts an answer, change it and report it in the PR; if the slot count would leave the level's range, stop and ask.

Steps for each:
- [ ] Verify each answer against its official page.
- [ ] Write the scenario; every slot has at least two `incorrect` with a rationale, and a hint.
- [ ] `pnpm content:gen && pnpm content:validate`: no errors, no new warnings.
- [ ] Play it in `pnpm dev`: readable diagram, no crossing labels, full green reachable.
- [ ] Commit `feat(content): add <id> scenario`.

Each scenario PR uses the `nuevo-escenario.md` template with `--body-file`.

---

## PR 3 · `content/edicion-artex`

The first task adds the `artex` edition: title «Edición ARTEX: defensa ante ataques con IA», sources the AWS guide and the FBI alert, no `watch`. The intro says that the techniques are known and the speed is new, and names no service.

### Task 4: `portal-proveedores-expuesto` (100, `[security, networking]`)
Fixed: `alb`, `ec2`. Hard objectives: filter malicious requests; no admin port open to the internet. Soft: know what is unpatched.

| Slot | Optimal | Incorrect |
|---|---|---|
| Filters requests and limits rate at the entry | `waf` | `shield`, `guardduty` |
| Finds unpatched software and exposure | `inspector` | `macie`, `config` |
| Admin access without open ports | `systems-manager` | `internet-gateway`, `direct-connect` |

### Task 5: `clave-de-acceso-publicada` (200, `[security, devops]`)
Hard: no long-lived keys; every credential use is recorded. Soft: early warning, little upkeep.

| Slot | Optimal | Incorrect |
|---|---|---|
| Sign-in for staff with temporary credentials | `iam-identity-center` | `cognito`, `organizations` |
| Permissions for workloads and the pipeline without keys | `iam` | `kms`, `cognito` |
| Stores and rotates the third-party secrets left | `secrets-manager` | `kms`, `acm` |
| Records who did what in the account | `cloudtrail` | `cloudwatch`, `x-ray` |
| Detects anomalous credential use | `guardduty` | `inspector`, `waf` |

### Task 6: `contencion-automatica-de-intrusiones` (300, `[security, serverless]`)
Hard: contain without waiting for a person; keep evidence. Soft: one queue of findings, notify with context.

| Slot | Optimal | Incorrect |
|---|---|---|
| Detects and correlates suspicious activity | `guardduty` | `inspector`, `macie` |
| Gathers and prioritizes findings of all accounts | `security-hub` | `config`, `detective` |
| Routes the critical finding | `eventbridge` | `sqs`, `kinesis-data-streams` |
| Runs the response in order, with retries and approval for destructive steps | `step-functions` | `eventbridge`, `batch` |
| Revokes the session and isolates the resource | `lambda` | `ec2`, `glue` |
| Notifies the on-call team | `sns` | `sqs`, `mq` |
| Investigates scope and origin | `detective` | `cloudwatch`, `inspector` |

### Task 7: `salida-de-datos-y-recuperacion` (300, `[security, networking, storage]`)
Hard: only approved destinations; copies that cannot be deleted during their retention. Soft: know which data is sensitive and who read it. The context presents deletion as a precaution and attributes it to nobody.

| Slot | Optimal | Incorrect |
|---|---|---|
| Inspects egress, denies by default | `network-firewall` | `waf`, `nat-gateway` |
| Private path to object storage | `vpc-gateway-endpoint` | `nat-gateway`, `internet-gateway` |
| Private path to the other services | `vpc-interface-endpoint` | `nat-gateway`, `transit-gateway` |
| Finds where the sensitive data is | `macie` | `inspector`, `guardduty` |
| Records object reads | `cloudtrail` | `cloudwatch`, `config` |
| Copies locked against deletion | `backup` | `ebs`, `storage-gateway` |

Evaluate `vpc-interface-endpoint` in the object storage slot as `acceptable` (it works, with hourly cost), against a soft cost objective.

---

## PR 4 · `content/edicion-reinvent-2026`

### Task 8: Catalog entries and `evidencia-de-auditoria-continua` (100, `[security]`)
**Also modify:** `content/catalog/{services,confusion-groups}.yaml`.

Add three entries, each with sourced `short`, `whenToUse`, `whenNotToUse`:
- `assurance` (AWS Assurance), leak pattern `AWS Assurance`; docs `https://docs.aws.amazon.com/assurance/`; joins `security-findings`.
- `context` (AWS Context), leak patterns `AWS Context`, `Agent Context`; docs `https://docs.aws.amazon.com/context/`; new group with `glue` and `bedrock`.
- `continuum` (AWS Continuum), leak patterns `AWS Continuum`, `Security Agent`; docs `https://docs.aws.amazon.com/securityagent/latest/userguide/what-is.html`; joins `security-findings`.

Use the official icon if the current package has it; otherwise the expected base name, since the UI falls back to a category icon.

Add the `reinvent-2026` edition: title «Novedades re:Invent 2026»; source [the official summary](https://www.aboutamazon.com/news/aws/aws-re-invent-2026-ai-news-updates), under its own title; `watch` with AWS Greenlight and IAM identity for agents, each linked to its announcement. Recheck that both are still in preview on the day of the PR.

Hard: evidence collected without manual work, for every account. Soft: trace configuration changes.

| Slot | Optimal | Incorrect |
|---|---|---|
| Collects evidence and maps it to regulatory frameworks | `assurance` | `inspector`, `cloudwatch` |
| Groups the company's accounts | `organizations` | `iam`, `ram` |
| Keeps the configuration history of resources | `config` | `cloudwatch`, `x-ray` |

### Task 9: `agentes-con-contexto-de-negocio` (200, `[data, ml]`)
Fixed: the agent on `fargate`. Hard: each user sees only what they may see; every answer cites its source. Soft: no copies of the data. Do not use ontologies or connectors in preview.

| Slot | Optimal | Incorrect |
|---|---|---|
| Maps terms, rules and relations for the agent | `context` | `opensearch`, `neptune` |
| Technical catalog of the tables | `glue` | `config`, `athena` |
| Stores the documents and policies | `s3` | `ebs`, `elasticache` |
| Sales history for analytics | `redshift` | `dynamodb`, `elasticache` |
| Foundation model that writes the answer | `bedrock` | `comprehend`, `sagemaker-ai` |

### Task 10: `modelado-de-amenazas-temprano` (300, `[security, devops]`)
Fixed: `ecr`, `ecs`. Hard: review the design before building; nothing ships with known critical vulnerabilities. Soft: short feedback, traceability.

| Slot | Optimal | Incorrect |
|---|---|---|
| Reviews design documents and code for threats | `continuum` | `inspector`, `guardduty` |
| Orchestrates the stages and the approval | `codepipeline` | `step-functions`, `eventbridge` |
| Builds and tests | `codebuild` | `codedeploy`, `batch` |
| Scans images for known vulnerabilities | `inspector` | `macie`, `waf` |
| Gives the build its secrets without writing them in code | `secrets-manager` | `kms`, `acm` |
| Records who approved and changed what | `cloudtrail` | `x-ray`, `cloudwatch` |

- [ ] **Final step (PR 4):** full checks and `pnpm e2e` on the branch; open both editions as a guest and confirm order, locks and that no page names an answer.
