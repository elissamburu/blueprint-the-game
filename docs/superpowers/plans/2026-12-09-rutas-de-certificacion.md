# Rutas de certificación (F4.1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scenarios tagged with official AWS exam domains, a "Rutas" page with an ordered route per certification (CLF-C02, SAA-C03) showing the player's progress, and a certification/domain filter in the listing.

**Architecture:** A new shared content file `content/certifications.yaml` (exams, domains, ordered route) plus an optional `certifications` tag on each scenario. Schema in `scenario-schema`, integrity rules in `content-lint`, IO in `tools/content` (validate + build), route progress in `game-engine`, UI in `apps/web`. The bundle's `index.json` carries the certifications and each entry's tags.

**Tech Stack:** TypeScript strict, Zod 4, Vitest, React + React Router + react-i18next, Playwright.

**Spec:** [docs/superpowers/specs/2026-12-09-rutas-de-certificacion-design.md](../specs/2026-12-09-rutas-de-certificacion-design.md)

## Global Constraints
- RF-NAV-07 without the exam mode (RF-PLAY-12 stays in F7).
- Exam codes and domain number + name **exactly as in the official exam guide** (English names). Never exam questions. Unverifiable data → `TODO(verificar)` and tell the maintainer.
- Pure packages (`scenario-schema`, `content-lint`, `game-engine`) without `fs`/`fetch`. Zod at file boundaries. No new dependencies. No `any`.
- Adding tags does not change answers or grades: no `version` bump. Run `pnpm content:validate --base origin/main` to confirm L014 agrees.
- Code/identifiers/commits in English; docs, UI and content in Spanish. Conventional Commits with `git commit -s`. Never edit generated files; run prettier only from the repo root.
- Coverage ≥ 90 % in `game-engine` and `content-lint`.
- UI disclaimer copy (es.json), verbatim: «Estas rutas son práctica de diseño relacionada con los dominios publicados de cada examen. No son una preparación oficial ni garantizan aprobarlo. Blueprint no está afiliado a AWS.»

## Review Focus
1. A route scenario that is a `draft`/`retired` (not in the bundle): build must drop it from the route, not ship a dangling id — test in Task 3.
2. A scenario tagged with an exam the route does not list: it still shows under the filter; only the route order is curated — test in Task 2 (no error) and Task 5.
3. Player without progress (before onboarding): Rutas page renders with nothing locked and 0 completed, like the listing — test in Task 5.
4. Domain filter with a certification later set back to "all": the domain resets to "all" — test in Task 4.
5. Unknown exam in the URL (`/rutas/XYZ`): Not found page, no crash — test in Task 5.

---

### Task 1: Schema for certifications and scenario tags

**Files:**
- Create: `packages/scenario-schema/src/certifications.ts`, `packages/scenario-schema/src/certifications.test.ts`
- Modify: `packages/scenario-schema/src/scenario.ts` (optional `certifications` field), `src/parse.ts` (`parseCertifications`), `src/index.ts` (exports), `src/bundle.ts`, JSON schema build if it lists files (`scripts/build-schema.js`)

**Interfaces:**
- Produces:
  - `CertificationSchema = z.strictObject({ exam: examCode, name: text(), guideUrl: z.url() (https://docs.aws.amazon.com/aws-certification/…), guidePdfUrl: z.url() (https, ends in `.pdf`; official exam-guide PDF published by AWS, verified to respond 200 before committing; never copied into the repo), guideVersion: text(), domains: z.array(z.strictObject({ number: positiveInt(), name: text() })).min(1), route: z.array(kebabId()) })`; `examCode = z.string().regex(/^[A-Z]{3}-C\d{2}$/)`.
  - `CertificationsFileSchema = z.array(CertificationSchema)`; types `Certification`, `CertificationDomain`.
  - `ScenarioCertificationTagSchema = z.strictObject({ exam: examCode, domains: z.array(positiveInt()).min(1) })`; `Scenario.certifications?: ScenarioCertificationTag[]` (optional, `.max` not needed).
  - `parseCertifications(input: unknown): ParseResult<Certification[]>`.
  - `BundleIndexEntrySchema` picks `certifications` too; `BundleIndexSchema` gains `certifications: CertificationsFileSchema`; `BUNDLE_SCHEMA_VERSION = 2`.
- Uniqueness inside the file goes in the schema (`.check`): duplicate `exam`, duplicate domain `number` within an exam, duplicate id within a `route`, duplicate `exam` in a scenario's tags → custom issue in Spanish with the right `path`.

- [ ] **Step 1:** Write `certifications.test.ts`: `parses a valid file` (CLF-C02 with 4 domains, route of 2 ids → success); `rejects a lowercase exam code` (`saa-c03` → failure at `[0, "exam"]`); `rejects duplicate domain numbers` (path `[0, "domains", 1, "number"]`); `rejects a duplicate id in a route` (path `[0, "route", 1]`); in the scenario tests: `accepts a scenario without certifications` and `rejects a tag with empty domains`.
- [ ] **Step 2:** `pnpm --filter @blueprint/scenario-schema test` → new tests FAIL.
- [ ] **Step 3:** Implement the schemas, parse function, exports and bundle changes above.
- [ ] **Step 4:** `pnpm --filter @blueprint/scenario-schema test && pnpm typecheck` → PASS (fix compile errors the bundle version bump causes in `apps/web` test fixtures by adding `certifications: []`).
- [ ] **Step 5:** Commit `feat(schema): add certifications file and scenario certification tags`.

### Task 2: Lint rules (L023, C014) and content files

**Files:**
- Create: `packages/content-lint/src/rules/l023-certification-tags-exist.ts` (+ test), `packages/content-lint/src/routes.ts` (+ `routes.test.ts`), `content/certifications.yaml`
- Modify: `packages/content-lint/src/types.ts` (`LintInput.certifications`, `SharedContentInput` untouched), `src/rules/index.ts`, `src/index.ts`, `src/testing/fixtures.ts`, the 10 tagged `content/scenarios/*/scenario.yaml`, `docs/03-modelo-de-escenarios.md` (§2 field, §3 rules, §6 new `certifications.yaml` subsection)

**Interfaces:**
- Consumes: `Certification`, `ScenarioCertificationTag` (Task 1).
- Produces:
  - `LintInput.certifications: readonly Certification[]`.
  - `l023: Rule` — error per tag whose `exam` is not in certifications.yaml (path `["certifications", i, "exam"]`) or whose domain number does not exist in that exam (path `["certifications", i, "domains", j]`).
  - `lintCertificationRoutes(certifications: readonly Certification[], scenarios: readonly Pick<Scenario, "id" | "certifications">[]): Issue[]` — code `C014`, severity error, path `["certifications", examIndex, "route", k]`: route id with no scenario, or scenario not tagged with that exam. Scenarios tagged but absent from the route: no issue.
- Content (domain names to be confirmed against the official guides before committing; fetch https://docs.aws.amazon.com/aws-certification/latest/examguides/cloud-practitioner-02.html and the SAA-C03 guide page linked from the exam-guides index):
  - CLF-C02: 1 Cloud Concepts · 2 Security and Compliance · 3 Cloud Technology and Services · 4 Billing, Pricing, and Support. Route: `panaderia-online`, `club-cuotas-online`, `escuela-notas`, `static-website-https`.
  - SAA-C03: 1 Design Secure Architectures · 2 Design Resilient Architectures · 3 Design High-Performing Architectures · 4 Design Cost-Optimized Architectures. Route: `static-website-https`, `serverless-pdf-processing`, `kubernetes-api-migration`, `insurance-docs-assistant`, `private-vpc-service-access`, `private-eks-least-privilege`, `sensitive-claims-assistant`.
  - Tags: club-cuotas-online CLF[1,4] · escuela-notas CLF[1,2] · panaderia-online CLF[1,3] · static-website-https CLF[3] + SAA[3,4] · serverless-pdf-processing SAA[2,4] · insurance-docs-assistant SAA[1,3] · kubernetes-api-migration SAA[2,3] · private-vpc-service-access SAA[1] · private-eks-least-privilege SAA[1] · sensitive-claims-assistant SAA[1]. `gpu-inference-on-eks`: no tag. Flag this mapping in the PR as a judgment call for review.

- [ ] **Step 1:** Tests: `l023 flags an unknown exam`, `l023 flags an unknown domain`, `l023 passes without tags`; `C014 flags a route id with no scenario`, `C014 flags a route scenario not tagged with the exam`, `C014 ignores a tagged scenario missing from the route` (Review Focus 2).
- [ ] **Step 2:** `pnpm --filter @blueprint/content-lint test` → FAIL.
- [ ] **Step 3:** Implement l023, `lintCertificationRoutes`, register l023, update fixtures (`certifications: []` default).
- [ ] **Step 4:** Tests PASS; coverage `pnpm --filter @blueprint/content-lint test -- --coverage` ≥ 90 %.
- [ ] **Step 5:** Write `content/certifications.yaml` (SPDX header `CC-BY-NC-SA-4.0` like `areas.yaml`) and the scenario tags; update docs/03.
- [ ] **Step 6:** Commit `feat(content-lint): validate certification tags and routes` and `feat(content): tag scenarios with CLF-C02 and SAA-C03 domains` (two commits).

### Task 3: tools/content and Studio wiring

**Files:**
- Modify: `tools/content/src/content.ts` (`SHARED_FILES.certifications`, segments `["certifications.yaml"]`), `src/validate.ts` (pass `certifications` to `lintScenario`; run `lintCertificationRoutes` once with all parsed scenarios and report its findings against `content/certifications.yaml` using `describePath(raw.certifications, path.slice(1))`), `src/build.ts` (index gets `certifications`, each entry `certifications` when present; routes filtered to listed scenario ids), `src/cli.test.ts`, fixtures under `tools/content/fixtures/content/` (add a `certifications.yaml`), `apps/studio/server/content-store.ts` and `apps/studio/shared/api.ts` (whatever no longer compiles: pass certifications to `lintScenario`)

**Interfaces:**
- Consumes: `parseCertifications`, `l023`, `lintCertificationRoutes`.
- Produces: `index.json` with `schemaVersion: 2`, `certifications: Certification[]` whose `route` only has listed ids.

- [ ] **Step 1:** Tests in `cli.test.ts`: `validate reports C014 on certifications.yaml`, `validate reports a missing certifications.yaml as FILE`, `build drops draft scenarios from a route` (Review Focus 1; fixture route includes a draft id, built without `--include-drafts`).
- [ ] **Step 2:** `pnpm --filter ./tools/content test` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `pnpm test && pnpm typecheck && pnpm lint && pnpm content:validate && pnpm content:validate -- --base origin/main` → all PASS, no L014.
- [ ] **Step 5:** Commit `feat(content): load certifications in validate, build and the studio`.

### Task 4: Route progress in the engine and certification filter in the listing

**Files:**
- Modify: `packages/game-engine/src/listing.ts` (+ test), `apps/web/src/features/catalog-browse/filters.ts` (+ test), `ScenariosPage.tsx`, `apps/web/src/i18n/locales/es.json`
- Create: `apps/web/src/features/catalog-browse/ScenarioCard.tsx` (move the card out of `ScenariosPage.tsx` unchanged, exported)

**Interfaces:**
- Produces:
  - `routeProgress(route: readonly string[], statusOf: (id: string) => ScenarioStatus): { completed: number; total: number; nextId: string | null }` — completed counts `completed` and `completed-green`; `nextId` is the first id not completed.
  - `ScenarioFilters` gains `certification: string` ("all" or exam code) and `domain: number | "all"`; `filterScenarios` requires `"certifications"` in `T`; a domain only applies with a certification.
  - `ScenarioCard` props: exactly the current ones.

- [ ] **Step 1:** Tests: `routeProgress counts completed and completed-green`, `routeProgress nextId is null when all are completed`; `filterScenarios keeps scenarios tagged with the certification`, `filterScenarios filters by domain within the certification`, `filterScenarios ignores the domain when certification is all`.
- [ ] **Step 2:** Run engine + web unit tests → FAIL.
- [ ] **Step 3:** Implement; in the page add «Certificación» and «Dominio» selects (domain disabled until a certification is chosen; changing certification resets domain to "all" — Review Focus 4, covered by a component test `resets the domain when the certification changes`). Option labels: `SAA-C03 · Solutions Architect – Associate` style from `name`; domain `«1 · Design Secure Architectures»`.
- [ ] **Step 4:** Tests PASS; engine coverage ≥ 90 %.
- [ ] **Step 5:** Commit `feat(web): filter scenarios by certification and domain`.

### Task 5: Rutas pages, navigation, docs

**Files:**
- Create: `apps/web/src/features/certifications/RoutesPage.tsx` (`/rutas`), `RoutePage.tsx` (`/rutas/:exam`), tests next to them; a Playwright spec in the web e2e folder (find it via the `e2e` script in `apps/web/package.json`)
- Modify: `apps/web/src/app/App.tsx` (lazy routes like the others), `AppHeader.tsx` (NavItem «Rutas» between «Escenarios» and «Perfil», icon from the existing icon set), `es.json`, `docs/05-roadmap.md` (new «F4.1 · Rutas de certificación» section with Estado, scope, DoD; F7 keeps exam mode), `docs/01-requerimientos-funcionales.md` (RF-NAV-07 fase `F4.1`, note that exam mode stays in F7)

**Interfaces:**
- Consumes: `routeProgress`, `ScenarioCard`, `usePlayerProgress`, `lockReason`, `bundle.index.certifications`.
- Behavior: `/rutas` — heading «Rutas de certificación», the disclaimer (Global Constraints copy), one card per certification: code, name, «N de M completados», link «Ver ruta» (or «Seguir con …» pointing at `nextId`). `/rutas/:exam` — same disclaimer, links to the official guide page and to its PDF («Guía oficial del examen (PDF)»), both external with `rel="noopener noreferrer"`; the `/rutas` cards also show the PDF link, the domain list, then the route as an ordered list (`<ol>`) of `ScenarioCard`s with the lock from `lockReason` (null progress → nothing locked). Unknown exam → `<NotFoundPage />`.

- [ ] **Step 1:** Component tests: `RoutesPage shows one card per certification with progress`, `RoutesPage without progress shows 0 completed and no locks` (Review Focus 3), `RoutePage lists the route in order`, `RoutePage shows a locked scenario as locked`, `RoutePage renders not found for an unknown exam` (Review Focus 5). e2e: `a guest opens Rutas, enters SAA-C03 and sees the ordered route; axe has no critical or serious violations`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement pages, routes, nav, copy; update docs.
- [ ] **Step 4:** `pnpm test && pnpm typecheck && pnpm lint && pnpm e2e` → PASS; check the initial JS stays < 250 KB gzip (routes are lazy chunks).
- [ ] **Step 5:** Commit `feat(web): add certification routes pages` and `docs: add F4.1 certification routes to the roadmap`.

### Task 6: PR

- [ ] Push `feat/certification-routes`, open the PR with `gh pr create --base main --title "feat: rutas de certificación (F4.1)" --body-file <file>`: RF-NAV-07 (without RF-PLAY-12), ADR-0006/0007 apply, how it was tested, the domain mapping flagged for review, any `TODO(verificar)`. Never merge.
