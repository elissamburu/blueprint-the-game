<!-- Archivo generado por pnpm content:gen a partir de scenario.yaml. No se edita a mano. -->

# Un asistente de procedimientos para la mesa de ayuda de una cadena de farmacias

> ⚠️ **Spoilers:** esta ficha contiene las respuestas del escenario. Si lo querés jugar, no sigas leyendo.

El personal pregunta cómo resolver trámites internos; el asistente responde con los manuales, nunca da consejos médicos y deja registro de cada consulta.

| Campo | Valor |
|---|---|
| Id | `farmacia-asistente-ia` |
| Versión | 1 |
| Estado | beta |
| Nivel | 100 |
| Áreas | `ml` |
| Duración estimada | 6 min |
| Autores | @elissamburu |
| Paleta | auto |

## Contexto

Una **cadena de farmacias** con 120 sucursales tiene una **mesa de ayuda interna** que recibe
todo el día preguntas del personal: cómo anular una venta con obra social, qué hacer si
llega un pedido incompleto, cómo registrar una devolución. Las respuestas están en unos
**300 documentos de procedimientos** que el área de calidad actualiza seguido.

La dirección quiere probar un **asistente de IA generativa** para la mesa de ayuda, con tres
condiciones:

- **Valor medible**: un piloto en 10 sucursales, con datos de uso por sucursal para decidir
  si vale la pena ampliarlo.
- **IA responsable**: el asistente es para el **personal**, no para los clientes. Nunca puede
  dar indicaciones médicas, de dosis ni de medicamentos: esas preguntas se bloquean y se
  derivan a un **farmacéutico**, que es quien decide.
- **Gobierno**: auditoría tiene que poder ver **quién** consultó, **cuándo**, con **qué
  modelo**, **qué preguntó** y **qué le respondió** el asistente.

La app interna de la mesa de ayuda ya existe. La empresa no tiene científicos de datos.

## Objetivos

| Id | Tipo | Categoría | Objetivo |
|---|---|---|---|
| `grounded-procedures` | Restricción | compliance | El asistente responde solo con los procedimientos internos vigentes de la cadena. |
| `no-medical-advice` | Restricción | compliance | Nunca da indicaciones médicas, de dosis ni de medicamentos: esas preguntas se bloquean y se derivan a un farmacéutico. |
| `usage-trace` | Restricción | compliance | Queda registrado quién consultó, cuándo, con qué modelo, qué preguntó y qué respondió el asistente. |
| `no-own-models` | Restricción | team | Sin entrenar, ajustar ni hospedar modelos propios: no hay científicos de datos. |
| `measure-value` | Meta | operations | Medir el uso y el consumo por sucursal durante el piloto para decidir con datos si se amplía. |
| `pay-per-use` | Meta | cost | En el piloto, pagar por uso y sin compromisos de capacidad. |

## Diagrama con las respuestas óptimas

Los casilleros tienen borde punteado.

```mermaid
flowchart LR
  n_quality(["Área de calidad"])
  n_staff(["Personal de mesa de ayuda"])
  subgraph g_cloud["Nube"]
    n_helpdesk_app["AWS Lambda"]
    n_docs_store["Amazon S3"]
    n_assistant["Amazon Bedrock"]
    n_safety_filter["Amazon Bedrock"]
    n_usage_log["Amazon CloudWatch"]
  end
  n_quality ==>|"1. Publica procedimientos vigentes"| n_docs_store
  n_docs_store -.->|"2. Sincronización programada"| n_assistant
  n_staff -->|"3. Pregunta por un trámite"| n_helpdesk_app
  n_helpdesk_app -->|"4. Consulta con empleado y sucursal"| n_assistant
  n_assistant --o|"5. Evalúa pregunta y respuesta"| n_safety_filter
  n_assistant -.->|"6. Registra la invocación"| n_usage_log
  n_assistant -->|"7. Respuesta o derivación"| n_helpdesk_app
  n_helpdesk_app -->|"8. Muestra la respuesta"| n_staff
  classDef slot stroke-dasharray: 6 4,stroke-width:2px
  class n_docs_store,n_assistant,n_safety_filter,n_usage_log slot
```

## Respuestas

### Casillero `docs-store`

> Repositorio durable donde calidad publica los documentos de procedimientos y desde donde se sincronizan con el asistente.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon S3 (`s3`) | 🟢 Óptimo | `grounded-procedures`, `pay-per-use` | Almacenamiento de objetos durable que cobra por lo guardado. Es uno de los conectores nativos de la base de conocimiento administrada, que lo sincroniza con una frecuencia programada: cuando calidad reemplaza o borra un procedimiento, el asistente pasa a responder con la versión vigente. | [1](https://docs.aws.amazon.com/bedrock/latest/userguide/kb-managed-create.html) [2](https://docs.aws.amazon.com/bedrock/latest/userguide/kb-managed-sync.html) |
| Amazon EFS (`efs`) | 🔴 Incorrecto | — | Es un sistema de archivos que se monta desde cómputo. No es un conector de la base de conocimiento: habría que copiar los documentos con código propio. |  |
| Amazon EBS (`ebs`) | 🔴 Incorrecto | — | Es un disco en bloque conectado a una instancia: requiere un servidor y la base de conocimiento no lo puede leer como fuente. |  |
| Amazon DynamoDB (`dynamodb`) | 🔴 Incorrecto | — | Es una base clave-valor con ítems de hasta 400 KB: no está pensada para guardar documentos ni es una fuente de la base de conocimiento. |  |

Pistas:

1. Buscá almacenamiento de objetos, no de archivos ni de bloques.
2. Tiene que ser una fuente que el asistente sepa leer y sincronizar solo.

### Casillero `assistant`

> Servicio administrado de modelos fundacionales que recupera los procedimientos relevantes y redacta la respuesta con ellos.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Bedrock (`bedrock`) | 🟢 Óptimo | `grounded-procedures`, `no-own-models` | Da acceso a modelos fundacionales ya entrenados, consumidos como servicio. Su base de conocimiento administrada se ocupa de la ingesta, los embeddings y la recuperación: el modelo responde con los fragmentos de los procedimientos, sin entrenar ni ajustar nada cuando cambian. | [1](https://docs.aws.amazon.com/bedrock/latest/userguide/what-is-bedrock.html) [2](https://docs.aws.amazon.com/bedrock/latest/userguide/kb-build-managed.html) |
| Amazon SageMaker AI (`sagemaker-ai`) | 🔴 Incorrecto | viola `no-own-models` | Sirve para entrenar, ajustar y hospedar modelos propios en endpoints: justo lo que la empresa no puede hacer sin científicos de datos. |  |
| Amazon Comprehend (`comprehend`) | 🔴 Incorrecto | — | Analiza texto (entidades, frases clave, sentimiento), pero no redacta respuestas ni busca en una colección de documentos. |  |
| Amazon Textract (`textract`) | 🔴 Incorrecto | — | Extrae texto, formularios y tablas de documentos escaneados. No responde preguntas ni redacta. |  |

Pistas:

1. Necesitás modelos generativos ya entrenados, consumidos como servicio.
2. Que además pueda responder con tus documentos sin reentrenar nada.

### Casillero `safety-filter`

> Barrera configurable que evalúa cada pregunta y cada respuesta y bloquea las que entran en un tema prohibido, con un mensaje de derivación.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Bedrock (`bedrock`) | 🟢 Óptimo | `no-medical-advice` | Las barreras de protección del mismo servicio de modelos permiten definir temas denegados en lenguaje natural ("consejo médico o de dosis") con frases de ejemplo. Evalúan la pregunta y la respuesta del modelo y, si detectan el tema, devuelven el mensaje configurado ("consultalo con el farmacéutico") en lugar de la respuesta. | [1](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-denied-topics.html) [2](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails.html) |
| Amazon Comprehend (`comprehend`) | 🔴 Incorrecto | — | Clasifica texto con modelos ya entrenados (entidades, sentimiento, datos personales), pero no permite definir en lenguaje natural un tema prohibido y bloquearlo en las preguntas y respuestas del modelo. |  |
| Amazon Macie (`macie`) | 🔴 Incorrecto | — | Descubre datos sensibles guardados en almacenamiento de objetos; no evalúa conversaciones ni bloquea respuestas. |  |
| AWS WAF (`waf`) | 🔴 Incorrecto | — | Filtra pedidos HTTP por reglas (direcciones IP, patrones, tasa de pedidos); no entiende de qué trata una pregunta. |  |

Pistas:

1. El filtro tiene que entender el significado de la pregunta, no solo palabras sueltas.
2. Buscalo dentro del mismo servicio que ya da acceso a los modelos.

### Casillero `usage-log`

> Destino del registro de cada invocación del modelo, con métricas y consultas para medir el uso por sucursal.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon CloudWatch (`cloudwatch`) | 🟢 Óptimo | `usage-trace`, `measure-value` | El registro de invocaciones del modelo se puede enviar a un grupo de logs: cada entrada trae la hora, el modelo, la identidad que llamó, la pregunta, la respuesta y los tokens, y la app puede sumar metadatos por pedido (empleado, sucursal). Con consultas sobre esos logs y las métricas de invocaciones y tokens se arma el tablero del piloto. | [1](https://docs.aws.amazon.com/bedrock/latest/userguide/model-invocation-logging.html) [2](https://docs.aws.amazon.com/bedrock/latest/userguide/monitoring-runtime-metrics.html) |
| Amazon S3 (`s3`) | 🟠 Aceptable | `measure-value` | También es un destino del registro de invocaciones, con el mismo contenido, y sirve para guardarlo mucho tiempo. Pero para medir el piloto tenés que catalogar y consultar los archivos con otras herramientas: no tenés métricas ni tableros listos. | [1](https://docs.aws.amazon.com/bedrock/latest/userguide/model-invocation-logging.html) |
| AWS CloudTrail (`cloudtrail`) | 🔴 Incorrecto | viola `usage-trace` | Registra la llamada a la API, quién la hizo y con qué modelo, pero no guarda el contenido de la pregunta ni de la respuesta. |  |
| AWS Config (`config`) | 🔴 Incorrecto | — | Registra la configuración de los recursos y evalúa reglas de cumplimiento; no registra conversaciones con el modelo. |  |

Pistas:

1. Necesitás el contenido de cada pregunta y respuesta, no solo que hubo una llamada.
2. Y además poder contar consultas y tokens por sucursal sin armar nada aparte.

## Referencias

- [Barreras de protección para aplicaciones de IA generativa](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails.html)
