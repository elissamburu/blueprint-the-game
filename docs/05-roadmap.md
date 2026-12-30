# 05 · Roadmap

Fases pensadas para implementarse con Claude Code **en orden**. Cada fase termina con algo usable y una Definición de Terminado (DoD) verificable. Los IDs de RF de cada fase están en [01](01-requerimientos-funcionales.md) (columna *Fase*).

> Criterio de orden: el **contenido** es el cuello de botella del proyecto, así que el formato, la validación y el Studio llegan antes que las cuentas y la infraestructura.

---

## F0 · Fundaciones de contenido
**Objetivo**: el formato de escenario existe, se valida y se genera.

- Monorepo (pnpm, Turborepo, TS strict, ESLint, Vitest), `CLAUDE.md`, `CONTRIBUTING.md`, licencias.
- `packages/scenario-schema` (Zod + JSON Schema generado).
- `packages/content-lint` (L001–L016 y L018).
- `tools/content` (`validate`, `gen`, `build`).
- Catálogo inicial curado (~60 servicios de las categorías más usadas), categorías y grupos de confusión.
- 3 escenarios reales: uno de 100, `serverless-pdf-processing` (200) y uno de 300.
- `ci.yml` (sin AWS).

**DoD**: `pnpm content:validate` pasa en los 3 escenarios; un escenario con una filtración a propósito falla con L005; el CI corre en un PR desde un fork.

## F1 · Juego jugable (modo invitado, desktop)
**Objetivo**: se puede jugar de punta a punta sin backend.

- `packages/diagram` (React Flow + render de grupos, actores, casilleros, aristas y reproductor de flujo).
- `packages/game-engine` (evaluación, puntaje, XP, rangos, desbloqueos, armado de paleta por nivel).
- `apps/web`: onboarding, listado, juego (drag + teclado), resumen, perfil local, acerca de.
- `pnpm icons:fetch`.

**DoD**: un invitado completa los 3 escenarios, ve colores + explicaciones, sube de rango y desbloquea el nivel siguiente; e2e en Playwright; axe sin violaciones críticas.

**Pendiente de F1**:
- RF-PAL-03: descripción corta en 0, 100 y 200, con diseño previo en Lovable y cumpliendo 1.4.13.
- Texto del rol de los casilleros a 9,12 px (< 12 px): revisar junto con el tamaño de casillero por nivel.

## F1.1 · Pulido del MVP
**Estado**: ✅ terminada el 2026-10-04 (#36, #50 y #51).

**Objetivo**: que el juego sea más amable para aprender y se pueda usar fuera de la pantalla (talleres, estudio en papel).

- **Mostrar solución** por casillero y completa, con aviso previo que invita a usar pistas; 0 puntos por casillero revelado y sin restar progreso (RF-PLAY-14).
- **"Reproducir flujo" visible** como botón en la barra del juego (RF-PLAY-15).
- **Versión imprimible** del escenario con estilos de impresión y "Guardar como PDF" (RF-PLAY-16).
- **Animaciones**: microinteracciones al colocar, al mostrar el resultado y al subir de rango, con alternativa bajo `prefers-reduced-motion` (RF-PLAY-17).

**DoD**: un invitado se traba en un casillero, ve la solución tras el aviso, completa el escenario, que figura como completado (no en verde) sin perder su mejor resultado anterior; el escenario de 200 se imprime a PDF con cada sección en página nueva; con `prefers-reduced-motion` activado no hay animaciones con movimiento; pruebas manuales de [accesibilidad](accesibilidad.md#7-protocolo-de-pruebas) sobre lo nuevo.

## F2 · Scenario Studio v1 (sin IA)
**Estado**: 🟡 implementada (PR 0–6: #52–#60). El e2e del Studio cubre la parte automática del DoD: crear un escenario sin tocar el YAML, jugarlo en preview, guardarlo y que pase `content:validate`, con axe en cada pantalla. **Falta para cerrarla**: las pruebas manuales del [protocolo de accesibilidad](accesibilidad.md#7-protocolo-de-pruebas) sobre el Studio (listado, diálogo «Nuevo escenario», formulario, diagrama, YAML, preview, respuestas y «Descargar .zip»), con sus hallazgos resueltos o anotados.

**Objetivo**: crear y editar escenarios cómodamente, con preview jugable.

- `apps/studio` (UI + server local): formulario, editor visual, auto-layout, YAML sincronizado, validación en vivo, preview jugable, vista de respuestas, guardar/descargar.
- Decisiones: [ADR-0025](adr/0025-studio-preview-con-packages-play-y-servidor-local-endurecido.md) (preview con `packages/play`, modelo de edición y reglas de seguridad S1–S12 del servidor local).

Se implementa en 7 PRs, en este orden. Cada uno deja algo usable:

| PR | Alcance | RF | Dependencias nuevas |
|---|---|---|---|
| 0 · `docs` | ADR-0025, [04](04-estructura-monorepo.md) (`packages/play`, generador en `content-lint`, aclaración de `content:gen`) y este plan. | — | — |
| 1 · `refactor(play)` | Extraer la pantalla de juego y los adaptadores de interacción a `packages/play` con el puerto `GameHost`. Sin cambios de comportamiento: el e2e del juego no cambia. Los archivos se mueven con `git mv` en un commit de solo movimientos, separado de los commits que cambian código. | (habilita RF-STU-08) | — |
| 2 · `feat(studio)` base | Servidor endurecido (S1–S12, cada regla con su test), listar y abrir escenarios, editor YAML, validación en vivo (schema + lint) con salto a la línea, guardar con regeneración de `diagram.mmd` y `README.md` (el generador pasa a `content-lint`). Chequeo automático de que el bundle de `apps/web` no incluye `@codemirror/*` ni `elkjs`. Modo dev con Vite: definir y documentar qué reglas de S1–S12 aplican (CSP con scripts inline de HMR, `server.allowedHosts` de Vite). | RF-STU-02, 06 (solo YAML), 07, 14 (guardar), 18 | `hono`, `@hono/node-server`, `@codemirror/*` |
| 3 · `feat(studio)` preview + respuestas | Botón "Jugar" con `packages/play` (sin guardar progreso) y vista "respuestas" con todos los casilleros revelados. | RF-STU-08, 09 | — |
| 4 · `feat(studio)` formulario | Editor por formulario sincronizado con el YAML (comandos sobre el documento, conserva comentarios), con clic del panel de validación al campo. Componentes nuevos de `packages/ui` (input, textarea, label, tabs, checkbox). Se entrega en dos PR usables por separado: 4a (metadatos, contexto, objetivos y casilleros, con el modelo de edición y la pila única de deshacer) y 4b (grupos, nodos y aristas). | RF-STU-03, 06, 07 | — |
| 5 · `feat(studio)` diagrama | Editor visual en `packages/diagram` (mover, crear y borrar nodos y grupos, aristas, pasos), con alternativa por teclado y formulario, y "Ordenar" con elkjs (subpath `@blueprint/diagram/layout`, carga diferida). El wireframe ASCII va en la descripción del PR; si no convence, se pasa por la herramienta de diseño antes de implementar. | RF-STU-04, 05 | `elkjs` |
| 6 · `feat(studio)` crear + .zip | Crear vacío, desde `_templates` o duplicando; descargar `.zip` con el escenario y sus archivos generados. | RF-STU-01 (parte F2), 14 (descargar) | `fflate` |

L014 (control de `version` contra `main`) no corre en el Studio: queda en `pnpm content:validate --base origin/main` y en el CI de F3.

**DoD**: se crea un escenario nuevo sin tocar YAML a mano, se juega en preview, se guarda y pasa `content:validate`; los tests de S1–S12 pasan; el bundle de `apps/web` no incluye `@codemirror/*` ni `elkjs`; pruebas manuales de [accesibilidad](accesibilidad.md#7-protocolo-de-pruebas) completas sobre el Studio.

## F2.1 · Nivel 0: «La nube en la vida real»
**Estado**: ✅ completa salvo el protocolo manual de accesibilidad sobre un escenario de nivel 0, pendiente del mantenedor ([ADR-0027](adr/0027-nivel-0-y-conceptos-en-el-catalogo.md)). Empieza después de cerrar F2 y antes de F3; no necesita AWS.

**Objetivo**: que alguien que recién empieza con la nube (por ejemplo, quien se prepara para AWS Certified Cloud Practitioner, CLF-C02) aprenda las ideas de base con situaciones cotidianas y la misma mecánica del juego. En la UI se llama «Ideas básicas de la nube»: el nombre del examen queda solo en la documentación hasta resolver [ADR-0019](adr/0019-nombre-y-marcas.md).

- **Conceptos en el catálogo** (`type: service | concept`), nombre simple (`plainName`) y «dónde se rompe la analogía» (`analogyLimit`) en las respuestas.
- **Nivel 0**: XP ×0,5, paleta `curated` de hasta 8 tarjetas, 3–5 casilleros, abierto para todas las experiencias, área `fundamentos`.
- **Onboarding**: opción nueva «Recién empiezo con la nube», que arranca en el nivel 0. «Recién empiezo» sigue aparte y sigue arrancando en 100.
- RF: RF-ONB-05, RF-NAV-08, RF-PAL-06, RF-PAL-07, RF-EVAL-07, RF-STU-19, RF-CNT-09, RF-CAT-07.

Se implementa en 6 PRs, en este orden (el PR 4 se partió en 4a, juego, y 4b, Studio). Cada uno deja algo usable:

| PR | Alcance | RF | Dependencias nuevas |
|---|---|---|---|
| 1 · `docs` | ADR-0027, RF nuevos en [01](01-requerimientos-funcionales.md), glosario y este plan. | — | — |
| 2 · `feat(schema)` conceptos (✅ hecho el 2026-10-06) | `type`, `plainName`, `glyph`, `analogyLimit` y `kind` de categoría en `scenario-schema`; las cuatro categorías de conceptos; C011–C013; paleta sin relleno de conceptos en `categories`, `categories-plus` y `full`; `icons:fetch` ignora conceptos; [03](03-modelo-de-escenarios.md) actualizado. Todavía sin nivel 0: los conceptos ya se pueden usar en niveles 100 y 200. | RF-CAT-07, RF-PAL-07 | — |
| 3 · `feat(engine)` nivel 0 (✅ hecho el 2026-10-06) | `LEVELS` con 0, `game-rules.yaml` (multiplicador, modo de paleta, `maxSizeByLevel`, `newcomer` y el 0 en todas las experiencias), C008, L009, L021, L022, L005 con `plainName` por frase completa, área `fundamentos`, onboarding y progreso guardado. Un escenario de nivel 0 de prueba (fixture) se juega de punta a punta. | RF-ONB-05, RF-NAV-08 | — |
| 4a · `feat(play)` tarjeta del nivel 0 (✅ hecho el 2026-10-07) | Tarjeta con nombre simple y real (paleta, paleta colapsada y casillero revelado), nombre accesible «nombre simple (nombre real)», buscador por nombre simple, `glyph` en `ServiceIcon` con lucide (los conceptos ya no piden `icons/<id>.svg`), encabezado del feedback con `fullName` y bloque «Dónde se rompe la analogía» en el feedback y en las hojas de solución imprimibles. La descripción corta del nivel 0 queda para RF-PAL-03 (ver F1). | RF-PAL-06, RF-EVAL-07 | — |
| 4b · `feat(studio)` (✅ hecho el 2026-10-07) | Studio: selector de servicio con conceptos (etiqueta «Concepto» y glifo) y búsqueda por `plainName`; grupo «Dónde se rompe la analogía» en cada respuesta (texto con contador, referencias oficiales y «Quitar»), obligatorio en el nivel 0 y con L021 en su campo; nivel 0 en el selector de nivel del formulario, que marca `fundamentos` si el escenario no tiene áreas; L022 avisa que el `plainName` se agrega al catálogo por PR. El diálogo «Nuevo escenario» no tiene selector de nivel (el nivel se elige en el formulario) y el Studio sigue sin editar `palette.extra`. La paleta del juego se llama «Paleta de servicios y conceptos» cuando tiene conceptos. Sin cambios en el servidor. | RF-STU-19 | — |
| 5 · `content` (✅ hecho el 2026-10-07) | Diez conceptos (región, zona de disponibilidad, ubicación de borde, pago por uso, economías de escala, Savings Plans, elasticidad, alta disponibilidad, responsabilidad compartida y privilegio mínimo) con fuente oficial verificada, cuatro grupos de confusión de conceptos, `plainName` en los servicios que usan los escenarios y 3 escenarios de nivel 0 en `beta` (`panaderia-online`, `club-cuotas-online` y `escuela-notas`). Skill `nuevo-escenario` con las reglas del nivel 0. Usa la [plantilla de PR «Nuevo escenario»](../.github/PULL_REQUEST_TEMPLATE/nuevo-escenario.md), que ya trae el ítem de revisión de analogías. | RF-CNT-09 | — |

**Pendiente después del PR 5**:
- Protocolo manual de accesibilidad ([docs/accesibilidad.md §7](accesibilidad.md#7-protocolo-de-pruebas)) sobre un escenario de nivel 0: lo hace el mantenedor.
- Tamaño de casillero por nivel: NODE_SIZE por nivel o alto según contenido en el nivel 0, con L007, layout de elk y docs/03 actualizados; decidir con un diseño previo en Lovable.

**Agregado durante la fase**:
- ✅ Partida en curso guardada en el navegador (RF-PLAY-18, hecho el 2026-10-07): se guarda la lista de comandos aceptados y se reconstruye con `game-engine` al volver a abrir el escenario, con los mismos errores, pistas y soluciones vistas; se descarta si cambió la `version` del escenario (con aviso), al «Finalizar», con «Empezar de nuevo» (con confirmación) y al reiniciar el progreso. Entra por `GameHost` ([enmienda de ADR-0025](adr/0025-studio-preview-con-packages-play-y-servidor-local-endurecido.md#enmiendas)); el preview del Studio no guarda nada. Sin dependencias nuevas.

Todo dato de AWS lleva su referencia oficial; si no se puede verificar, queda como `TODO(verificar)` y el escenario no pasa de `beta`.

**DoD**: un invitado elige «Recién empiezo con la nube», completa los escenarios de nivel 0 y desbloquea el 100; «Recién empiezo» sigue arrancando en 100 y ve el nivel 0 abierto; `content:validate` falla con L021 si una respuesta de nivel 0 no tiene `analogyLimit` y con L005 si un rol repite un `plainName`; el nombre accesible de cada tarjeta del nivel 0 incluye el nombre simple y el real (test e2e); axe sin violaciones `critical` ni `serious` y [pruebas manuales de accesibilidad](accesibilidad.md#7-protocolo-de-pruebas) sobre un escenario de nivel 0; cada analogía revisada por una persona antes de `published`.

## F3 · Infraestructura y despliegue
**Objetivo**: el juego (modo invitado) publicado en AWS con CI/CD por OIDC.

- `infra/bootstrap`, `infra/modules/static-site`, `observability` (presupuesto), `envs/prod`.
- `deploy.yml` (plan → aprobación con environment → apply → subida de web + bundle de contenido → invalidación). La aprobación se pide solo si el plan tiene cambios de infraestructura ([enmienda de ADR-0014](adr/0014-infra-terraform-oidc.md#2026-10-08--deploy-de-contenido-sin-aprobación)).
- Guía [configurar AWS en tu fork](guias/configurar-aws-en-tu-fork.md) probada end-to-end en una cuenta limpia.
- Comentario de CI con el resumen del escenario (RF-CNT-06) y control de `version` (RF-CNT-07).
- **Reemplazar el deploy manual de la beta pública**: la primera beta (2026-09-30) se publicó antes de esta fase, a mano, con una guía de deploy manual (ya eliminada) y el tool que hoy es `tools/deploy-site`. F3 crea todo de cero con Terraform (sin importar nada de la beta), desarma la beta manual, elimina esa guía, deja el tool solo para el job `deploy` y suma lo que quedó pendiente: una `Content-Security-Policy` propia (RNF-10, [issue #44](https://github.com/elissamburu/blueprint-the-game/issues/44)), probada antes de activarla.

La beta ya está publicada en una cuenta **compartida** con otros proyectos, con región principal `us-east-2` ([enmienda de ADR-0014](adr/0014-infra-terraform-oidc.md#enmiendas)). F3 **no importa** sus recursos: `infra/envs/prod` crea todo de cero en `us-east-2` y la beta manual se desarma a mano. Dos cosas quedan fuera de Terraform ([enmienda de ADR-0014](adr/0014-infra-terraform-oidc.md#2026-10-07--certificado-existente-dns-fuera-de-aws-y-logs-públicos)): el **certificado** de ACM de la beta (en `us-east-1`, ya emitido) se reutiliza por ARN, y el **DNS** está en Cloudflare, no en Route 53. Se implementa en este orden; los pasos 3 y 4 son operaciones manuales del mantenedor, no PR:

| Paso | Alcance | RNF | Dependencias nuevas |
|---|---|---|---|
| 1 · `feat(infra)` bootstrap (PR) | `infra/bootstrap` (sin aplicar; lo aplica el mantenedor): bucket de state, proveedor OIDC propio o existente (`create_oidc_provider`), roles `gh-plan`, `gh-apply` y `gh-deploy-content` con `subject_format`, prefijo `name_prefix`, etiqueta `Project` y permissions boundary por etiqueta. Los *origin access control* y las *response headers policies* (sin etiquetas) se pueden crear, pero solo se cambian o borran los IDs de `cloudfront_oac_ids` y `cloudfront_response_headers_policy_ids`, vacías al principio. Job `terraform` en `ci.yml` (`fmt`, `validate` y `terraform test` con provider simulado, sin credenciales). [Guía de forks](guias/configurar-aws-en-tu-fork.md): chequeo del proveedor OIDC, *cost allocation tag*, environments y resguardo del state. | RNF-06, RNF-07, RNF-09 | — (Terraform 1.16.5, provider `aws` 6.67.0) |
| ✅ 2 · `feat(infra)` `envs/prod` y `deploy.yml` (PR) | `infra/modules/static-site` y `observability` (presupuesto `<prefijo>-mensual` filtrado por `user:Project`), `infra/envs/prod` con backend S3 parcial y `use_lockfile`. Crea todo de cero, sin bloques `import`: bucket, distribución, OAC, función, *response headers policy* (los headers de la beta, sin CSP) y presupuesto, con nombres que empiezan con `name_prefix` y la etiqueta `Project`. El certificado existente entra por ARN y el DNS queda afuera. `deploy.yml`: plan → aprobación → apply → aprobación → subida (con `tools/deploy-site`) → invalidación, con el account ID, el ARN del certificado y el mail como *secrets* (logs públicos). El job de plan (environment `prod-plan`, sin restricción de ramas) no corre en PR de forks: `if: github.event_name != 'pull_request' || github.event.pull_request.head.repo.full_name == github.repository` (la segunda parte es la que excluye a los forks; la primera deja correr el plan en `push` a `main`). El primer `apply` espera al paso 3. | RNF-05, RNF-10, RNF-17 | `aws-actions/configure-aws-credentials` (fijada por SHA) |
| 3 · Desarmar la beta manual y primer despliegue | **Antes** de aprobar el primer `apply` de `envs/prod` (mientras espera la aprobación): CloudFront no permite el mismo alias (CNAME) en dos distribuciones, así que la distribución de la beta tiene que dejar de existir antes de que la nueva tome el dominio. Se borran a mano la distribución, la función, el OAC, el bucket y el presupuesto de la beta; **no** el certificado ni su CNAME de validación, que se reutilizan. Después se aprueba el `apply` y se apunta el `CNAME` del sitio en Cloudflare (*DNS only*) a la distribución nueva. El sitio queda caído entre el desarme y el cambio de DNS ([guía de forks, paso 5](guias/configurar-aws-en-tu-fork.md#5-primer-despliegue)). | — | — |
| 4 · Re-aplicar el bootstrap | Con los IDs del OAC y de la *response headers policy* que creó `envs/prod` en `cloudfront_oac_ids` y `cloudfront_response_headers_policy_ids`. Hasta entonces `gh-apply` no puede cambiarlos ni borrarlos (ni los de otros proyectos de la cuenta). | RNF-07 | — |
| 5a · Limpieza del deploy manual (PR) | Se elimina la guía de deploy manual de la beta. El tool pasa a `tools/deploy-site` (scripts `build:site`, `preview:site` y `deploy:site`; variables `SITE_BUCKET` y `SITE_DISTRIBUTION_ID`) y solo acepta las credenciales del entorno del job `deploy`, sin perfil del AWS CLI. Sin cambios de infraestructura. La [guía de forks](guias/configurar-aws-en-tu-fork.md) suma el checklist de verificación en el navegador, el borrado del registro DNS viejo antes del primer `apply` y las credenciales locales para Terraform. | — | — |
| 🚧 5b · CSP propia (2 PR) | *Response headers policy* propia con `Content-Security-Policy` y `frame-ancestors 'none'`, probada antes con `Report-Only` ([#44](https://github.com/elissamburu/blueprint-the-game/issues/44), [ADR-0028](adr/0028-content-security-policy.md)); necesita el paso 4 para poder cambiar la política. **Fase 1 (en curso)**: la política en `tools/deploy-site/cloudfront/content-security-policy.txt`, única fuente que leen Terraform (*custom header* `Content-Security-Policy-Report-Only`) y `pnpm preview:site`; Zod sin JIT en el juego (sin `'unsafe-eval'`); e2e que falla con cualquier violación en el preview. **Fase 2**: aplicarla (`Content-Security-Policy`) después de revisar la consola del sitio publicado. | RNF-10 | — |
| 6 · Guía de forks probada (PR) | La [guía de forks](guias/configurar-aws-en-tu-fork.md) se sigue de punta a punta en una cuenta limpia y se corrige lo que falle; `oidc-debug.yml` entra al repo. | RNF-17 | — |

**DoD**: un fork nuevo, siguiendo solo la guía, queda desplegado; un workflow desde una rama distinta de `main` no puede asumir el rol de `apply`.

## F4 MVP · Cuenta y perfil en la nube
**Estado**: 🚧 en un PR ([ADR-0029](adr/0029-perfil-con-cognito-y-dynamodb-desde-el-navegador.md)). Se adelanta a F4 completo para una demo; no reemplaza su alcance.

**Objetivo**: que un jugador cree una cuenta, ingrese y encuentre su progreso en otro dispositivo, sin backend propio.

- `infra/modules/auth` en `envs/prod`: Cognito User Pool (hosted UI classic en dominio con prefijo, variable `AUTH_DOMAIN_PREFIX`), app client público con PKCE, identity pool solo para autenticados, rol `<prefijo>-player` acotado con `dynamodb:LeadingKeys` y tabla `<prefijo>-profiles`. El bootstrap suma los permisos (se re-aplica antes del merge).
- Web: «Ingresar o crear cuenta», menú de la cuenta (nombre visible, XP, cerrar sesión, «Eliminar mi cuenta»), progreso y partidas en curso en la tabla con `GameHost` sin cambios. Al ingresar: nube vacía → sube el progreso del navegador; si no, usa la nube (sin merge). `oidc-client-ts` y el SDK con `import()`; tokens en `sessionStorage`.
- CSP: `connect-src` con los endpoints exactos de Cognito y DynamoDB de la región; la política pasa a ser un template que leen Terraform y el preview.
- e2e con un login falso que solo existe en `vite build --mode e2e`.
- Ingreso con Google opcional (`GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`): «Continuar con Google» al lado del ingreso con email. Un mismo email por las dos vías son dos cuentas.
- Mails de Cognito por Amazon SES, opcional (`EMAIL_DOMAIN`): desde `no-reply@<dominio>` y en español; la identidad de SES y su DNS se crean a mano.
- RF: RF-AUTH-02, RF-AUTH-03, RF-AUTH-06 y una versión simplificada de RF-AUTH-04 y RF-AUTH-05 (ver consecuencias de ADR-0029).

**DoD**: un invitado juega, crea su cuenta (verificación por email), su progreso sube a la nube, lo ve al ingresar en otro navegador, cambia su nombre visible y elimina su cuenta sin que queden ítems suyos en la tabla ni su usuario en Cognito; sin sesión el juego funciona igual que antes; JS inicial < 250 KB gzip; el e2e de la CSP sigue en 0 violaciones.

**Pendiente para F4 completo**: re-evaluación en el servidor (el cliente hoy puede escribir su propio XP), alias único, vincular la cuenta de Google con la de contraseña del mismo email. Las insignias (con las secretas ocultas hasta ganarlas), la maestría por área, la racha diaria con su comodín semanal y el álbum de servicios (`/album`) ya están en la web. Las fichas del álbum muestran «cuándo conviene» y «cuándo no» para las 91 entradas del catálogo. «Descargar mis datos» (RF-AUTH-07) ya está en el perfil: arma el JSON en el navegador con lo que ya tiene (cuenta, progreso e insignias); con la API de [ADR-0030](adr/0030-api-del-servidor-para-f4.md) la fuente pasa a ser `GET /me/export`, con el mismo formato.

## F4.1 · Rutas de certificación
**Estado**: 🚧 en un PR. Se adelanta de F7 la parte visible de RF-NAV-07 para mostrarla como novedad; el **modo examen** (RF-PLAY-12) sigue en F7.

- `content/certifications.yaml`: exámenes (CLF-C02 y SAA-C03 para empezar), sus dominios tal como figuran en la guía oficial, el enlace a la guía y a su PDF, y la ruta ordenada de escenarios. Campo opcional `certifications` en cada escenario; reglas L023 y C014 ([03](03-modelo-de-escenarios.md)).
- `index.json` con `schemaVersion: 2`: las certificaciones y las etiquetas de cada escenario.
- Página «Rutas» (una tarjeta por certificación con el progreso del jugador) y «Rutas / <examen>» (dominios, guía oficial y la ruta con las mismas tarjetas y bloqueos del listado), y filtro por certificación y dominio en el listado.
- Aviso: práctica de diseño relacionada con los dominios publicados; no es preparación oficial ni hay afiliación con AWS.

**DoD**: `content:validate` pasa y falla con L023 ante un dominio inexistente y con C014 ante un escenario de la ruta sin etiqueta; un invitado abre «Rutas», entra a SAA-C03 y ve la ruta en orden con los niveles no abiertos bloqueados (e2e); axe sin violaciones `critical` ni `serious` en las dos páginas; el JS inicial sigue < 250 KB gzip.

## F4 · Cuentas, progreso y gamificación
**Estado**: ⏸ la parte del servidor queda postergada (decisión del mantenedor, 2026-12-10) hasta que [ADR-0030](adr/0030-api-del-servidor-para-f4.md) se acepte y se respondan sus preguntas abiertas; mientras tanto se avanza con F5. Lo que no necesita servidor ya está hecho (ver «Pendiente para F4 completo» en [F4 MVP](#f4-mvp--cuenta-y-perfil-en-la-nube)).

**Objetivo**: registro, progreso en la nube, insignias.

- `infra/modules/{auth,api,data}`, `services/api`, `packages/api-contract`.
- Registro/login, importación del progreso de invitado, re-evaluación en el servidor, XP/rangos/insignias/rachas/maestría/álbum, borrar y exportar datos.
- Validación pendiente del contenido: detectar **insignias imposibles de cumplir** (p. ej. `complete_count` con más escenarios que los existentes para ese nivel/área, o `area_mastery` / `level_complete` sobre un área o nivel sin escenarios `published`). Hoy C006 solo valida que las áreas existan.

**DoD**: un invitado se registra, importa su progreso y el servidor recalcula el mismo XP; al borrar la cuenta no quedan datos personales.

## F5 · IA en el Studio
**Estado**: 🚧 en curso, antes de cerrar F4 (ver su estado). Salida estructurada y proveedores: [ADR-0031](adr/0031-salida-estructurada-y-proveedores-de-ia.md).

**Objetivo**: generar escenarios con IA en minutos.

- ✅ `packages/ai-generator` (Bedrock + Anthropic): generar, bucle de reparación, revisión crítica.
- ✅ Studio: «Generar con IA» guarda el borrador y pide la segunda opinión, con tokens y costo estimado (RF-STU-10, 11, 12, 16, 17).
- Regeneración parcial (RF-STU-13), creación de PR con `gh` (RF-STU-15).
- Skill de Claude Code `nuevo-escenario` (RF-CNT-08).
- Medir el DoD con una llamada real (< 60 s, grado mal calibrado detectado).

**DoD**: desde un caso de uso en una línea se obtiene en < 60 s un borrador que pasa la validación; la revisión crítica detecta un grado mal calibrado inyectado a propósito.

## F5.1 · Ediciones especiales
**Estado**: 🚧 en curso (pedido del mantenedor, 2026-12-29). No depende de cuentas ni de IA: se hace en paralelo con F5 y F6. Decisión: [ADR-0032](adr/0032-ediciones-especiales.md).

**Objetivo**: aprender con temas del momento, con contenido que siga sirviendo después (RF-NAV-09).

| PR | Alcance |
|---|---|
| 1 · `docs` | ADR-0032, RF-NAV-09, reglas C016 y C017, y esta sección. |
| 2 · `feat(web)` | `content/editions.yaml`, validación, bundle con `schemaVersion: 3`, páginas «Ediciones» y entrada en el menú. |
| 3 · `feat(content)` | Edición ARTEX: 4 escenarios de defensa (100, 200 y dos de 300). |
| 4 · `feat(content)` | Edición Novedades re:Invent 2026: 3 escenarios (100, 200 y 300) y sus servicios nuevos en el catálogo. |

**DoD**: un invitado abre cada edición y ve sus escenarios en orden, con los niveles no abiertos bloqueados (e2e); axe sin violaciones `critical` ni `serious` en las dos páginas; `content:validate` pasa y falla con C017 si la edición nombra una respuesta; el JS inicial sigue < 250 KB gzip.

## F6 · Mobile y accesibilidad
- Interacción por toque con bottom sheet, layout responsive del juego, PWA (instalable, offline para escenarios ya descargados), auditoría WCAG 2.2 AA ([accesibilidad](accesibilidad.md)).
- **Modo texto**: representación alternativa del juego navegable con lector de pantalla y útil con lupa ([ADR-0022](adr/0022-modo-texto.md)).

> La accesibilidad no empieza en F6: cada fase cumple [accesibilidad](accesibilidad.md). F6 agrega el modo texto y la auditoría completa.

**Estado**: 🚧 se empieza por el modo texto, en paralelo con F4 y F5: no depende de cuentas, de IA ni de infraestructura.

| PR | Alcance | RF | Dependencias nuevas |
|---|---|---|---|
| 1 · `docs` | ADR-0022 aceptado con sus precisiones (selector nativo, foco al resultado, sin reproductor de flujo ni modo foco en modo texto), RF-PLAY-19 y este plan. | — | — |
| 2 · `feat(play)` modo texto | Derivación pura del esquema en texto en `packages/diagram` (pasos, casilleros por paso, ubicación y "Otros componentes"); vista de modo texto en `packages/play` como un adaptador más, con el botón "Modo texto" en la barra y la preferencia guardada; e2e que completa el escenario de 200 en modo texto, con axe y sin scroll horizontal a 320 px. | RF-PLAY-19 | — |
| 3 · Layout responsive, toque con bottom sheet y PWA | Se planifican después del modo texto, con diseño previo en Lovable y un ADR para la PWA (caché offline y CSP). | RF-PLAY-05 (mobile) | a definir |
| 4 · Cierre | Auditoría WCAG 2.2 AA, protocolo manual completo y sesión con personas usuarias reales (mantenedor). | — | — |

**DoD**: el escenario de 200 se completa en un teléfono de 390 px sin drag; el mismo escenario se completa en modo texto con NVDA y con Narrador; auditoría sin hallazgos AA abiertos; el [protocolo de pruebas manuales](accesibilidad.md#7-protocolo-de-pruebas) completo (solo teclado, NVDA y Narrador, zoom 400 % y Lupa de Windows, modo de contraste de Windows, movimiento reducido) sin hallazgos abiertos, y al menos una sesión con personas usuarias reales de lector de pantalla y de lupa.

## F7 · Comunidad y calibración
- `catalog-sync.yml`, métricas de calibración, vista de escenarios mal calibrados, escenario destacado, modo examen, imagen compartible de insignias.
- **Rutas de certificación** (RF-NAV-07): las etiquetas, los filtros y las rutas se adelantaron a [F4.1](#f41--rutas-de-certificación). Queda acá combinarlas con el **modo examen** (RF-PLAY-12): una ruta se puede jugar en modo examen. Solo dominios públicos; nunca preguntas reales de examen.

## F8 · Asistente de arquitectura
**Estado**: 📝 propuesta ([ADR-0026](adr/0026-asistente-de-arquitectura-con-ia.md)). **Depende de**: F4 (cuentas) y F5 (`packages/ai-generator`).

**Objetivo**: que un usuario registrado describa su caso de uso en un chat, responda las preguntas sobre sus restricciones y obtenga un diagrama recomendado con el porqué de cada servicio, que además puede exportar como borrador de escenario para curar en el Studio.

- RF: RF-AST-01 a RF-AST-07. RNF: RNF-23 a RNF-27.
- El DoD y el plan de PRs se definen cuando el ADR pase a Aceptado.

---

## Contenido (transversal a las fases)
El contenido se agrega en cualquier fase, por PR, siguiendo [03 · Modelo de escenarios](03-modelo-de-escenarios.md).

- **Escenarios multicuenta y multirregión**: organización de cuentas y políticas a nivel organización ([Organizations](https://docs.aws.amazon.com/organizations/latest/userguide/orgs_introduction.html)), roles entre cuentas ([tutorial de IAM](https://docs.aws.amazon.com/IAM/latest/UserGuide/tutorial_cross-account-with-roles.html)), landing zone gobernada ([Control Tower](https://docs.aws.amazon.com/controltower/latest/userguide/what-is-control-tower.html)) y recursos compartidos entre cuentas ([RAM](https://docs.aws.amazon.com/ram/latest/userguide/what-is.html)); arquitecturas activas en más de una región. Usan el grupo `account` del diagrama.
- **Plantilla de PR «Nuevo escenario»** (✅ hecho el 2026-10-06, RF-CNT-05): [`.github/PULL_REQUEST_TEMPLATE/nuevo-escenario.md`](../.github/PULL_REQUEST_TEMPLATE/nuevo-escenario.md), con la sección «Solo nivel 0» de RF-CNT-09. Cómo usarla: [04 · Convenciones](04-estructura-monorepo.md#4-convenciones).
- **Catálogo** (✅ hecho el 2026-10-05):
  - Agregar **AWS Control Tower** y **AWS Resource Access Manager (RAM)** a `content/catalog/services.yaml` (con `leakPatterns`, categoría, ícono y grupos de confusión con Organizations), como requisito de los escenarios multicuenta.
  - Marcar **AWS App Runner** como `deprecated`: su documentación indica que ya no está abierto a clientes nuevos; los clientes existentes pueden seguir usándolo, pero AWS no planea agregar funciones ([What is AWS App Runner?](https://docs.aws.amazon.com/apprunner/latest/dg/what-is-apprunner.html), [AWS App Runner availability change](https://docs.aws.amazon.com/apprunner/latest/dg/apprunner-availability-change.html)). Hoy aparece solo en `incorrect` (`insurance-docs-assistant`, `kubernetes-api-migration`), así que el cambio da warnings de L010, no errores; revisar sus rationales en el mismo PR.

---

## Fuera de v1 (backlog)
Leaderboards por comunidad (opt-in) · contenido en inglés · casilleros con combinaciones de servicios · Studio hosteado con autenticación y presupuesto · modo taller para meetups (un facilitador proyecta y los equipos responden).

- **Contenido multiidioma**: traducciones por escenario en `locales/<lang>.yaml`, con el idioma original como fuente de verdad y detección de traducciones desactualizadas ([ADR-0023](adr/0023-contenido-multiidioma.md)). En v1 solo se respeta lo que ese ADR pide para no complicar la migración.
- **Modo "diseño libre"**: el jugador escribe un requerimiento, diagrama la arquitectura con el editor del Studio y la IA la analiza y sugiere mejoras contra objetivos explícitos (como en la evaluación de escenarios, [ADR-0007](adr/0007-evaluacion-por-objetivos.md)). Depende del editor visual de F2 (RF-STU-04) y de la IA de F5; requiere su propio ADR (sale del modelo de respuestas cerradas y necesita IA del lado del jugador, no solo del autor). Variante relacionada: el asistente de arquitectura de F8, donde la IA dibuja y el usuario pregunta ([ADR-0026](adr/0026-asistente-de-arquitectura-con-ia.md)); comparten la conversión a objetivos, la validación y `packages/ai-generator`.
