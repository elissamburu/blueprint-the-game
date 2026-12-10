<!-- Archivo generado por pnpm content:gen a partir de scenario.yaml. No se edita a mano. -->

# Los manuales de ascensores, en el bolsillo de los técnicos de campo

> ⚠️ **Spoilers:** esta ficha contiene las respuestas del escenario. Si lo querés jugar, no sigas leyendo.

Los técnicos preguntan en lenguaje natural sobre miles de manuales en PDF; cada respuesta cita manual y página, y si no está en los manuales, no se inventa.

| Campo | Valor |
|---|---|
| Id | `manuales-tecnicos-rag` |
| Versión | 1 |
| Estado | beta |
| Nivel | 200 |
| Áreas | `ml`, `serverless` |
| Duración estimada | 10 min |
| Autores | @elissamburu |
| Paleta | auto |

## Contexto

Una empresa de **mantenimiento de ascensores** tiene unos **8.000 manuales técnicos en PDF**:
diagramas, tablas de **códigos de falla**, listas de **números de pieza** y procedimientos
de ajuste de decenas de fabricantes. El área de documentación técnica publica una **edición
nueva cada mes**: agrega modelos, corrige tablas y retira versiones viejas.

Los **técnicos de campo** (propios y de empresas contratistas) quieren preguntar desde una
**app móvil**, frente al tablero del ascensor: "¿qué significa la falla E-217 en este
controlador?", "¿cuál es el torque del freno?". Durante la jornada hay **cientos de técnicos
consultando todo el tiempo**; de noche y los fines de semana, casi nadie.

Seguridad es tajante: un dato inventado puede lastimar a alguien. Cada respuesta tiene que
**citar el manual y la página**, y si los manuales no tienen la respuesta, el asistente
**lo tiene que decir** en lugar de completar con algo plausible.

El equipo de desarrollo es chico, programa bien, **no tiene científicos de datos** y prefiere
no administrar servidores ni bases de datos.

## Objetivos

| Id | Tipo | Categoría | Objetivo |
|---|---|---|---|
| `cite-source` | Restricción | compliance | Cada respuesta indica de qué manual y de qué página sale. |
| `no-invention` | Restricción | compliance | Si los manuales no tienen la respuesta, el asistente lo dice en lugar de inventar. |
| `techs-only` | Restricción | security | Solo los técnicos habilitados, propios o de contratistas, pueden consultar. |
| `monthly-refresh` | Restricción | operations | Cada edición mensual de los manuales se incorpora sin entrenar ni ajustar modelos. |
| `precise-search` | Meta | performance | Con uso constante durante la jornada, la búsqueda responde rápido y encuentra también códigos de falla y números de pieza exactos. |
| `low-ops` | Meta | operations | Sin servidores ni bases de datos que el equipo tenga que administrar. |
| `pay-per-request` | Meta | cost | La entrada y la lógica de la app cobran por consulta: de noche casi no hay uso. |

## Diagrama con las respuestas óptimas

Los casilleros tienen borde punteado.

```mermaid
flowchart LR
  n_docs_team(["Documentación técnica"])
  n_techs(["Técnicos de campo"])
  subgraph g_cloud["Nube"]
    n_manuals_store["Amazon S3"]
    n_rag["Amazon Bedrock"]
    n_vector_store["Amazon OpenSearch Service"]
    n_api_entry["Amazon API Gateway"]
    n_query_logic["AWS Lambda"]
    n_tech_auth["Amazon Cognito"]
  end
  n_docs_team ==>|"1. Publica la edición del mes"| n_manuals_store
  n_manuals_store -.->|"2. Sincronización incremental"| n_rag
  n_rag ==>|"3. Guarda fragmentos y embeddings"| n_vector_store
  n_techs -->|"4. Inicia sesión"| n_tech_auth
  n_tech_auth -->|"5. Devuelve un token"| n_techs
  n_techs -->|"6. Pregunta con el token"| n_api_entry
  n_api_entry --o|"7. Valida el token"| n_tech_auth
  n_api_entry -->|"8. Reenvía la pregunta"| n_query_logic
  n_query_logic -->|"9. Consulta los manuales"| n_rag
  n_rag -->|"10. Búsqueda híbrida"| n_vector_store
  n_rag -->|"11. Respuesta con citas"| n_query_logic
  n_query_logic -->|"12. Muestra respuesta, manual y página"| n_techs
  classDef slot stroke-dasharray: 6 4,stroke-width:2px
  class n_manuals_store,n_rag,n_vector_store,n_api_entry,n_query_logic,n_tech_auth slot
```

## Respuestas

### Casillero `manuals-store`

> Repositorio durable donde documentación publica los PDF de cada edición y desde donde se sincronizan con el asistente.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon S3 (`s3`) | 🟢 Óptimo | `monthly-refresh`, `low-ops` | Almacenamiento de objetos durable y sin servidores. Es un conector nativo de las bases de conocimiento: cada sincronización recorre solo lo nuevo, lo modificado y lo borrado desde la anterior. Además, cada PDF puede llevar un archivo de metadatos al lado (fabricante, modelo, edición) para filtrar la búsqueda. | [1](https://docs.aws.amazon.com/bedrock/latest/userguide/s3-data-source-connector.html) |
| Amazon EFS (`efs`) | 🔴 Incorrecto | — | Es un sistema de archivos que se monta desde cómputo. No es un conector de las bases de conocimiento: habría que copiar los manuales con código propio. |  |
| Amazon EBS (`ebs`) | 🔴 Incorrecto | — | Es un disco en bloque conectado a una instancia: requiere un servidor y la base de conocimiento no lo puede leer como fuente. |  |

Pistas:

1. Buscá almacenamiento de objetos, no de archivos ni de bloques.
2. Tiene que ser una fuente que la base de conocimiento sepa sincronizar de forma incremental.

### Casillero `rag`

> Servicio administrado que fragmenta e indexa los manuales, recupera lo relevante y genera la respuesta con un modelo, citando las fuentes.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Bedrock (`bedrock`) | 🟢 Óptimo | `cite-source`, `no-invention`, `monthly-refresh` | Una base de conocimiento convierte los PDF en fragmentos y embeddings, los guarda en el almacén vectorial que elijas y, en cada consulta, genera la respuesta con un modelo fundacional y citas que apuntan al documento de origen. Una barrera de protección con verificación de fundamentación bloquea las respuestas que no se apoyan en lo recuperado. Cada edición se incorpora sincronizando, sin reentrenar. | [1](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_agent-runtime_RetrieveAndGenerate.html) [2](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-contextual-grounding-check.html) [3](https://docs.aws.amazon.com/bedrock/latest/userguide/s3-data-source-connector.html) |
| Amazon SageMaker AI (`sagemaker-ai`) | 🔴 Incorrecto | viola `monthly-refresh` | Sirve para ajustar y hospedar modelos propios. Meter los manuales en el modelo obligaría a reentrenar cada mes, y el modelo no podría decir de qué página sale cada dato. |  |
| Amazon Comprehend (`comprehend`) | 🔴 Incorrecto | — | Analiza texto (entidades, frases clave, sentimiento), pero no recupera fragmentos de una colección ni redacta respuestas. |  |
| Amazon Textract (`textract`) | 🔴 Incorrecto | — | Extrae texto, formularios y tablas de documentos escaneados. Puede ser un paso de lectura, pero no busca en la colección ni responde preguntas. |  |

Pistas:

1. La técnica es generación aumentada por recuperación: buscar primero y redactar después.
2. Buscá un servicio de modelos ya entrenados que además administre el ciclo de indexación y consulta.

### Casillero `vector-store`

> Almacén vectorial de los fragmentos, con búsqueda híbrida: por significado y por términos exactos como códigos de falla.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon OpenSearch Service (`opensearch`) | 🟢 Óptimo | `precise-search`, `low-ops` | Una colección serverless de búsqueda vectorial es un almacén soportado por las bases de conocimiento, sin infraestructura que administrar. Es uno de los almacenes donde la base puede hacer búsqueda híbrida (embeddings más texto), clave para encontrar "E-217" o un número de pieza exacto, y está pensada para búsquedas frecuentes. | [1](https://docs.aws.amazon.com/bedrock/latest/userguide/kb-test-config.html) [2](https://docs.aws.amazon.com/opensearch-service/latest/developerguide/serverless-vector-search.html) [3](https://docs.aws.amazon.com/bedrock/latest/userguide/knowledge-base-setup.html) |
| Amazon S3 (`s3`) | 🟠 Aceptable | `precise-search` | Los buckets vectoriales son un almacén soportado y económico, sin infraestructura. Pero la documentación los recomienda para cargas con consultas poco frecuentes, y acá cientos de técnicos consultan durante toda la jornada. | [1](https://docs.aws.amazon.com/bedrock/latest/userguide/knowledge-base-setup.html) [2](https://docs.aws.amazon.com/AmazonS3/latest/userguide/s3-vectors.html) |
| Amazon Aurora (`aurora`) | 🟠 Aceptable | `low-ops` | PostgreSQL con pgvector es un almacén soportado y admite búsqueda híbrida en la base de conocimiento. Pero es un clúster de base de datos más: extensión, esquema del índice, credenciales en un secreto y versión del motor quedan a cargo del equipo. | [1](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/AuroraPostgreSQL.VectorDB.html) [2](https://docs.aws.amazon.com/bedrock/latest/userguide/kb-test-config.html) |
| Amazon DynamoDB (`dynamodb`) | 🔴 Incorrecto | — | No está entre los almacenes vectoriales que admiten las bases de conocimiento: guarda ítems por clave, pero la base no puede indexar ni buscar embeddings en él. |  |
| Amazon DocumentDB (`documentdb`) | 🔴 Incorrecto | — | No está entre los almacenes vectoriales que admiten las bases de conocimiento. La lista incluye un servicio compatible con MongoDB, pero es uno de terceros, no este. |  |
| Amazon Neptune (`neptune`) | 🔴 Incorrecto | — | La base de grafos transaccional no es un almacén de las bases de conocimiento; la opción de grafos que admiten es para recorrer relaciones entre entidades, algo que estos manuales no necesitan. |  |

Pistas:

1. Tiene que ser uno de los almacenes que la base de conocimiento sabe usar.
2. Pensá cuál combina búsqueda por significado con búsqueda por texto exacto y aguanta consultas todo el día.

### Casillero `api-entry`

> Punto de entrada HTTPS que recibe las preguntas de la app móvil, valida el token del técnico y las pasa a la lógica.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon API Gateway (`apigateway`) | 🟢 Óptimo | `techs-only`, `low-ops`, `pay-per-request` | Un API administrado cobra por pedido y valida el token con un autorizador JWT antes de invocar la lógica: un pedido sin token válido se rechaza sin llegar al backend. | [1](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-jwt-authorizer.html) |
| Application Load Balancer (`alb`) | 🟠 Aceptable | `pay-per-request` | Un balanceador de aplicaciones puede invocar funciones como destino sin servidores, pero cobra por hora aunque nadie consulte: de noche y los fines de semana pagás capacidad ociosa. | [1](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/lambda-functions.html) |
| Network Load Balancer (`nlb`) | 🔴 Incorrecto | — | Balancea conexiones TCP y UDP en capa 4: no entiende pedidos HTTP ni valida el token del técnico. |  |
| Amazon Route 53 (`route53`) | 🔴 Incorrecto | — | Resuelve nombres DNS hacia un destino; no recibe ni procesa pedidos HTTP. |  |

Pistas:

1. Tiene que rechazar a quien no traiga un token válido antes de ejecutar la lógica.
2. Pensá en un servicio que cobre por pedido y no por hora.

### Casillero `query-logic`

> Lógica breve que recibe la pregunta autenticada, consulta la base de conocimiento y devuelve la respuesta con manual y página.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Lambda (`lambda`) | 🟢 Óptimo | `low-ops`, `pay-per-request` | Cómputo por evento: corre solo cuando llega una pregunta, escala con los técnicos de la jornada y no cobra de noche. Llama a la base de conocimiento con el SDK y arma la respuesta con las citas para la app. | [1](https://docs.aws.amazon.com/lambda/latest/dg/welcome.html) |
| AWS Fargate (`fargate`) | 🟠 Aceptable | `pay-per-request` | Contenedores sin administrar servidores cumplen con la operación, pero un servicio web mantiene tareas encendidas todo el tiempo: pagás capacidad aunque nadie pregunte. | [1](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/AWS_Fargate.html) |
| Amazon EC2 (`ec2`) | 🔴 Incorrecto | — | Funciona, pero implica administrar instancias, sistema operativo, parches y escalado, y pagar por hora aunque no haya consultas. |  |

Pistas:

1. La tarea dura segundos y ocurre solo cuando un técnico pregunta.

### Casillero `tech-auth`

> Directorio de usuarios de la app móvil: alta de técnicos propios y contratistas, inicio de sesión y emisión de tokens.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Cognito (`cognito`) | 🟢 Óptimo | `techs-only`, `low-ops` | Un grupo de usuarios administrado maneja el registro y el inicio de sesión de los usuarios de la app y emite tokens JWT, que el API valida con un autorizador antes de dejar pasar la pregunta. Dar de baja a un contratista corta su acceso. | [1](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools.html) [2](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-jwt-authorizer.html) |
| AWS IAM (`iam`) | 🔴 Incorrecto | — | Administra identidades y permisos para acceder a recursos de AWS; no es un directorio de usuarios de una app móvil con inicio de sesión propio. |  |
| AWS IAM Identity Center (`iam-identity-center`) | 🔴 Incorrecto | — | Centraliza el acceso de la fuerza laboral a cuentas de AWS y a aplicaciones integradas. Para que una app móvil propia emita tokens que el API valide, la pieza directa es un directorio de usuarios de aplicaciones. |  |

Pistas:

1. Son usuarios de una app propia, incluidos contratistas, no administradores de la nube.

## Referencias

- [Configurar consultas y generación de respuestas en una base de conocimiento](https://docs.aws.amazon.com/bedrock/latest/userguide/kb-test-config.html)
