# 0030 · API del servidor para F4: re-evaluación, alias único y vinculación de cuentas

- Estado: Propuesto
- Fecha: 2026-12-09
- Reemplaza parcialmente: de [ADR-0029](0029-perfil-con-cognito-y-dynamodb-desde-el-navegador.md), las decisiones 3 (permisos del rol `<prefijo>-player`), 4 (la tabla `<prefijo>-profiles` como fuente de verdad), 5 (la web lee y escribe DynamoDB directo) y 6 (al ingresar, «sin merge»), y las consecuencias sobre RF-AUTH-04, RF-AUTH-05 y el mismo email con Google y con contraseña. Vuelve a poner en vigor [ADR-0009](0009-backend-serverless.md) (con los ajustes de abajo) y la re-evaluación en el servidor de [ADR-0010](0010-autenticacion-cognito-e-invitado.md).

## Contexto

El MVP de F4 ([ADR-0029](0029-perfil-con-cognito-y-dynamodb-desde-el-navegador.md)) guarda el perfil en DynamoDB desde el navegador, con credenciales del identity pool y `dynamodb:LeadingKeys`. Sus consecuencias dejan explícito lo que falta para F4 completo ([roadmap](../05-roadmap.md#f4-mvp--cuenta-y-perfil-en-la-nube), «Pendiente para F4 completo»):

- **El cliente puede escribir su propio XP.** Los ítems son del jugador. Con insignias (RF-GAM-02/03), rachas (RF-GAM-05) y, más adelante, perfil público (RF-GAM-08) y ranking (RF-GAM-09), el servidor tiene que ser la fuente de verdad.
- **RF-AUTH-04** pide que, al importar el progreso de invitado, el servidor **recalcule** XP e insignias y no confíe en totales del cliente.
- **RF-AUTH-05** pide un alias público **único**, de 3 a 24 caracteres y sin email visible. Hoy es un nombre visible no único.
- **RF-AUTH-03**: un mismo email con Google y con contraseña son dos usuarios de Cognito distintos (dos `sub`, dos perfiles).
- Una escritura del perfil reemplaza el ítem entero: dos pestañas se pisan.

Lo que ya existe y este ADR aprovecha:

- `game-engine` es puro y ya reconstruye una partida desde la lista de comandos aceptados: `SavedAttempt { scenarioId, version, commands }` y `resumeAttempt` (RF-PLAY-18). Con `scenarioResult` y `applyScenarioResult` el servidor puede recalcular el resultado y el progreso con **las mismas funciones** que el cliente.
- Insignias y rachas todavía no están implementadas en `game-engine` ([ADR-0018](0018-gamificacion-declarativa.md) las define como datos).
- El bootstrap tiene un permissions boundary que, según sus propios comentarios, ya está cerca de los 6.144 caracteres de una managed policy ([cuotas de IAM](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_iam-quotas.html)). Todo rol que crea `gh-apply` lleva ese mismo boundary (`RolesNeedBoundary`).

## Decisión

### 1. Re-evaluación en el servidor

#### 1.1 Arquitectura
Lo que preveía ADR-0009, ahora con la tabla y los permisos del MVP como punto de partida:

- **API Gateway HTTP API** con un **authorizer JWT** de Cognito: `issuer` = `https://cognito-idp.<región>.amazonaws.com/<userPoolId>`, `audience` = el app client `web`. API Gateway valida firma, `iss`, `aud`/`client_id`, `exp`, `nbf` e `iat`, y pasa los claims a la Lambda en `requestContext.authorizer.jwt.claims` ([JWT authorizers](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-jwt-authorizer.html)). La web manda el **access token**. Como la documentación recomienda exigir scopes para no aceptar ID tokens, cada ruta pide el scope `openid`: los access tokens de Cognito lo traen y los ID tokens no tienen `scope`. Un *resource server* con un scope propio queda como mejora (pide más permisos en el bootstrap).
- **Lambda** en Node.js con TypeScript, empaquetada con esbuild. Un handler por grupo de rutas, en `services/api`. Usa [Powertools for AWS Lambda (TypeScript)](https://docs.aws.amazon.com/powertools/typescript/latest/) para logs JSON, métricas y trazas (RNF-13). Runtime: el Node.js LTS soportado más reciente al implementar ([runtimes de Lambda](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtimes.html)).
- **DynamoDB on demand** en una **tabla nueva**, `<prefijo>-game`, single-table, con PITR, protección contra borrado y TTL en `expiresAt`. No se reusa `<prefijo>-profiles`: así el rol del jugador no tiene acceso a la tabla nueva por construcción y la migración (1.6) lee la vieja sin mezclar formatos.
- **Contratos** en `packages/api-contract` (Zod, puro): request y response de cada ruta. Valida el handler (RNF-11) y valida la web al recibir.

#### 1.2 Rutas (v1)

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/me` | Perfil, alias, XP, rango, niveles desbloqueados, insignias, racha, `contentVersion` del servidor. Si el perfil no existe, devuelve 404 y la web ofrece importar (1.5). |
| PUT | `/me/preferences` | Experiencia y áreas de interés (RF-ONB-03). No toca XP. |
| PUT | `/me/alias` | Elegir o cambiar el alias (sección 2). |
| POST | `/attempts` | Registrar una partida **completada**: el servidor la re-ejecuta (1.3). |
| GET / PUT / DELETE | `/me/attempts/{scenarioId}` | Partida en curso (RF-PLAY-18). Se guarda la lista de comandos validada por Zod, sin evaluarla. No otorga nada. |
| POST | `/me/import` | Importar progreso de invitado o del perfil del MVP (1.5 y 1.6). |
| DELETE | `/me` | Borrar cuenta y datos (RF-AUTH-06), incluido el usuario de Cognito (`AdminDeleteUser`). |
| GET | `/me/export` | Exportar los datos (RF-AUTH-07). |

#### 1.3 Qué manda el cliente y cómo recalcula el servidor
El cliente **nunca** manda puntaje, XP, grados ni insignias. `POST /attempts` lleva:

```ts
{
  attemptId: string;      // UUID generado por el cliente al empezar la partida: idempotencia
  scenarioId: string;
  version: number;        // version del escenario jugada (RNF-21)
  commands: Command[];    // los comandos aceptados, en orden (recordCommand), sin selectSlot
  contentVersion: string; // hash del bundle con el que jugó (1.4), informativo
  clientCompletedAt: string; // ISO 8601, solo informativo
}
```

El servidor:

1. Valida el body con Zod: tamaño máximo, cantidad máxima de comandos, ids con formato válido.
2. Busca el escenario en el bundle que trae empaquetado (1.4). Si no existe o no está `published`, responde 404. Si `version` no coincide, responde **409 `outdated`**, que es el mismo caso que `resumeAttempt` ya maneja en el cliente.
3. Crea la sesión con `createSession` y aplica cada comando con `applyCommand`. Si alguno sale `rejected`, responde **422 `invalid`**: el cliente solo guarda comandos aceptados, así que una lista que no se reproduce está adulterada o es de otro motor. Si al final la sesión no está `completed`, también responde 422.
4. Calcula `scenarioResult` y lo aplica al progreso **guardado en el servidor** con `applyScenarioResult`. Rige lo mismo que en el cliente: el XP solo crece, se suma solo la mejora sobre el mejor resultado y nada se pierde.
5. Evalúa las insignias y la racha con funciones nuevas de `game-engine` (PR 2). La fecha del día de la racha sale del **reloj del servidor**, en la zona horaria IANA del perfil, nunca de `clientCompletedAt`.
6. Escribe todo en **una transacción** `TransactWriteItems` ([transacciones de DynamoDB](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html)):
   - `Put ATTEMPT#<attemptId>` con `attribute_not_exists(pk)`, que da la idempotencia;
   - `Update STATS` con una condición sobre el número de revisión (`rev = :leído`), un control optimista que resuelve dos pestañas a la vez;
   - `Put PROGRESS#<scenarioId>` si mejoró, y `Put BADGE#<id>` por cada insignia nueva;
   - `Delete INPROGRESS#<scenarioId>`.

   Si la condición de `ATTEMPT#` falla, el intento ya estaba registrado: se devuelve el resultado guardado. Si falla la de `rev`, se relee y se reintenta.
7. Responde con el resultado, los eventos de RF-GAM-10 (`xpGained`, `rankUp`, `levelUnlocked` y, ahora, `badgeAwarded`) y el progreso nuevo. La web muestra **lo que devuelve el servidor**. Su cálculo local sirve solo para el feedback inmediato de cada casillero (RNF-04), como hoy.

La lógica sigue viviendo **solo en `game-engine`**. `services/api` orquesta: lee el estado, llama al motor y escribe.

#### 1.4 Fijar la versión del contenido
- El bundle de contenido publicado (escenarios `published`, `game-rules.yaml`, `badges.yaml` y áreas) se **empaqueta dentro del zip de la Lambda** en el build, desde el mismo commit que la web. La Lambda lo carga en memoria al arrancar. No lee S3 ni la base.
- El build calcula `contentVersion`: un hash del bundle normalizado, el mismo para la web y para la API. La API lo devuelve en `GET /me` y en cada respuesta.
- El ancla que importa es la `version` de cada escenario (RNF-21). Si el `contentVersion` del cliente difiere pero la `version` del escenario coincide, el servidor evalúa con **sus** `game-rules`. Si la diferencia importa (el XP que devuelve no es el que el cliente previó), la web muestra el del servidor y sugiere recargar.
- Orden de despliegue: primero la API y después el sitio, en el mismo workflow. Una web nueva contra una API vieja recibe 409 en los escenarios cuya `version` subió, y la partida se conserva como en curso.

#### 1.5 Importar el progreso de invitado (RF-AUTH-04) con recálculo
- **Desde el PR 4**, el invitado guarda en `localStorage`, además de `PlayerProgress`, la **lista de comandos de su mejor partida completada** de cada escenario (`SavedAttempt` + `attemptId`). Es poco: una lista de comandos por escenario.
- `POST /me/import` recibe `{ onboarding, attempts: CompletedAttempt[], legacy?: LegacyBest[], source: "guest" | "mvp-profile" }`. Las partidas con comandos pasan una por una por el **mismo camino** que `POST /attempts`, en orden cronológico e idempotentes por `attemptId`: reimportar no suma XP dos veces (lo pide ADR-0010).
- **Progreso heredado sin comandos** (`legacy`): lo jugado antes del PR 4, y todo lo que está en los perfiles del MVP, son mejores resultados sin la partida que los produjo, así que no se pueden reproducir. Se aceptan **una sola vez por cuenta** (`STATS.legacyImportedAt`), acotados: el escenario y su `version` tienen que existir, el `score` no puede superar `scenarioMaxScore` y el XP lo **recalcula el servidor** desde ese puntaje con las reglas vigentes. Se guardan con `verified: false`. Cuentan para el XP, el rango y los desbloqueos, porque el principio de RF-GAM es que nunca se pierde progreso. **No** cuentan para insignias ni para nada público (RF-GAM-08/09). Volver a jugar el escenario los reemplaza por un resultado verificado. Ver la pregunta abierta 3.
- Ahora **hay merge**: importar a una cuenta que ya tiene progreso aplica cada partida con `applyScenarioResult`, que conserva el mejor resultado. Esto reemplaza el «sin merge» de ADR-0029 (decisión 6). El diálogo de RF-AUTH-04 («Importar progreso (N escenarios, X XP)») muestra la estimación local. El resultado final es el que devuelve el servidor, y después la web limpia el `localStorage` del invitado, como pide el criterio de aceptación.

#### 1.6 Migración de los perfiles del MVP (ADR-0029)
Los perfiles del MVP están en `<prefijo>-profiles` con `pk` = identity ID. El servidor identifica al jugador por el `sub` del user pool.

- Al primer `GET /me` con 404, la web llama a `POST /me/import` con `source: "mvp-profile"` y agrega el **ID token** en el body. La Lambda obtiene el identity ID con [`GetId`](https://docs.aws.amazon.com/cognitoidentity/latest/APIReference/API_GetId.html) del identity pool, pasando ese token en `Logins`. Es una API pública que no necesita credenciales. Después lee los ítems `profile` y `attempt#*` de la tabla vieja.
- El `profile` viejo se importa como `legacy` (1.5) y las partidas en curso como `INPROGRESS#`. Su nombre visible pasa a ser **el alias propuesto** (sección 2) si es válido y está libre. Si no, el jugador elige uno.
- Al terminar, la Lambda **borra** los ítems viejos de ese identity ID. Es idempotente: sin ítems viejos, no hace nada.
- **Ventana de migración**: el identity pool y la tabla vieja quedan, sin permisos para el navegador, durante una ventana (pregunta abierta 4). Después, un PR quita el identity pool, el rol `player` y la tabla `<prefijo>-profiles`. Los perfiles que nadie reclamó en la ventana se pierden. Datos personales no hay: solo el identity ID y un nombre visible.

#### 1.7 ¿El rol del jugador conserva escritura en la tabla?
**No.** En el PR que publica la API, la policy del rol `<prefijo>-player` se reduce a nada: ni lectura ni escritura. La web deja de cargar `@aws-sdk/client-dynamodb` y `fromCognitoIdentityPool`. El rol desaparece con el identity pool al cerrar la ventana.

- **A favor**: un solo escritor, con lo que el «el cliente escribe su XP» de ADR-0029 deja de existir en vez de convivir como caché. Menos JS (se van dos clientes del SDK, RNF-03). Menos permisos en el boundary (se van `dynamodb:*Item` y `Query` para el jugador). La CSP pierde `dynamodb` y `cognito-identity`.
- **En contra**: cada lectura del perfil pasa por la API, con más latencia y más costo por request que un `GetItem` directo, y la partida en curso se guarda por la API (con *debounce* en la web, para no mandar un request por comando). Mantener al jugador con lectura directa como caché no ahorra nada que valga la complejidad de dos caminos de lectura.

#### 1.8 Modelo de la tabla `<prefijo>-game`

| PK | SK | Atributos |
|---|---|---|
| `USER#<sub>` | `PROFILE` | alias (como lo escribió), aliasKey, experience, interests, timeZone, createdAt |
| `USER#<sub>` | `STATS` | xp, rev, streak, streakFreezeAvailable, lastPlayedOn, legacyImportedAt, unlocked |
| `USER#<sub>` | `PROGRESS#<scenarioId>` | el `BestResult` de `game-engine` + verified |
| `USER#<sub>` | `BADGE#<badgeId>` | awardedAt, attemptId |
| `USER#<sub>` | `ATTEMPT#<attemptId>` | scenarioId, version, result, createdAt; `expiresAt` (TTL) salvo la partida del mejor resultado |
| `USER#<sub>` | `INPROGRESS#<scenarioId>` | version, commands, updatedAt |
| `ALIAS#<aliasKey>` | `ALIAS` | sub (o ausente si está en cuarentena), expiresAt |

Las métricas anónimas de calibración (`SCN#…` en ADR-0009) quedan fuera de este ADR.

### 2. Alias público único (RF-AUTH-05)

- **Formato** (lo valida `api-contract`, igual en la web y en la API): de 3 a 24 caracteres después de normalizar a NFC. Se permiten letras Unicode (`\p{L}`), dígitos, `_`, `-` y `.`. Empieza y termina con letra o dígito, y no lleva dos signos seguidos. Sin `@` ni espacios: no puede ser un email.
- **Clave de unicidad (`aliasKey`)**: NFKD, sin marcas diacríticas (`\p{M}`), en minúsculas y con `.`, `-` y `_` unificados. Así `José.Pérez`, `jose-perez` y `JOSE_PEREZ` chocan. El alias se muestra como lo escribió el jugador.
- **Palabras reservadas**: una lista en `packages/api-contract` (por ejemplo `admin`, `administrador`, `soporte`, `moderador`, `staff`, `blueprint`, `aws`, `amazon`, `root`, `system`, `invitado`, `anonimo`, `null`, `undefined`), que se compara contra la `aliasKey`. Ampliarla es un PR de código. El filtro de palabras ofensivas queda abierto (pregunta 6).
- **Unicidad, solo en el servidor**: `PUT /me/alias` hace una `TransactWriteItems` con:
  - `Put ALIAS#<nuevaKey>` con la condición `attribute_not_exists(pk) OR sub = :yo OR expiresAt < :ahora`;
  - `Update PROFILE` con la condición `aliasKey = :anterior` (o sin alias);
  - si había alias, un `Update ALIAS#<anteriorKey>` que lo pone en cuarentena: `expiresAt` = ahora + N días, con la condición `sub = :yo`.

  Si alguna condición falla, la transacción entera falla ([condiciones en transacciones](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html)) y la API responde 409 `alias-taken`. Es el patrón de [restricciones únicas con transacciones](https://aws.amazon.com/blogs/database/simulating-amazon-dynamodb-unique-constraints-using-transactions/). Nadie más que la Lambda escribe ítems `ALIAS#`.
- **Cuarentena**: un alias liberado queda reservado N días (pregunta 5; propuesta: 30) para que nadie se haga pasar por su dueño anterior. Durante la cuarentena, el dueño anterior lo puede recuperar (la condición `sub = :yo`). El TTL de DynamoDB borra el ítem más tarde, y como ese borrado no es inmediato ([TTL](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/TTL.html)), la condición mira `expiresAt` y no la existencia del ítem.
- **Cambio de alias**: como mucho uno cada 7 días (`PROFILE.aliasChangedAt`), con throttling por ruta además (sección 4).
- **Borrar la cuenta**: el `ALIAS#` queda en cuarentena **sin `sub`** (no guarda nada del jugador) y se borra solo con el TTL.
- **Cuándo se elige**: después de registrarse, la web pide el alias y sugiere uno a partir del nombre visible o del mapeo de Google. No bloquea el juego: hasta elegirlo, el perfil no tiene alias. Ninguna función pública de F4 lo necesita (RF-GAM-08 es F7).

### 3. Vincular Google con la cuenta de contraseña del mismo email (RF-AUTH-03)

- **Trigger Lambda *pre sign-up*** en el user pool. Cognito lo invoca en el registro propio y en el **primer** ingreso con un IdP externo, antes de crear el usuario ([pre sign-up](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-lambda-pre-sign-up.html)). Lo implementa `services/api` (handler `auth-pre-sign-up`) y lo crea `infra/modules/auth`.
- **Primer ingreso con Google** (`triggerSource = PreSignUp_ExternalProvider`):
  1. Si el `email_verified` mapeado de Google no es verdadero, no se vincula nada.
  2. `ListUsers` con el filtro `email = "<email>"` busca un **usuario propio** (sin `identities`) en estado `CONFIRMED` y con `email_verified = true`.
  3. Si existe, `AdminLinkProviderForUser` lo vincula: `DestinationUser` = el usuario propio (`ProviderName = Cognito`) y `SourceUser` = `Google`, con `ProviderAttributeName = Cognito_Subject` y el id de Google, que se toma del `userName` `Google_<id>`. Desde ahí, ingresar con Google entra al usuario propio, con su `sub` ([vincular usuarios federados](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-identity-federation-consolidate-users.html), [AdminLinkProviderForUser](https://docs.aws.amazon.com/cognito-user-identity-pools/latest/APIReference/API_AdminLinkProviderForUser.html)).
  4. Si no existe, Cognito crea el usuario de Google como hasta ahora.
  - TODO(verificar): qué ve el jugador en ese **primer** ingreso cuando el trigger vincula. Hay reportes de la comunidad de que ese primer intento termina con error y el segundo ya entra vinculado, pero la documentación oficial no lo dice. Hay que probarlo en una cuenta de prueba antes de aceptar este punto; si pasa, la web reintenta el login una vez.
  - TODO(verificar): que `userAttributes.email_verified` llegue al trigger con el valor mapeado desde Google y en qué formato.
- **Registro con contraseña de un email que ya es de un usuario de Google** (`PreSignUp_SignUp`): Cognito no puede vincular al revés con un usuario que todavía no existe. Se **rechaza** el registro con el mensaje «Ya hay una cuenta con este email: ingresá con Google». Trade-off: revela que el email tiene cuenta, algo que `prevent_user_existence_errors` evita en el login. TODO(verificar): si el registro con email ya revela hoy un email existente (`UsernameExistsException`), en cuyo caso el mensaje no agrega exposición. Ver la pregunta abierta 7.
- **Cuentas duplicadas que ya existen**, creadas antes del trigger: la documentación dice que, para vincular un usuario federado que ya ingresó, primero hay que **borrar su perfil**. Así que no se vinculan solas. Se ofrece un flujo explícito, en un PR aparte y opcional: con la sesión de contraseña abierta, «Vincular mi cuenta de Google» pide ingresar con Google y la API recibe los dos tokens. El servidor importa el progreso del usuario de Google al propio por el camino de 1.5 (con merge e idempotente), borra el usuario de Google (`AdminDeleteUser`) y sus ítems, y después llama a `AdminLinkProviderForUser`. El alias que se queda es el de la cuenta propia; el del usuario de Google pasa a cuarentena.
- Límites documentados: hasta cinco identidades federadas por usuario, y la vinculación solo con IdPs en los que la aplicación confía.
- Alternativa evaluada: el trigger nuevo de *inbound federation* corre en cada ingreso federado y también puede vincular ([anuncio](https://aws.amazon.com/about-aws/whats-new/2026/01/amazon-cognito-inbound-federation-lambda-trigger/), [blog de seguridad de AWS](https://aws.amazon.com/blogs/security/customize-federated-sign-in-with-new-amazon-cognito-lambda-trigger/)). TODO(verificar): si cubre el proveedor social `Google` o solo IdPs SAML y OIDC. Se elige pre sign-up porque la guía de Cognito lo documenta para este caso.

### 4. Infraestructura y seguridad

#### 4.1 Módulos
- **`infra/modules/data`**: la tabla `<prefijo>-game`.
- **`infra/modules/api`**:
  - la HTTP API, el stage `$default` con *auto deploy*, el authorizer JWT, las rutas y la integración Lambda *proxy*;
  - las funciones `<prefijo>-api-*`, sus roles `<prefijo>-api-*` y sus log groups `/aws/lambda/<prefijo>-api-*`, con retención de 14 días (RNF-13);
  - las alarmas;
  - CORS: solo el origen del sitio y `http://localhost:5173`, con los métodos de la tabla y los headers `authorization` y `content-type`.
- **`infra/modules/auth`**:
  - la función `<prefijo>-auth-pre-sign-up` con su rol;
  - el `lambda_config` del user pool;
  - el permiso de invocación para `cognito-idp.amazonaws.com`, con `SourceArn` = el user pool;
  - la policy del rol `player` vacía (1.7).

  Para evitar un ciclo en Terraform (el pool referencia la función y la policy de la función referencia el pool), el ARN de la función se arma como string desde su nombre, igual que el ARN del boundary.
- El código llega al zip en el build del workflow, antes de `plan`, y `apply` lo publica. Un cambio de contenido también exige `apply`, porque el bundle va dentro de la Lambda (pregunta abierta 2).

#### 4.2 Permisos de los roles de ejecución
Todos llevan el boundary (`RolesNeedBoundary`):

- **API**: `dynamodb:GetItem`, `PutItem`, `UpdateItem`, `DeleteItem`, `Query` y `ConditionCheckItem` sobre `<prefijo>-game`. TODO(verificar): las acciones IAM que autorizan `TransactWriteItems` y `TransactGetItems`, según la [Service Authorization Reference de DynamoDB](https://docs.aws.amazon.com/service-authorization/latest/reference/list_amazondynamodb.html). Además:
  - durante la ventana de 1.6, `GetItem`, `Query` y `DeleteItem` sobre `<prefijo>-profiles`;
  - `cognito-idp:AdminDeleteUser` sobre el user pool (`GetId` es pública y no necesita permisos);
  - `logs:CreateLogStream` y `logs:PutLogEvents` sobre sus log groups, y `xray:PutTraceSegments` y `xray:PutTelemetryRecords`, que no admiten recurso.
- **Trigger**: `cognito-idp:ListUsers` y `cognito-idp:AdminLinkProviderForUser` sobre el user pool, y los mismos permisos de logs y X-Ray.

#### 4.3 Bootstrap y permissions boundary
Lo que `gh-apply` necesitaría, siempre con el prefijo y la etiqueta `Project` donde el servicio lo admita:

- **Lambda**: crear, leer, actualizar y borrar funciones `function:<prefijo>-*`, `AddPermission` y `RemovePermission`, tags y concurrencia. TODO(verificar): soporte de `aws:RequestTag` y `aws:ResourceTag` en cada acción, en la [Service Authorization Reference de Lambda](https://docs.aws.amazon.com/service-authorization/latest/reference/list_awslambda.html).
- **API Gateway**: `apigateway:GET`, `POST`, `PATCH`, `PUT` y `DELETE` sobre `arn:<partición>:apigateway:<región>::/apis` y `/apis/*`, y sobre `/tags/*`. Los ARN de las HTTP API llevan un ID generado, no un nombre ([tags e IAM en API Gateway](https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-tagging-iam-policy.html)). TODO(verificar): si las HTTP API admiten `aws:ResourceTag` y `aws:RequestTag` para acotarlas por la etiqueta `Project`. Si no, `gh-apply` podría cambiar cualquier HTTP API de la región, un riesgo a aceptar o a mitigar como se hace con los OAC de CloudFront (por ID, en variables).
- **CloudWatch Logs**: crear, borrar, etiquetar y poner retención a `log-group:/aws/lambda/<prefijo>-*`; `logs:DescribeLogGroups` (sin recurso). **CloudWatch**: `PutMetricAlarm`, `DeleteAlarms` y lectura sobre `alarm:<prefijo>-*`.
- **IAM**: `iam:PassRole` de `<prefijo>-api-*` y `<prefijo>-auth-pre-sign-up` con `iam:PassedToService = lambda.amazonaws.com`. TODO(verificar): esa condición falló en runtime con el rol `player` (ADR-0029); hay que probarla con `simulate-principal-policy`.
- **El boundary no entra.** Sumar Lambda, API Gateway, Logs, CloudWatch, X-Ray y los permisos de datos de los roles nuevos pasa de los 6.144 caracteres. Se propone **separar el boundary en dos**:
  - `<prefijo>-gh-boundary` (plano de control), para los tres roles de GitHub, como hoy pero sin las acciones de datos;
  - `<prefijo>-workload-boundary` (plano de datos), para todos los roles que crea `gh-apply` (`player`, `api-*`, `auth-pre-sign-up`). Solo tiene acciones de datos (`dynamodb:*Item`, `Query`, `ConditionCheckItem`, logs, X-Ray y las acciones de usuarios de Cognito del trigger y de la API) y **ninguna de IAM**.

  `RolesCreate` y `RolesNeedBoundary` pasan a exigir `iam:PermissionsBoundary` = el workload boundary para los roles que crea `gh-apply`. Así ninguno puede escalar, porque su techo no tiene IAM, y el boundary de GitHub recupera lugar. Las acciones de Cognito sobre usuarios (`ListUsers`, `AdminLinkProviderForUser`, `AdminDeleteUser`) quedan **solo** en el workload boundary: los roles de GitHub siguen sin poder leer usuarios. Es un cambio de diseño del bootstrap: pregunta abierta 1.
- La policy de `gh-apply` suma una managed policy propia (`apply_api_policy`), como se hizo con `apply_auth_policy`, para no pasar los 10.240 caracteres de las inline policies de un rol ([cuotas de IAM](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_iam-quotas.html)).
- **El bootstrap lo re-aplica una persona** antes del merge del PR de infraestructura (CLAUDE.md: `apply` solo en `infra/bootstrap` y solo a mano). `tests/bootstrap.tftest.hcl` suma los casos nuevos, incluido el largo de cada policy.

#### 4.4 CSP
- `connect-src` suma **exactamente** el host de la API. Sin dominio propio, es el endpoint por defecto `https://<api-id>.execute-api.<región>.amazonaws.com` ([`DisableExecuteApiEndpoint` de `AWS::ApiGatewayV2::Api`](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/aws-resource-apigatewayv2-api.html#cfn-apigatewayv2-api-disableexecuteapiendpoint)), que Terraform pasa al template como `${api_domain}`, igual que `${auth_domain}`.
- Cuando la web deja de hablar con DynamoDB y con el identity pool (PR 7), salen `https://dynamodb.<región>.amazonaws.com` y `https://cognito-identity.<región>.amazonaws.com`. Queda `cognito-idp`, que `oidc-client-ts` usa para el discovery y las claves del issuer. `DeleteUser` desde el navegador deja de usarse (lo hace `DELETE /me`), pero TODO(verificar) que ninguna otra llamada directa a `cognito-idp` siga en la web.
- Sigue valiendo el límite de 1.783 caracteres del header en CloudFront, que ya chequea `static-site`. El e2e de la CSP sigue en 0 violaciones.
- Alternativa: servir la API bajo `/api/*` del mismo CloudFront, con lo que `connect-src 'self'` alcanza y no hace falta CORS. Se descarta por ahora: requiere un comportamiento nuevo, una política de origen que reenvíe `Authorization` y más permisos de CloudFront.

#### 4.5 Throttling y límites (RNF-11)
- **Throttling del stage** (límite por defecto de todas las rutas) y **por ruta**, con `rate` y `burst` bajos: `POST /me/import` y `PUT /me/alias` muy bajos, `POST /attempts` y las partidas en curso más altos ([throttling de HTTP API](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-throttling.html)). Los valores son variables de Terraform.
- Las HTTP API no tienen API keys, límites por cliente ni AWS WAF ([elegir entre REST y HTTP API](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-vs-rest.html)). Los límites por jugador los aplica la Lambda con lo que ya guarda: idempotencia por `attemptId`, importar con heredado una vez por cuenta y un cambio de alias cada 7 días.
- **Concurrencia reservada** baja por función, como techo de costo ([concurrencia de Lambda](https://docs.aws.amazon.com/lambda/latest/dg/configuration-concurrency.html)). TODO(verificar): que la cuota de concurrencia de la cuenta compartida lo permita. Si no alcanza, se omite y el throttling del stage es el techo.
- Validación Zod de cada body y límite de tamaño (comandos por partida, partidas por importación).

#### 4.6 Costo con poco tráfico
Todo es pago por uso, sin costo fijo por hora (RNF-05):

- API Gateway por request ([precios](https://aws.amazon.com/api-gateway/pricing/));
- Lambda por request y por duración ([precios](https://aws.amazon.com/lambda/pricing/));
- DynamoDB on demand por lectura y escritura, más almacenamiento y PITR ([precios](https://aws.amazon.com/dynamodb/pricing/));
- CloudWatch Logs por ingesta y almacenamiento, acotados por la retención de 14 días ([precios](https://aws.amazon.com/cloudwatch/pricing/));
- X-Ray por traza ([precios](https://aws.amazon.com/xray/pricing/)).

Las transacciones de DynamoDB consumen más capacidad que las escrituras simples ([transacciones, capacidad](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html)), pero una partida completada es una transacción. El presupuesto de AWS Budgets que ya existe sigue siendo la alarma de costo. Los montos los calcula el mantenedor con la calculadora oficial: este ADR no fija precios.

#### 4.7 Observabilidad
- Powertools `Logger` en JSON, con el `requestId` y un hash del `sub`. Nunca tokens, email, alias ni el body de la partida.
- `Metrics` (EMF): partidas registradas, escenarios completados, partidas rechazadas por `invalid` y `outdated`, importaciones, conflictos de alias y vinculaciones.
- `Tracer` con X-Ray activo.
- Alarmas: 5xx de la API, errores y throttles de las Lambdas, y errores del trigger (un trigger roto bloquea el registro y el ingreso). El destino de las alarmas (SNS a un email, como el presupuesto) es la pregunta abierta 8.
- Access logs del stage en CloudWatch Logs con retención de 14 días. TODO(verificar) qué permisos de Logs pide API Gateway para escribirlos en una HTTP API.

## Alternativas consideradas
- **Seguir escribiendo desde el navegador con *condition expressions***, por ejemplo XP solo creciente o `rev` optimista. Resuelve las pestañas que se pisan, pero no la confianza: el jugador sigue pudiendo escribir cualquier valor que cumpla la condición. Las condiciones no pueden re-ejecutar el motor. RF-AUTH-04 pide expresamente el recálculo en el servidor.
- **AWS AppSync (GraphQL)**: admite Cognito user pools como autorización y resolvers con Lambda, pero suma un esquema GraphQL, resolvers y un cliente para una API de ocho rutas. Ya se descartó en ADR-0009 por lo mismo.
- **Lambda function URLs**: más baratas y sin API Gateway, pero solo admiten `AWS_IAM` o `NONE` como autenticación ([FunctionUrlConfig](https://docs.aws.amazon.com/lambda/latest/api/API_FunctionUrlConfig.html)). Con `NONE`, la Lambda tendría que validar el JWT a mano y no habría throttling por ruta. Con `AWS_IAM`, el navegador seguiría necesitando credenciales del identity pool. Las dos opciones contradicen RNF-11.
- **AWS Step Functions**: no hace falta. Cada operación es corta y síncrona (re-ejecutar una partida, una transacción), y la importación es un bucle acotado dentro de un request. Si la importación creciera, la solución es paginarla, no orquestarla.
- **Leer el bundle de contenido desde S3** (lo que decía ADR-0009) en vez de empaquetarlo: permite publicar contenido sin tocar la Lambda, pero suma permisos de S3 al rol, un caché por versión y la posibilidad de que motor y contenido no sean del mismo commit. Puede volver si publicar contenido con `apply` resulta incómodo (pregunta 2).
- **Reusar la tabla `<prefijo>-profiles`**: evita una tabla, pero mezcla el `pk` por identity ID con el `pk` por `sub` y obliga a quitar permisos del jugador ítem por ítem.
- **Vincular cuentas con el trigger de *inbound federation***: ver la sección 3.

## Consecuencias
- El servidor es la fuente de verdad de XP, mejores resultados, insignias y rachas. El cliente no puede subir su XP, salvo el progreso heredado `verified: false`, que tiene un tope y se acepta una sola vez.
- `game-engine` suma insignias y rachas, con la cobertura de 90 % y ahora con dos consumidores (web y API). Un cambio de reglas se despliega en la API y en la web desde el mismo commit.
- La web pierde dos clientes del SDK y el identity pool, y suma `fetch` a la API con los contratos de `api-contract`. Sin sesión, nada cambia.
- Aparecen un servicio nuevo (`services/api`), su build, sus logs y sus alarmas, y el bootstrap crece y se reorganiza (dos boundaries). Hay que volver a aplicarlo a mano.
- Publicar contenido pasa a requerir `apply`, porque el bundle va en la Lambda.
- Los perfiles del MVP que no se reclamen en la ventana de migración se pierden.
- Al aceptarse este ADR, se actualiza el estado de ADR-0029 («Reemplazado en parte por 0030») y el índice. El RF-AUTH-05 simplificado del roadmap deja de aplicar.

## Plan de PRs
Un PR por alcance, en este orden:

1. **`docs`**: este ADR (Propuesto → Aceptado tras las preguntas abiertas).
2. **`feat(game-engine)`**: evaluación de insignias (los seis tipos de ADR-0018) y rachas con comodín, puras y con tests (≥ 90 %).
3. **`feat(api-contract)`**: contratos Zod de las rutas, alias (formato, `aliasKey`, reservadas) y `contentVersion` del bundle.
4. **`feat(web)`**: guardar la lista de comandos de la mejor partida completada del invitado (base de 1.5), sin cambios visibles.
5. **`feat(bootstrap)`**: los dos boundaries, `apply_api_policy` y el `PassRole` de las Lambdas, con los tests. **Lo re-aplica una persona antes del merge.**
6. **`feat(api)`**: `services/api` (handlers, Powertools, tests contra DynamoDB Local o *mocks* del cliente) y `infra/modules/{data,api}` en `envs/prod`, con throttling y alarmas. La web todavía no lo usa.
7. **`feat(web)`**: la web usa la API (perfil, partidas, importación con merge, migración del MVP, alias). La policy del rol `player` queda vacía y la CSP se ajusta (suma la API; se van DynamoDB y `cognito-identity`).
8. **`feat(auth)`**: trigger *pre sign-up* de vinculación, después de probar en una cuenta de prueba los TODO de la sección 3.
9. **`feat(web)`**: «Exportar mis datos» (RF-AUTH-07), con `GET /me/export`.
10. *(Opcional)* **`feat(auth)`**: vincular cuentas duplicadas existentes (sección 3).
11. **`chore(infra)`**, al cerrar la ventana: quitar identity pool, rol `player` y tabla `<prefijo>-profiles`, y los permisos que ya no hacen falta.

## Preguntas abiertas para el mantenedor
1. **Boundary**: ¿aceptás separar `<prefijo>-gh-boundary` (plano de control) de un `<prefijo>-workload-boundary` (plano de datos, sin IAM) para los roles que crea `gh-apply`? Es la única forma que veo de que entre en 6.144 caracteres sin wildcards de servicio.
2. **Publicar contenido**: ¿bundle dentro de la Lambda (publicar contenido = `apply`) o en S3 con un rol `gh-deploy-content` que también pueda leerlo y la Lambda que lo cachee por versión?
3. **Progreso heredado sin comandos**: ¿aceptarlo con tope y `verified: false` (cuenta XP y desbloqueos, no insignias ni nada público), o solo desbloqueos con XP 0 hasta volver a jugar (contradice «nunca se pierde XP»)?
4. **Ventana de migración** del MVP: ¿cuánto tiempo (propuesta: 90 días) antes de borrar el identity pool y `<prefijo>-profiles`?
5. **Cuarentena del alias** liberado: ¿30 días? ¿Un cambio cada 7 días?
6. **Alias ofensivos**: ¿alcanza con las reservadas y un reporte manual, o hace falta una lista de palabras bloqueadas desde el inicio?
7. **Registro con contraseña de un email que ya es de Google**: ¿rechazar con «ingresá con Google» (revela que existe) o permitir las dos cuentas y ofrecer después la vinculación explícita?
8. **Alarmas**: ¿un tópico SNS con el mismo email del presupuesto (suma permisos de SNS al bootstrap) o solo alarmas visibles en la consola al principio?
9. **Dominio de la API**: ¿el endpoint `execute-api` por defecto o un `api.<dominio>` propio, con certificado regional de ACM y DNS a mano como el del sitio?
10. **Zona horaria de la racha**: ¿la del navegador, guardada en el perfil y editable, o UTC para todos?
