<!-- Archivo generado por pnpm content:gen a partir de scenario.yaml. No se edita a mano. -->

# Agentes que entienden los datos de la empresa

> ⚠️ **Spoilers:** esta ficha contiene las respuestas del escenario. Si lo querés jugar, no sigas leyendo.

Un agente responde preguntas sobre ventas y contratos, pero inventa qué significa «cliente activo». Necesita contexto, permisos y fuentes a la vista.

| Campo | Valor |
|---|---|
| Id | `agentes-con-contexto-de-negocio` |
| Versión | 1 |
| Estado | beta |
| Nivel | 200 |
| Áreas | `data`, `ml` |
| Duración estimada | 9 min |
| Autores | @elissamburu |
| Paleta | auto |

## Contexto

Una **cadena de gimnasios** armó un agente de IA para que las sucursales pregunten en lenguaje
común: «¿cuántos clientes activos perdimos este mes?». El agente contesta rápido y **mal**.

No es culpa del modelo. Para Finanzas, «cliente activo» es quien pagó la cuota; para
Marketing, quien fue al menos una vez. La respuesta depende de reglas que están repartidas en
tablas, contratos y la cabeza de tres personas.

La empresa ya decidió:

- el agente tiene que usar **las mismas definiciones** que el resto de la empresa;
- cada persona recibe solo datos que **ya tiene permiso de ver**;
- toda respuesta muestra **de dónde salió**;
- nadie quiere mantener **otra copia** de los datos.

## Objetivos

| Id | Tipo | Categoría | Objetivo |
|---|---|---|---|
| `respect-permissions` | Restricción | security | El agente solo usa datos que la persona que pregunta tiene permiso de ver. |
| `cite-sources` | Restricción | compliance | Cada respuesta muestra de qué datos y documentos salió. |
| `shared-meaning` | Meta | team | Los términos y cálculos significan lo mismo para todos los agentes y equipos. |
| `no-copies` | Meta | operations | Los datos se consultan donde ya están, sin mantener otra copia ni otro proceso. |

## Diagrama con las respuestas óptimas

Los casilleros tienen borde punteado.

```mermaid
flowchart LR
  n_manager(["Encargada de sucursal"])
  subgraph g_cloud["Nube"]
    n_agent["AWS Fargate"]
    n_model["Amazon Bedrock"]
    n_business_map["AWS Context"]
    n_table_catalog["AWS Glue"]
    n_sales_history["Amazon Redshift"]
    n_documents["Amazon S3"]
  end
  n_manager -->|"1. Pregunta"| n_agent
  n_agent -->|"2. Busca el significado"| n_business_map
  n_business_map ==>|"3. Qué tablas usar"| n_table_catalog
  n_business_map ==>|"4. Consulta los números"| n_sales_history
  n_business_map ==>|"4. Busca la política"| n_documents
  n_agent -->|"5. Redacta con las fuentes"| n_model
  n_agent -->|"6. Responde y cita"| n_manager
  classDef slot stroke-dasharray: 6 4,stroke-width:2px
  class n_model,n_business_map,n_table_catalog,n_sales_history,n_documents slot
```

## Respuestas

### Casillero `model`

> Modelo de lenguaje administrado que interpreta la pregunta y redacta la respuesta.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Bedrock (`bedrock`) | 🟢 Óptimo | `no-copies` | Da acceso administrado a modelos fundacionales de varios proveedores, sin infraestructura que operar. El modelo redacta con lo que el agente le pasa en cada pregunta: no hace falta entrenarlo con los datos de la empresa. | [1](https://docs.aws.amazon.com/bedrock/latest/userguide/what-is-bedrock.html) |
| Amazon Comprehend (`comprehend`) | 🔴 Incorrecto | — | Extrae entidades, temas o sentimiento de un texto; no conversa ni redacta respuestas. |  |
| Amazon SageMaker AI (`sagemaker-ai`) | 🔴 Incorrecto | — | Sirve para entrenar y operar modelos propios. Acá alcanza con uno ya entrenado, y nadie quiere mantener otro proceso. |  |

Pistas:

1. Hace falta un modelo ya entrenado, listo para usar por API.

### Casillero `business-map`

> Mapa de términos, reglas y relaciones de la empresa que el agente consulta según los permisos de cada persona.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Context (`context`) | 🟢 Óptimo | `respect-permissions`, `cite-sources`, `shared-meaning`, `no-copies` | Construye un grafo con lo que significan los términos, cómo se calculan los números y qué reglas aplican. Cada pedido queda limitado a los permisos de quien pregunta y las respuestas citan sus fuentes. Los datos no se mueven: se consultan en su lugar. Está disponible desde diciembre de 2026, todavía en pocas regiones. | [1](https://docs.aws.amazon.com/context/latest/userguide/what-is-service.html) [2](https://aws.amazon.com/about-aws/whats-new/2026/12/aws-context-is-now-generally-available/) |
| Amazon OpenSearch Service (`opensearch`) | 🔴 Incorrecto | — | Es muy bueno para buscar documentos parecidos, pero no sabe qué definición de «cliente activo» corresponde. Las reglas, los permisos y las citas habría que construirlos. |  |
| Amazon Neptune (`neptune`) | 🔴 Incorrecto | — | Es una base de grafos: podría guardar el mapa, pero alguien tendría que modelarlo, cargarlo, mantenerlo al día y resolver permisos y citas. |  |

Pistas:

1. Al agente no le faltan datos: le falta saber qué significan.
2. Es un servicio para agentes presentado en re:Invent 2026.

### Casillero `table-catalog`

> Catálogo técnico: qué tablas existen, qué columnas tienen y dónde están.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Glue (`glue`) | 🟢 Óptimo | `no-copies`, `shared-meaning` | Su catálogo de datos reúne en un solo lugar los metadatos de las tablas: esquema, ubicación y formato. Los datos no se copian. Es la base técnica sobre la que después se agrega el significado de negocio. | [1](https://docs.aws.amazon.com/glue/latest/dg/catalog-and-crawler.html) |
| AWS Config (`config`) | 🔴 Incorrecto | — | Registra la configuración de los recursos de AWS, no las tablas ni sus columnas. |  |
| Amazon Athena (`athena`) | 🔴 Incorrecto | — | Consulta tablas con SQL, pero las definiciones que usa salen de un catálogo aparte. |  |

Pistas:

1. Es el índice de las tablas, no las tablas.

### Casillero `sales-history`

> Años de ventas y asistencias en tablas, listos para cruces y sumas pesadas con SQL.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Redshift (`redshift`) | 🟢 Óptimo | `no-copies` | Es un almacén de datos en la nube, pensado para analizar grandes volúmenes con SQL. El agente consulta la historia donde ya está, y con la opción sin servidores no hay clústeres que dimensionar. | [1](https://docs.aws.amazon.com/redshift/latest/mgmt/welcome.html) [2](https://docs.aws.amazon.com/redshift/latest/mgmt/working-with-serverless.html) |
| Amazon DynamoDB (`dynamodb`) | 🔴 Incorrecto | — | Responde muy rápido por clave, pero no está pensada para cruzar y sumar años de historia con SQL. |  |
| Amazon ElastiCache (`elasticache`) | 🔴 Incorrecto | — | Guarda en memoria lo que se pide seguido; no es donde vive la historia de ventas. |  |

Pistas:

1. Pocas consultas, pero cada una recorre millones de filas.

### Casillero `documents`

> Guarda contratos, políticas y manuales como archivos, de forma durable.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon S3 (`s3`) | 🟢 Óptimo | `no-copies` | Almacenamiento de objetos durable para archivos de cualquier tipo. Los documentos quedan en un solo lugar, con sus permisos, y desde ahí se indexan para que el agente los cite. | [1](https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html) |
| Amazon EBS (`ebs`) | 🔴 Incorrecto | — | Es un disco para una instancia: compartir documentos desde ahí exige un servidor en el medio. |  |
| Amazon ElastiCache (`elasticache`) | 🔴 Incorrecto | — | Es memoria rápida y temporal, no un archivo durable de documentos. |  |

Pistas:

1. Son archivos que se suben y se leen enteros.
