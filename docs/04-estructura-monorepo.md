# 04 · Estructura del monorepo

Monorepo con **pnpm workspaces + Turborepo** ([ADR-0002](adr/0002-monorepo-pnpm-turborepo.md)), TypeScript de punta a punta ([ADR-0003](adr/0003-typescript-end-to-end.md)).

## 1. Árbol

```
blueprint/
├── .claude/
│   ├── settings.json                  # permisos de Claude Code para el repo
│   └── skills/
│       └── nuevo-escenario/SKILL.md   # generar escenarios con Claude Code (RF-CNT-08)
├── .devcontainer/                     # entorno reproducible (Node, pnpm, Terraform, AWS CLI, gh)
├── .github/
│   ├── workflows/
│   │   ├── ci.yml                     # PR (incluye forks): lint, test, content, build, tf validate — SIN AWS
│   │   ├── deploy.yml                 # push a main: plan → (aprobación → apply, si hay cambios de infra) → deploy de contenido/web
│   │   ├── catalog-sync.yml           # mensual: SSM → diff con el catálogo → abre PR
│   │   ├── link-check.yml             # semanal: enlaces de referencias (L017)
│   │   ├── oidc-debug.yml             # manual: imprime el `sub` OIDC (diagnóstico de la guía de forks)
│   │   └── security.yml               # CodeQL, gitleaks, zizmor (análisis de workflows)
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug.yml
│   │   ├── propuesta-escenario.yml
│   │   ├── error-en-escenario.yml     # destino del botón "Reportar un problema" (RF-PLAY-13)
│   │   └── feedback-beta.yml          # destino de "Contanos qué te pareció" del aviso de beta
│   ├── PULL_REQUEST_TEMPLATE/
│   │   └── nuevo-escenario.md         # checklist de PR de escenarios (RF-CNT-05); los PR de código no usan plantilla
│   ├── CODEOWNERS                     # infra/ y .github/ requieren revisión de mantenedores
│   └── dependabot.yml                 # npm, github-actions (SHA), terraform
│
├── apps/
│   ├── web/                           # 🎮 el juego — React + Vite, SPA/PWA
│   │   ├── src/
│   │   │   ├── app/                   # router, providers, layout
│   │   │   ├── features/
│   │   │   │   ├── auth/
│   │   │   │   ├── onboarding/
│   │   │   │   ├── catalog-browse/    # listado, filtros, recomendados
│   │   │   │   ├── play/              # ruta, desbloqueo, resumen e imprimible; la pantalla de juego es packages/play (ADR-0025)
│   │   │   │   ├── summary/
│   │   │   │   ├── profile/           # XP, rango, insignias, álbum
│   │   │   │   └── about/
│   │   │   ├── progress/              # repositorio de progreso: LocalStorageRepo | ApiRepo
│   │   │   ├── i18n/                  # strings de UI (es por defecto)
│   │   │   └── main.tsx
│   │   ├── public/
│   │   │   └── icons/                 # ⚙️ generado por icons:fetch (gitignored)
│   │   ├── e2e/                       # Playwright
│   │   └── vite.config.ts
│   │
│   └── studio/                        # 🛠️ Scenario Studio — solo local (ADR-0013, ADR-0025)
│       ├── src/                       # UI React (formulario, editor visual, YAML, validación, respuestas, preview con packages/play)
│       ├── server/                    # Node (Hono) en 127.0.0.1, endurecido (ADR-0025 §4): lee/escribe content/scenarios/
│       │   ├── routes/
│       │   │   ├── scenarios.ts       # GET/PUT/POST content/scenarios/* (sin borrar)
│       │   │   ├── shared.ts          # catálogo, áreas, game-rules e insignias para la validación en vivo
│       │   │   ├── ai.ts              # F5: generar / reparar / revisar / regenerar parcial
│       │   │   └── pr.ts              # F5: rama + commit -s + gh pr create (con ADR propio: en F2 no se ejecutan procesos, S11)
│       │   └── index.ts
│       ├── README.md                  # reglas de seguridad S1–S12 como lista de verificación
│       └── vite.config.ts
│
├── services/
│   └── api/                           # ☁️ backend — Lambdas detrás de API Gateway HTTP API
│       ├── src/
│       │   ├── handlers/              # un archivo por ruta: me.get.ts, attempts.post.ts, ...
│       │   ├── domain/                # casos de uso (usa game-engine)
│       │   ├── adapters/
│       │   │   ├── dynamo/            # repositorios DynamoDB (single-table)
│       │   │   └── content/           # carga del bundle de escenarios publicado
│       │   └── shared/                # logger, errores, middlewares (Powertools)
│       ├── test/
│       └── build.ts                   # esbuild → un zip por handler
│
├── packages/
│   ├── scenario-schema/               # Zod del escenario, catálogo, insignias, game-rules
│   │   ├── src/
│   │   ├── migrations/                # schemaVersion N → N+1
│   │   └── dist/scenario.schema.json  # ⚙️ generado (para autocompletado YAML)
│   ├── content-lint/                  # reglas de docs/03 §3, reporter para CLI/Studio/CI y generador de diagram.mmd/README.md
│   ├── game-engine/                   # 🧠 puro: evaluar, puntaje, XP, rangos, desbloqueos, insignias, paleta por nivel
│   ├── diagram/                       # renderer React Flow compartido (web + studio), editor visual (studio); auto-layout con elkjs en el subpath `layout`, sin React
│   ├── play/                          # pantalla de juego compartida (web + preview del studio): controlador, paleta, feedback,
│   │                                  # adaptadores drag / tap / teclado → comandos (ADR-0008); lo propio de cada app entra por GameHost (ADR-0025)
│   ├── ai-generator/                  # prompts, schema de salida estructurada, bucle de reparación, revisión crítica
│   │   └── src/providers/             # bedrock.ts (default), anthropic.ts — interfaz LlmProvider
│   ├── catalog/                       # loader y helpers del catálogo (búsqueda, categorías, grupos de confusión)
│   ├── api-contract/                  # contratos Zod de la API compartidos front/back
│   ├── ui/                            # componentes y tokens de diseño compartidos
│   └── config/                        # tsconfig base, eslint, prettier, vitest
│
├── content/                           # 📚 contenido (licencia CC BY-NC-SA 4.0) — ver docs/03
│   ├── LICENSE
│   ├── areas.yaml
│   ├── game-rules.yaml
│   ├── badges/badges.yaml
│   ├── catalog/{services,categories,confusion-groups}.yaml + ssm-snapshot.json
│   └── scenarios/<id>/{scenario.yaml, notes.md, diagram.mmd, README.md}
│
├── tools/                             # CLIs internos (TypeScript, ejecutados con tsx)
│   ├── content/                       # content:validate | content:gen | content:build
│   ├── catalog-sync/                  # consulta SSM, genera diff y cuerpo del PR
│   ├── icons-fetch/                   # descarga el paquete oficial de íconos y mapea a ids
│   └── deploy-site/                   # build, vista previa y subida del sitio (la corre deploy.yml)
│
├── infra/                             # 🏗️ Terraform (ADR-0014)
│   ├── bootstrap/                     # se aplica UNA vez, a mano: bucket de state, OIDC provider, roles (state local)
│   │   ├── versions.tf                # required_version + provider fijados
│   │   ├── providers.tf               # allowed_account_ids + default_tags (Project)
│   │   ├── locals.tf                  # prefijo, environments, formato del sub, ARNs acotados
│   │   ├── state_bucket.tf
│   │   ├── oidc.tf                    # propio o existente (create_oidc_provider)
│   │   ├── iam_policies.tf            # plan, apply, deploy-content y el permissions boundary
│   │   ├── iam_roles.tf
│   │   ├── outputs.tf                 # ARNs y bucket → variables del repo en GitHub
│   │   ├── variables.tf
│   │   ├── terraform.tfvars.example
│   │   └── tests/                     # terraform test con provider simulado (sin AWS)
│   ├── modules/
│   │   ├── static-site/               # S3 privado + CloudFront (OAC) + headers de seguridad
│   │   ├── auth/                      # Cognito user pool + app client + dominio de login
│   │   ├── api/                       # HTTP API + JWT authorizer + Lambdas + throttling
│   │   ├── data/                      # DynamoDB single-table (on-demand, PITR)
│   │   ├── observability/             # log groups con retención, alarmas, presupuesto
│   └── envs/
│       └── prod/
│           ├── main.tf                # compone los módulos
│           ├── backend.tf             # backend "s3" parcial (use_lockfile = true)
│           ├── variables.tf
│           └── versions.tf            # required_version + providers fijados
│
├── docs/                              # este directorio
│   ├── 00..05-*.md
│   ├── adr/
│   └── guias/
│
├── CLAUDE.md                          # instrucciones para Claude Code
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
├── SECURITY.md                        # cómo reportar vulnerabilidades
├── LICENSE                            # PolyForm Noncommercial 1.0.0 (código)
├── TRADEMARKS.md                      # aviso de no afiliación con AWS / uso de íconos
├── package.json
├── pnpm-workspace.yaml
├── turbo.json
├── tsconfig.json
└── .nvmrc
```

## 2. Dependencias entre paquetes

```
                ┌─────────────────┐
                │ scenario-schema │  (Zod, tipos)
                └────────┬────────┘
      ┌──────────────────┼──────────────────┐
      ▼                  ▼                  ▼
 content-lint       game-engine          diagram ◀───────┬──── ui  (componentes y tokens)
      │                  │                  │            │
      │                  │                  ▼            │
      │                  └──────────────▶  play  ◀───────┘
      │                                     │
      ▼                                     ▼
 tools/content                     apps/web · apps/studio
```

El grafo muestra los paquetes que existen, `play` incluido ([ADR-0025](adr/0025-studio-preview-con-packages-play-y-servidor-local-endurecido.md)). `ui` no depende de ningún paquete interno. Dependencias internas completas (sin `config`, que solo aporta tooling): las de los paquetes que existen salen de sus `package.json`; las de los marcados con fase o "planificado" son las previstas.

| Paquete | Depende de |
|---|---|
| `scenario-schema` | — |
| `ui` | — |
| `content-lint` | `scenario-schema` |
| `game-engine` | `scenario-schema` |
| `diagram` | `scenario-schema`, `ui` |
| `play` | `scenario-schema`, `game-engine`, `diagram`, `ui` |
| `catalog` (planificado) | `scenario-schema` |
| `api-contract` (F4) | `scenario-schema` |
| `ai-generator` (F5) | `scenario-schema`, `content-lint` (para reparar) |
| `tools/content` | `scenario-schema`, `content-lint` |
| `apps/web` | `scenario-schema`, `game-engine`, `diagram`, `ui`, `play` |
| `apps/studio` (F2) | `scenario-schema`, `content-lint`, `game-engine`, `diagram`, `ui`, `play`; `ai-generator` en F5 |
| `services/api` (F4) | `scenario-schema`, `game-engine`, `api-contract` |

Reglas (enforced con `eslint-plugin-boundaries` o `dependency-cruiser`):
- `packages/*` **no** importan de `apps/*` ni de `services/*`.
- `game-engine`, `scenario-schema`, `content-lint`, `catalog` **no tienen IO** (ni `fs`, ni `fetch`, ni SDKs de AWS) en su `src/`, tests incluidos. Reciben datos y devuelven datos. Sus scripts de build (`scripts/`) pueden usar Node, pero `src/` no puede importarlos.
- `services/api` no importa `diagram`, `play` ni `ui`.
- `diagram` y `ui` no importan `game-engine`: el tablero recibe el estado por props y emite eventos. `play` es la única capa de UI que traduce esos eventos en comandos del motor ([ADR-0025](adr/0025-studio-preview-con-packages-play-y-servidor-local-endurecido.md)), y `diagram` y `ui` tampoco importan `play`.
- Nada alcanzable desde `apps/web` importa `@codemirror/*` ni `elkjs`: son dependencias exclusivas del Studio. Además de la regla de dependency-cruiser, el build de `apps/web` falla si alguno de esos módulos entra al bundle.
- `ai-generator` define la interfaz `LlmProvider`; solo `providers/*` importan SDKs de IA.
- Nada fuera de `apps/studio/server` puede escribir en `content/`, con una excepción: `pnpm content:gen` (`tools/content`) regenera los archivos **derivados** de cada escenario (`diagram.mmd` y `README.md`), nunca un `scenario.yaml` ni los archivos compartidos. Los dos usan el mismo generador de `content-lint`.
- `apps/studio/server` no ejecuta procesos en F2 (S11 de [ADR-0025](adr/0025-studio-preview-con-packages-play-y-servidor-local-endurecido.md)).

## 3. Scripts raíz (`package.json`)

| Script | Qué hace |
|---|---|
| `pnpm dev` | Juego en modo invitado + Studio, sin AWS. Antes corre `content:dev`. |
| `pnpm dev:web` / `pnpm dev:studio` | Solo juego (con `content:dev`) / solo Studio, con recarga en caliente. |
| `pnpm studio` | Compila la UI del Studio y levanta su servidor en `127.0.0.1` ([apps/studio/README.md](../apps/studio/README.md)). Nunca se despliega. |
| `pnpm build` | Build de todo (Turborepo, con caché). |
| `pnpm test` | Unit tests (Vitest). |
| `pnpm e2e` | Playwright contra `apps/web`. |
| `pnpm e2e:studio` | Playwright contra `pnpm studio` sobre una copia temporal de `content/`. |
| `pnpm lint` / `pnpm typecheck` | ESLint + `tsc --noEmit`. |
| `pnpm content:validate` | Schema + lint de todos los escenarios (o `-- <id>`). |
| `pnpm content:gen [--check]` | Genera `diagram.mmd` y `README.md`. |
| `pnpm content:build` | Bundle JSON en `dist/content` (sin escenarios `draft`; `--include-drafts` solo en desarrollo local). |
| `pnpm content:dev` | Bundle con `draft` en `dist/content-dev`, el que sirve `vite dev` en `/content/` (la UI marca los borradores). `vite preview` sirve `dist/content`. |
| `pnpm icons:fetch` | Descarga el paquete oficial de íconos. |
| `pnpm catalog:sync [--dry-run]` | Diff del catálogo contra SSM (requiere credenciales AWS de solo lectura). |
| `pnpm build:site` | Build de producción en `dist/site`: íconos, bundle de contenido sin `draft`, la web y todo lo que va al bucket. |
| `pnpm preview:site [--port]` | Sirve `dist/site` como CloudFront: misma función de rutas y mismos headers. |
| `pnpm deploy:site [--dry-run]` | Sube `dist/site` con el AWS CLI e invalida CloudFront. Lo corre el job `deploy` de [`deploy.yml`](../.github/workflows/deploy.yml) con las credenciales de `gh-deploy-content` en el entorno; sin ellas falla (no usa perfiles). `--dry-run` no contacta a AWS. |

## 4. Convenciones

- **Idioma**: código, identificadores, commits y nombres de archivo en **inglés**; documentación, UI y contenido en **español** (v1).
- **Commits**: Conventional Commits + DCO (`git commit -s`) ([ADR-0016](adr/0016-licenciamiento.md)).
- **Ramas**: `main` protegida; PRs con al menos 1 revisión; `infra/` y `.github/` con CODEOWNERS.
- **Plantilla de PR de escenarios**: los PR que agregan o cambian un escenario usan [`.github/PULL_REQUEST_TEMPLATE/nuevo-escenario.md`](../.github/PULL_REQUEST_TEMPLATE/nuevo-escenario.md) (RF-CNT-05; la sección «Solo nivel 0» cubre RF-CNT-09). No hay plantilla por defecto, así que hay que pedirla:
  - **Desde la web**: agregá `?template=nuevo-escenario.md` a la URL de comparación, por ejemplo `https://github.com/<owner>/blueprint-the-game/compare/main...<rama>?template=nuevo-escenario.md` (si la URL ya tiene parámetros, sumalo con `&`). Ver [Creating a pull request template for your repository](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/creating-a-pull-request-template-for-your-repository) y [Using query parameters to create a pull request](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/using-query-parameters-to-create-a-pull-request).
  - **Desde la CLI**: copiá la plantilla sección por sección en un archivo, completala y pasala con `gh pr create --body-file <archivo>` ([`gh pr create`](https://cli.github.com/manual/gh_pr_create)). gh no combina `--template` con `--body` ni `--body-file`: `--template` solo sirve como texto inicial en el modo interactivo.
- **Versiones**: Node LTS (fijada en `.nvmrc`, alineada con el runtime de Lambda disponible al implementar), pnpm fijado en `packageManager`, Terraform fijado en `versions.tf`.
- **Encabezado SPDX** en cada archivo de código (`PolyForm-Noncommercial-1.0.0`) y de contenido (`CC-BY-NC-SA-4.0`).
