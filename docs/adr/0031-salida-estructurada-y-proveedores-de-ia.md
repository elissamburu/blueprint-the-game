# 0031 · Salida estructurada y proveedores de IA del Studio

- Estado: Aceptado
- Fecha: 2026-12-10
- Reemplaza parcialmente: de [ADR-0013](0013-scenario-studio-local-con-ia.md), el paso *Generate* del pipeline («salida estructurada forzando una herramienta cuyo `input_schema` es el JSON Schema del escenario») y la forma de hablar con Amazon Bedrock. El resto de ADR-0013 sigue vigente: Studio local en `127.0.0.1`, `packages/ai-generator` detrás de `LlmProvider`, `bedrock` por defecto y `anthropic` como alternativa, *Validate*, *Repair*, *Layout*, *Critique* y la revisión humana obligatoria.

## Contexto

ADR-0013 pide forzar una herramienta (`tool_choice` de tipo `tool`) para que el modelo devuelva un escenario con la forma del schema. Desde entonces cambiaron dos cosas en la API de mensajes de Claude:

- **Los modelos actuales rechazan el uso forzado de herramientas.** Claude Opus 5.5, Claude Sonnet 5.5 y Claude Fable 5.1 y 5.2 responden 400 a `tool_choice` `any` y `tool`. Con `auto` el modelo puede no llamar a la herramienta, y habría que detectarlo y reintentar.
- **Existe la salida estructurada** (`output_config.format` con un JSON Schema): la respuesta es JSON que cumple el schema. Está disponible en la API de Anthropic y en Amazon Bedrock. Tiene límites: no admite schemas recursivos, ni `minimum`/`maximum`, ni `minLength`/`maxLength`, ni restricciones complejas de arrays, y todo objeto tiene que llevar `additionalProperties: false`. Los SDK de TypeScript y Python sacan esas restricciones del schema que mandan y las validan del lado del cliente.

Además, Anthropic publica un cliente para Bedrock (`@anthropic-ai/bedrock-sdk`, clase `AnthropicBedrockMantle`) con la misma API de mensajes que el cliente directo. Con el SDK genérico de AWS (`InvokeModel` o `Converse`) habría dos caminos de código distintos para el mismo pipeline.

## Decisión

1. **Generar, reparar y regenerar con salida estructurada.** Las llamadas de *Generate*, *Repair* y la regeneración parcial (RF-STU-13) usan `output_config.format` de tipo `json_schema`, no una herramienta.
   - El schema sale de `ScenarioSchema` (`z.toJSONSchema`, forma de entrada), con cada campo `service` restringido a un `enum` de ids del catálogo, acotado a las categorías relevantes como pide ADR-0013.
   - Se transforma al subconjunto que acepta la API (`additionalProperties: false` en todo objeto, sin las restricciones no soportadas). Las restricciones que se pierden las siguen controlando Zod y el lint en *Validate*: el schema de la API garantiza la forma, no la validez.
   - Para la regeneración parcial, el schema es el del fragmento (un casillero, una rationale, las pistas o los distractores).
2. **La revisión crítica también usa salida estructurada**, con un schema de observaciones (casillero, tipo de problema, severidad y texto). Sigue sin modificar el escenario.
3. **Proveedores**, detrás de la misma interfaz `LlmProvider`:
   - `bedrock` (por defecto): `AnthropicBedrockMantle` de `@anthropic-ai/bedrock-sdk`, con las credenciales del perfil local de AWS (`AWS_PROFILE`) y la región de `AWS_REGION`.
   - `anthropic`: `Anthropic` de `@anthropic-ai/sdk`, que toma `ANTHROPIC_API_KEY` o la sesión de `ant auth login`.
   - Los dos ejecutan el mismo pedido de mensajes. Lo único que cambia es el cliente y el prefijo del id del modelo en Bedrock (`anthropic.`).
4. **Modelo y parámetros.** Modelo por defecto Claude Opus 5.5 (`claude-opus-5-5`; en Bedrock, `anthropic.claude-opus-5-5`), configurable con `AI_MODEL_ID`. Pensamiento adaptativo (en Opus 5.5 no se puede apagar) y esfuerzo `medium` por defecto (ver la enmienda del 2026-12-12), configurable con `AI_EFFORT`. Calibrar grados contra objetivos es justo donde el modelo flojea (ADR-0013), así que `high` queda como opción para quien prefiera más revisión a cambio de tiempo y costo. Las respuestas se piden en streaming y se usa el mensaje final, porque un escenario completo es largo.
5. **Fallas.** Si la respuesta termina por `refusal` o por `max_tokens`, el Studio muestra el motivo al autor y no entra en el bucle de reparación: reparar sirve para errores de schema o de lint, no para una respuesta cortada o rechazada. Los errores de la API se distinguen por su clase (autenticación, límite de uso, otros) para dar un mensaje útil.
6. **Costo (RF-STU-17).** Cada llamada informa los tokens de entrada y de salida que devuelve la API y un costo **estimado** a partir de una tabla de precios por modelo que se mantiene a mano en `packages/ai-generator`, con la fecha y la fuente de cada precio. Los precios de Bedrock son distintos de los de la API de Anthropic y van por separado; un modelo sin precio en la tabla muestra solo los tokens.
7. **Pruebas.** El pipeline se prueba con un `LlmProvider` falso. Ni CI ni los tests llaman a la API; una prueba manual documentada (`pnpm studio` con credenciales) verifica el DoD de F5.

## Dependencias nuevas

- `@anthropic-ai/sdk` y `@anthropic-ai/bedrock-sdk`, solo en `packages/ai-generator`, que importa únicamente el servidor del Studio. No llegan al bundle de la web ni a la infraestructura pública (RF-STU-18).
- Son los clientes oficiales de los dos proveedores que ya eligió ADR-0013. La alternativa sin dependencias (`fetch` a mano, firmar los pedidos de Bedrock con SigV4) duplicaría el manejo de errores, reintentos, streaming y credenciales que ya resuelven los SDK.

## Alternativas consideradas

- **Herramienta con `tool_choice: auto` y `strict: true`.** Mantiene la idea de ADR-0013, pero el modelo puede no llamar a la herramienta y hay que detectarlo y reintentar. La salida estructurada da la misma garantía de forma sin ese caso.
- **Forzar la herramienta con un modelo anterior** (Claude Opus 5 todavía la acepta). Ata el Studio a un modelo viejo y más caro que Opus 5.5.
- **SDK de AWS (`Converse`) para Bedrock.** Segundo camino de código, con otro formato de mensajes y de schemas, para hacer lo mismo.

## Consecuencias

- El JSON Schema que se manda a la API no es el mismo que el de autocompletado del editor (`scenarioJsonSchema`): hay una transformación que se prueba por separado, y un cambio en `ScenarioSchema` que la rompa falla en los tests de `ai-generator`.
- La primera llamada con un schema nuevo tarda más (la API lo compila y lo guarda 24 horas); el DoD de < 60 s se mide con el schema ya compilado y se anota la primera medición.
- La tabla de precios puede quedar desactualizada; por eso el costo se muestra como estimado y con la fecha del precio.

## Enmienda (2026-12-12): el escenario se genera en dos llamadas

La primera generación real con Claude Opus 5.5 en la API de Anthropic falló antes de empezar: la API rechazó el schema del escenario completo con `400 invalid_request_error` («The compiled grammar is too large»). La API compila cada schema en una gramática y tiene un límite de tamaño que no está publicado como número. Se probó, con pedidos que la API rechaza antes de generar:

- hacer obligatorios los textos y las listas opcionales (cada propiedad opcional duplica parte de la gramática);
- sacar el `enum` de servicios del catálogo;
- reemplazar la unión de tipos de nodo por un solo objeto;
- sacar los campos que completa el Studio (`schemaVersion`, `version`, `status`, `lang`, `authors`, `contributors`), las certificaciones y la paleta.

Ninguna variante entró. Sí entran por separado el escenario sin el diagrama y el diagrama solo. Por eso el punto 1 de la decisión cambia así:

1. ***Generate* en dos llamadas** con el mismo prompt de sistema: primero el **texto** (todo el escenario menos `diagram`) y después el **diagrama**, que recibe el texto ya escrito para usar sus objetivos.
2. **Schemas.** Los textos y listas opcionales pasan a ser obligatorios: el modelo responde `""` o `[]` cuando no corresponden, y el Studio los saca antes de validar. Un texto que admitía `null` pasa a ser solo texto. En el diagrama, cada nodo es un único objeto con los campos de todos los tipos de nodo, y `type` dice cuáles valen; el Studio se queda con los del tipo. El `enum` de servicios sigue en las respuestas, en los incorrectos y en los nodos fijos.
3. ***Repair*** devuelve cada error a la llamada que escribió esa parte: los errores bajo `diagram` a la del diagrama y el resto a la del texto. Una ronda de reparación hace una o dos llamadas.

La prueba manual del 2026-12-12 (nivel 200, tres áreas, `effort: high`) dio un borrador **válido** en 201 s, con 5 llamadas (2 de generación y 3 de reparación en 2 rondas) y un costo estimado de US$ 0,94. El DoD de < 60 s no se cumple con estos parámetros: la llamada del diagrama sola tardó 118 s y escribió 13.500 tokens. Una segunda prueba con el mismo pedido y `effort: medium` dio un borrador **válido** en 136 s, con 3 llamadas (2 de generación y 1 de reparación) y un costo estimado de US$ 0,60. La llamada del diagrama bajó a 74 s y 8.700 tokens, y el borrador mantuvo objetivos, grados y distractores razonables.

**Decisión:** el esfuerzo por defecto pasa a `medium` (cambia el punto 4). Es un tercio más rápido y más barato sin una pérdida de calidad visible en la prueba; `AI_EFFORT=high` sigue disponible. El DoD de < 60 s sigue sin cumplirse: lo que más tiempo lleva es reescribir el diagrama entero en cada reparación y que la caché del prompt de sistema no se reutiliza entre llamadas. Las dos mejoras quedan para otra tarea.
