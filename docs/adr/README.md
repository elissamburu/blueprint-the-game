# Architecture Decision Records

Formato: [MADR](https://adr.github.io/madr/) simplificado (Contexto · Decisión · Alternativas · Consecuencias). Un ADR aceptado no se edita: se reemplaza con uno nuevo que lo marca `Superseded by`.

| # | Título | Estado |
|---|---|---|
| [0001](0001-registrar-decisiones-con-adr.md) | Registrar decisiones con ADRs | Aceptado |
| [0002](0002-monorepo-pnpm-turborepo.md) | Monorepo con pnpm workspaces + Turborepo | Aceptado |
| [0003](0003-typescript-end-to-end.md) | TypeScript de punta a punta | Aceptado |
| [0004](0004-frontend-react-vite.md) | Frontend React + Vite (SPA/PWA) | Aceptado |
| [0005](0005-modelo-de-diagrama.md) | Modelo de diagrama propio; React Flow para render; Mermaid derivado | Aceptado |
| [0006](0006-contenido-como-codigo.md) | Escenarios como contenido versionado en el repo | Aceptado |
| [0007](0007-evaluacion-por-objetivos.md) | Evaluación basada en objetivos explícitos (hard/soft) | Aceptado |
| [0008](0008-interaccion-desacoplada.md) | Interacción desacoplada: comandos comunes para drag, tap y teclado | Aceptado |
| [0009](0009-backend-serverless.md) | Backend serverless: HTTP API + Lambda + DynamoDB single-table | Aceptado (MVP de F4: Superseded by 0029) |
| [0010](0010-autenticacion-cognito-e-invitado.md) | Autenticación con Cognito + modo invitado | Aceptado (en parte Superseded by 0029) |
| [0011](0011-catalogo-de-servicios.md) | Catálogo curado + sincronización asistida con SSM | Aceptado |
| [0012](0012-iconos.md) | Íconos oficiales descargados en build, no versionados | Aceptado (provisorio) |
| [0013](0013-scenario-studio-local-con-ia.md) | Scenario Studio local-first con IA enchufable | Aceptado (en parte Superseded by 0031) |
| [0014](0014-infra-terraform-oidc.md) | Terraform con bootstrap separado y OIDC de GitHub | Aceptado |
| [0015](0015-ci-para-prs-de-forks.md) | CI de PRs de forks sin credenciales | Aceptado |
| [0016](0016-licenciamiento.md) | Licencias no comerciales para código y contenido + DCO | Aceptado |
| [0017](0017-i18n.md) | i18n de UI desde el día 1; contenido en español en v1 | Aceptado |
| [0018](0018-gamificacion-declarativa.md) | Gamificación con reglas declarativas | Aceptado |
| [0019](0019-nombre-y-marcas.md) | Nombre del proyecto y uso de marcas de AWS | Pendiente |
| [0020](0020-modelo-de-branching.md) | Modelo de branching: GitHub Flow con squash merge | Aceptado |
| [0021](0021-ui-shadcn-tailwind-y-referencia-visual.md) | UI con shadcn/ui + Tailwind v4; herramientas de diseño solo como referencia | Aceptado |
| [0022](0022-modo-texto.md) | Modo texto: representación alternativa del juego | Aceptado |
| [0023](0023-contenido-multiidioma.md) | Contenido multiidioma | Propuesto |
| [0024](0024-comando-revealsolution.md) | Comando `revealSolution`: ver la solución de un casillero o de todo el escenario | Aceptado |
| [0025](0025-studio-preview-con-packages-play-y-servidor-local-endurecido.md) | Studio: preview con `packages/play` y servidor local endurecido | Aceptado |
| [0026](0026-asistente-de-arquitectura-con-ia.md) | Asistente de arquitectura con IA | Propuesto |
| [0027](0027-nivel-0-y-conceptos-en-el-catalogo.md) | Nivel 0 «La nube en la vida real» y conceptos en el catálogo | Aceptado |
| [0028](0028-content-security-policy.md) | Content-Security-Policy del sitio | Aceptado |
| [0029](0029-perfil-con-cognito-y-dynamodb-desde-el-navegador.md) | MVP de F4: perfil con Cognito y DynamoDB desde el navegador | Aceptado |
| [0030](0030-api-del-servidor-para-f4.md) | API del servidor para F4: re-evaluación, alias único y vinculación de cuentas | Propuesto |
| [0031](0031-salida-estructurada-y-proveedores-de-ia.md) | Salida estructurada y proveedores de IA del Studio | Aceptado (enmendado 2026-12-12) |
| [0032](0032-ediciones-especiales.md) | Ediciones especiales | Propuesto |

## Plantilla

```markdown
# NNNN · Título

- Estado: Propuesto | Aceptado | Rechazado | Superseded by NNNN
- Fecha: AAAA-MM-DD

## Contexto
## Decisión
## Alternativas consideradas
## Consecuencias
```
