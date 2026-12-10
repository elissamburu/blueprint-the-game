<!-- Archivo generado por pnpm content:gen a partir de scenario.yaml. No se edita a mano. -->

# Los clics de millones de lectores de un diario online

> ⚠️ **Spoilers:** esta ficha contiene las respuestas del escenario. Si lo querés jugar, no sigas leyendo.

Un diario registra cada clic de sus lectores, lo guarda barato y ordenado por fecha y deja que sus analistas lo consulten con SQL sin administrar servidores.

| Campo | Valor |
|---|---|
| Id | `clickstream-en-tiempo-real` |
| Versión | 1 |
| Estado | beta |
| Nivel | 200 |
| Áreas | `data`, `serverless` |
| Duración estimada | 10 min |
| Autores | @elissamburu |
| Paleta | auto |

## Contexto

Un **diario online** tiene millones de lectores por día. Los servidores del sitio ya
registran cada **clic** (qué nota se abrió, desde qué sección, cuánto tiempo se leyó) y
pueden enviarlo como un evento con el SDK.

El tráfico es muy desparejo: una noticia de último momento puede multiplicar los clics
por diez en pocos minutos. Ningún evento se puede perder en esos picos, y el equipo de
datos quiere poder **volver a procesar** los eventos de las últimas horas si descubre un
error, o sumar más adelante otro consumidor (por ejemplo, un tablero en vivo).

Los clics tienen que terminar en un **lago de datos** barato, en formato columnar y
**organizado por fecha**, porque casi todas las consultas filtran por día. Los analistas
saben **SQL** pero no programan, y quieren ver los datos de hace unos minutos, no de ayer.

El equipo de datos son tres personas: no quieren administrar servidores ni clústeres, y
prefieren configurar servicios antes que escribir y mantener código propio.

## Objetivos

| Id | Tipo | Categoría | Objetivo |
|---|---|---|---|
| `no-servers` | Restricción | operations | No administrar servidores, clústeres ni parches: toda la cadena tiene que ser administrada. |
| `sql-analysts` | Restricción | team | Los analistas consultan los datos con SQL estándar, sin programar ni levantar infraestructura. |
| `replay-peaks` | Meta | durability | Absorber picos de tráfico sin perder clics, y poder reprocesar las últimas horas o sumar otro consumidor. |
| `fresh-data` | Meta | latency | Los clics se pueden consultar a los pocos minutos de ocurrir. |
| `low-cost` | Meta | cost | Almacenamiento barato para años de historia y pagar las consultas según lo que se usan. |
| `simple-ops` | Meta | operations | Poco código propio: configurar servicios antes que escribir y mantener programas. |

## Diagrama con las respuestas óptimas

Los casilleros tienen borde punteado.

```mermaid
flowchart LR
  n_readers(["Lectores del diario"])
  n_site{{"Servidores del sitio"}}
  n_analysts(["Analistas"])
  subgraph g_cloud["Nube"]
    n_ingest["Amazon Kinesis Data Streams"]
    n_delivery["Amazon Data Firehose"]
    n_lake["Amazon S3"]
    n_catalog["AWS Glue"]
    n_query["Amazon Athena"]
  end
  n_readers -->|"1. Abren notas y hacen clic"| n_site
  n_site -.->|"2. Envía cada clic como evento"| n_ingest
  n_ingest ==>|"3. Lee los eventos en orden"| n_delivery
  n_delivery ==>|"4. Escribe lotes por fecha"| n_lake
  n_catalog --o|"5. Descubre esquema y fechas"| n_lake
  n_analysts -->|"6. Escriben una consulta SQL"| n_query
  n_query --o|"7. Busca la tabla y particiones"| n_catalog
  n_query ==>|"8. Lee solo las fechas pedidas"| n_lake
  classDef slot stroke-dasharray: 6 4,stroke-width:2px
  class n_ingest,n_delivery,n_lake,n_catalog,n_query slot
```

## Respuestas

### Casillero `ingest`

> Recibe los clics en tiempo real, absorbe los picos y los retiene unas horas para varios consumidores.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Kinesis Data Streams (`kinesis-data-streams`) | 🟢 Óptimo | `no-servers`, `replay-peaks`, `fresh-data` | Un stream administrado recibe registros en tiempo real y los retiene durante un período configurable, así que se pueden volver a leer o sumar otros consumidores sin tocar a los productores. En modo bajo demanda ajusta la capacidad solo y absorbe los picos sin que dimensiones nada. | [1](https://docs.aws.amazon.com/streams/latest/dev/introduction.html) [2](https://docs.aws.amazon.com/streams/latest/dev/how-do-i-size-a-stream.html) |
| Amazon Data Firehose (`data-firehose`) | 🟠 Aceptable | `replay-peaks` | Los servidores podrían enviar los clics directo al servicio de entrega y la cadena funcionaría con menos piezas. Pero ese servicio no retiene los registros para volver a leerlos ni admite otros consumidores: si hay un error en la transformación o aparece un tablero en vivo, no hay de dónde reprocesar. | [1](https://docs.aws.amazon.com/firehose/latest/dev/what-is-this-service.html) |
| Amazon MSK (`msk`) | 🟠 Aceptable | `simple-ops`, `low-cost` | Kafka administrado también retiene y permite varios consumidores, y tiene una opción sin servidores. Pero suma conceptos (tópicos, particiones, clientes de Kafka) que el equipo no necesita y en general un costo base más alto: conviene si ya tenés aplicaciones sobre Kafka, que no es el caso. | [1](https://docs.aws.amazon.com/msk/latest/developerguide/serverless.html) |
| Amazon SQS (`sqs`) | 🔴 Incorrecto | — | Una cola entrega cada mensaje a un consumidor que lo borra al procesarlo: no sirve para releer las últimas horas ni para que varios consumidores lean los mismos clics. |  |
| Amazon SNS (`sns`) | 🔴 Incorrecto | — | Empuja cada mensaje a sus suscriptores en el momento y no lo retiene: no hay forma de reprocesar después. |  |

Pistas:

1. Necesitás algo que guarde los eventos un tiempo y deje leerlos más de una vez.
2. Buscá un servicio de streaming con consumidores propios, no una cola.

### Casillero `delivery`

> Toma los clics del flujo, los agrupa unos minutos, los convierte a formato columnar y los escribe en carpetas por fecha.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Data Firehose (`data-firehose`) | 🟢 Óptimo | `no-servers`, `simple-ops`, `fresh-data`, `low-cost` | Servicio de entrega administrado: lee del stream, acumula registros por tamaño o por tiempo, puede convertirlos a un formato columnar y los escribe con un prefijo por fecha (o con particiones dinámicas). Todo se configura, sin código propio ni servidores. | [1](https://docs.aws.amazon.com/firehose/latest/dev/writing-with-kinesis-streams.html) [2](https://docs.aws.amazon.com/firehose/latest/dev/record-format-conversion.html) [3](https://docs.aws.amazon.com/firehose/latest/dev/dynamic-partitioning.html) |
| AWS Lambda (`lambda`) | 🟠 Aceptable | `simple-ops` | Una función puede leer el stream en lotes y escribir los archivos sin servidores, pero el agrupado, la conversión de formato, el nombre de las carpetas por fecha y los reintentos son código que el equipo tiene que escribir y mantener. | [1](https://docs.aws.amazon.com/lambda/latest/dg/with-kinesis.html) |
| Amazon EC2 (`ec2`) | 🔴 Incorrecto | viola `no-servers` | Un programa propio en una instancia podría consumir el stream, pero implica administrar el sistema operativo, los parches y el escalado. |  |
| Amazon EMR (`emr`) | 🔴 Incorrecto | — | Un clúster de big data con Spark puede leer y escribir estos datos, pero es desproporcionado para solo agrupar y entregar registros: hay que escribir y operar los trabajos. |  |
| Amazon SQS (`sqs`) | 🔴 Incorrecto | — | Una cola no lee de un stream ni escribe archivos: solo retiene mensajes para que otro los procese. |  |

Pistas:

1. Buscá un servicio que entregue datos a un destino con solo configurarlo.
2. Agrupa por tamaño o por tiempo antes de escribir.

### Casillero `lake`

> Lago de datos: almacenamiento durable y barato donde quedan años de clics, organizados en carpetas por fecha.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon S3 (`s3`) | 🟢 Óptimo | `low-cost`, `no-servers`, `sql-analysts` | Almacenamiento de objetos con pago por lo guardado, clases más baratas para la historia que casi no se consulta y alta durabilidad. Es el destino natural del servicio de entrega y el motor de consultas lo lee directamente. | [1](https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html) [2](https://docs.aws.amazon.com/AmazonS3/latest/userguide/storage-class-intro.html) |
| Amazon EBS (`ebs`) | 🔴 Incorrecto | viola `no-servers` | Es un disco en bloque que se conecta a una instancia: necesitarías un servidor para usarlo. |  |
| Amazon EFS (`efs`) | 🔴 Incorrecto | — | Es un sistema de archivos que se monta desde cómputo; cuesta más por GB que el almacenamiento de objetos y no es el destino habitual de un lago de datos. |  |
| Amazon DynamoDB (`dynamodb`) | 🔴 Incorrecto | — | Es una base clave-valor para leer y escribir ítems puntuales; no está pensada para guardar años de eventos y recorrerlos con consultas SQL ad hoc. |  |

Pistas:

1. Buscá almacenamiento de objetos, no de archivos ni de bloques.

### Casillero `catalog`

> Catálogo que guarda el esquema de los clics y descubre las particiones nuevas por fecha para que el motor de consultas las encuentre.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Glue (`glue`) | 🟢 Óptimo | `sql-analysts`, `no-servers`, `simple-ops` | Su catálogo de datos guarda las definiciones de tablas y particiones que usa el motor de consultas, y un rastreador programado recorre el lago, infiere el esquema y registra las fechas nuevas sin que nadie lo haga a mano. | [1](https://docs.aws.amazon.com/glue/latest/dg/catalog-and-crawler.html) [2](https://docs.aws.amazon.com/glue/latest/dg/add-crawler.html) |
| AWS Config (`config`) | 🔴 Incorrecto | — | Registra el inventario y la configuración de los recursos de la cuenta, no el esquema de los datos que hay dentro de ellos. |  |
| AWS Step Functions (`step-functions`) | 🔴 Incorrecto | — | Orquesta pasos de un flujo de trabajo, pero no guarda esquemas ni particiones para un motor de consultas. |  |
| Amazon DynamoDB (`dynamodb`) | 🔴 Incorrecto | — | Podrías anotar esquemas en una tabla, pero el motor de consultas no los leería: necesita un catálogo de datos compatible. |  |

Pistas:

1. Es la pieza que convierte carpetas con archivos en tablas que se pueden consultar.
2. El mismo servicio también hace ETL sin servidores.

### Casillero `query`

> Motor de consultas SQL sin servidores que lee directo del lago y cobra por los datos que recorre.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Athena (`athena`) | 🟢 Óptimo | `sql-analysts`, `no-servers`, `low-cost`, `fresh-data` | Consultas SQL interactivas directo sobre los archivos del lago, sin infraestructura y con pago por los datos escaneados. Filtrar por la partición de fecha y usar un formato columnar reduce lo que se recorre, y con eso el costo. | [1](https://docs.aws.amazon.com/athena/latest/ug/what-is.html) [2](https://docs.aws.amazon.com/athena/latest/ug/partitions.html) |
| Amazon Redshift (`redshift`) | 🟠 Aceptable | `low-cost`, `simple-ops` | Un data warehouse en su modo sin servidores también consulta archivos del lago con SQL, y conviene si hay tableros con mucha concurrencia o datos cargados. Para consultas ad hoc esporádicas suma un componente más que configurar y un modelo de cobro por capacidad en lugar de por datos escaneados. | [1](https://docs.aws.amazon.com/redshift/latest/dg/c-using-spectrum.html) [2](https://docs.aws.amazon.com/redshift/latest/mgmt/serverless-whatis.html) |
| Amazon EMR (`emr`) | 🔴 Incorrecto | — | Es una plataforma de big data para trabajos de Spark o Hadoop: los analistas tendrían que trabajar con clústeres y trabajos en lugar de escribir una consulta y ver el resultado. |  |
| Amazon OpenSearch Service (`opensearch`) | 🔴 Incorrecto | — | Sirve para búsqueda y análisis de logs, pero hay que cargar los datos en un dominio y su fuerte no son las consultas SQL sobre años de historia en un lago. |  |
| Amazon RDS (`rds`) | 🔴 Incorrecto | — | Una base relacional transaccional necesita que cargues los datos en ella y no está pensada para recorrer miles de millones de eventos. |  |

Pistas:

1. Buscá un servicio que ejecute SQL sobre archivos sin moverlos.
2. Cobra por los datos que recorre cada consulta.

## Referencias

- [Opciones de análisis de datos en AWS](https://docs.aws.amazon.com/whitepapers/latest/aws-overview/analytics.html)
