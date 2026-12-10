# Notas del autor · farmacia-asistente-ia

## Intención pedagógica
Escenario de nivel 100 con mirada de **negocio** sobre la IA generativa (AIB-C01 dominios 2 y 3; AIF-C01 dominios 3 y 4). Lo que tiene que quedar:

- **Valor medible desde el piloto.** El registro de invocaciones y las métricas de invocaciones y tokens permiten contar uso y consumo por sucursal (con metadatos por pedido) y decidir con datos si se amplía.
- **IA responsable = barreras + persona en el circuito.** Los temas denegados bloquean consejos médicos y devuelven un mensaje de derivación; el asistente es para el personal, y ante temas médicos decide el farmacéutico (aristas e7/e8 y contexto).
- **Gobierno: "quién, cuándo, con qué y qué respondió".** CloudTrail registra la llamada pero no el contenido; el registro de invocaciones del modelo sí.
- **Responder con los documentos ≠ entrenar un modelo** (mismo concepto que `insurance-docs-assistant`, pero acá el foco no es la arquitectura web sino el gobierno del piloto).

## Diferencias con los escenarios existentes
- `insurance-docs-assistant`: clientes externos, API y autenticación; acá es interno, sin API (la app es un nodo fijo) y con foco en barreras y medición.
- `sensitive-claims-assistant`: nivel 300 con red privada, claves propias y datos de salud; acá no hay datos de salud en los documentos, la restricción es **no dar** consejo médico.

## Decisiones de calibración
- **Casilleros: 4** (L009 de nivel 100: 2–4). La lógica de la app es un nodo `fixed` (Lambda) para no pasarse del rango.
- **Bedrock es la respuesta de dos casilleros** (modelo + base de conocimiento, y barrera). Es intencional: las barreras son una función del mismo servicio. La segunda pista lo sugiere sin nombrarlo.
- **S3 naranja en el registro**: es destino válido del registro de invocaciones (cumple `usage-trace`), pero medir el piloto exige catalogar y consultar con otras herramientas. CloudWatch es el óptimo por Logs Insights y métricas. Es discutible; S3 podría ser verde si se valora la retención larga.
- **CloudTrail rojo con `violates: [usage-trace]`**: `InvokeModel`/`Converse` se registran como eventos de administración con la identidad y el modelo, pero sin el contenido de la pregunta ni la respuesta.
- **Comprehend rojo en la barrera**: tiene detección de datos personales y otras clasificaciones, pero no temas denegados definidos en lenguaje natural sobre la entrada y la salida del modelo.
- **Sin `pay-per-use` en el óptimo de Bedrock**: no verificamos el modelo de precios de la base de conocimiento administrada (ver notas de `insurance-docs-assistant`). El objetivo queda cubierto por S3.

## Fuentes verificadas
- Registro de invocaciones (destinos, `identity.arn`, `requestMetadata`, tokens, Logs Insights): https://docs.aws.amazon.com/bedrock/latest/userguide/model-invocation-logging.html
- Métricas de runtime (Invocations, InputTokenCount, OutputTokenCount): https://docs.aws.amazon.com/bedrock/latest/userguide/monitoring-runtime-metrics.html
- Temas denegados: https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-denied-topics.html
- CloudTrail (InvokeModel/Converse como eventos de administración, sin contenido): https://docs.aws.amazon.com/bedrock/latest/userguide/logging-using-cloudtrail.html

## TODO(verificar)
- [ ] ¿El registro de invocaciones captura también las llamadas al modelo que hace la base de conocimiento **administrada** al generar la respuesta (`AgenticRetrieveStream`), con los `requestMetadata` de la app? Si no, la app tendría que llamar al modelo con `Converse` usando los fragmentos de `Retrieve`, o registrar ella misma pregunta y respuesta.
- [ ] ¿Se puede aplicar una barrera (temas denegados) a la generación de una base de conocimiento administrada? Para bases administradas por el cliente está documentado en `kb-test-config.html` (sección Guardrails); para `AgenticRetrieveStream` hay un ejemplo en el blog de AWS con `policyConfiguration`.
- [ ] Idioma: confirmar que los temas denegados funcionan en español con el nivel de protección elegido.
- [ ] Jugarlo en preview y medir `estimatedMinutes`.
