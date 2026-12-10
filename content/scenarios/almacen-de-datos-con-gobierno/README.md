<!-- Archivo generado por pnpm content:gen a partir de scenario.yaml. No se edita a mano. -->

# Ventas de una cadena minorista consolidadas, cifradas y auditadas

> ⚠️ **Spoilers:** esta ficha contiene las respuestas del escenario. Si lo querés jugar, no sigas leyendo.

Una cadena junta las ventas de varios sistemas en un almacén para BI, encuentra y protege los datos personales, cifra con claves propias y audita cada acceso.

| Campo | Valor |
|---|---|
| Id | `almacen-de-datos-con-gobierno` |
| Versión | 1 |
| Estado | beta |
| Nivel | 300 |
| Áreas | `data`, `security` |
| Duración estimada | 14 min |
| Autores | @elissamburu |
| Paleta | auto |

## Contexto

Una **cadena minorista** vende en locales, en su tienda online y por un mercado de
terceros. Cada canal tiene su propio sistema, y cada noche todos **exportan sus ventas**
como archivos a una zona de aterrizaje común.

Una **consolidación nocturna** tiene que cruzar esos archivos, limpiarlos y cargarlos en
un **almacén de datos** para que decenas de analistas armen tableros de BI con años de
historia. El proceso tiene varios pasos que dependen entre sí, y si alguno falla de
madrugada el equipo se entera recién cuando los tableros no cargan.

Hace poco, una auditoría encontró **datos personales de clientes** (documento, correo,
teléfono) en exportaciones que nadie sabía que los tenían. Desde entonces, el área de
cumplimiento exige:

- saber **dónde hay datos personales** en todo lo que llega, y que no lleguen visibles a
  los analistas de BI;
- **cifrar todo en reposo con claves propias**, con control sobre quién las usa;
- **dejar registro de quién hizo qué** sobre los datos y las claves, incluidas las
  lecturas de archivos, para mostrarlo en la próxima auditoría.

El equipo de datos es chico y prefiere servicios administrados antes que clústeres que
dimensionar y parchear.

## Objetivos

| Id | Tipo | Categoría | Objetivo |
|---|---|---|---|
| `protect-pii` | Restricción | compliance | Identificar dónde hay datos personales en todo lo que llega y no exponerlos a los analistas de BI. |
| `own-keys` | Restricción | security | Todo dato en reposo se cifra con claves propias: la empresa define quién las usa, las rota y puede deshabilitarlas. |
| `audit-trail` | Restricción | compliance | Registrar quién hizo qué sobre los datos y las claves, incluidas las lecturas de archivos, y conservarlo para auditoría. |
| `reliable-etl` | Meta | operations | La consolidación nocturna reintenta los pasos que fallan y avisa al equipo antes de que abran los tableros. |
| `fast-bi` | Meta | performance | Tableros rápidos con cruces complejos sobre años de ventas y decenas de usuarios a la vez. |
| `simple-ops` | Meta | operations | Preferir servicios administrados y sin servidores: nada de clústeres que dimensionar ni parchear. |

## Diagrama con las respuestas óptimas

Los casilleros tienen borde punteado.

```mermaid
flowchart LR
  n_sources{{"Sistemas de ventas"}}
  n_bi_users(["Analistas de BI"])
  subgraph g_cloud["Nube"]
    n_alerts["Amazon SNS"]
    n_lake["Amazon S3"]
    n_pii_discovery["Amazon Macie"]
    n_etl["AWS Glue"]
    n_warehouse["Amazon Redshift"]
    n_keys["AWS KMS"]
    n_orchestrator["AWS Step Functions"]
    n_monitoring["Amazon CloudWatch"]
    n_audit["AWS CloudTrail"]
  end
  n_sources ==>|"1. Exportan las ventas cada noche"| n_lake
  n_pii_discovery --o|"2. Busca datos personales"| n_lake
  n_orchestrator --o|"3. Lanza la consolidación"| n_etl
  n_etl ==>|"4. Lee los archivos crudos"| n_lake
  n_etl ==>|"5. Carga ventas enmascaradas"| n_warehouse
  n_bi_users -->|"6. Consultan los tableros"| n_warehouse
  n_keys --o|"7. Cifra en reposo"| n_lake
  n_keys --o|"7. Cifra en reposo"| n_warehouse
  n_orchestrator --o|"8. Publica métricas de ejecución"| n_monitoring
  n_monitoring -.->|"9. Alarma por ejecución fallida"| n_alerts
  n_lake --o|"10. Registra cada lectura"| n_audit
  n_keys --o|"10. Registra cada uso de clave"| n_audit
  classDef slot stroke-dasharray: 6 4,stroke-width:2px
  class n_lake,n_pii_discovery,n_etl,n_warehouse,n_keys,n_orchestrator,n_monitoring,n_audit slot
```

## Respuestas

### Casillero `lake`

> Zona de aterrizaje y lago de datos: guarda los archivos crudos de cada canal y su historia, cifrados en reposo.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon S3 (`s3`) | 🟢 Óptimo | `own-keys`, `simple-ops` | Almacenamiento de objetos administrado y barato para los archivos crudos, con cifrado del lado del servidor usando claves administradas por el cliente. Es la fuente que leen el servicio de ETL y el de descubrimiento de datos sensibles. | [1](https://docs.aws.amazon.com/AmazonS3/latest/userguide/UsingKMSEncryption.html) [2](https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html) |
| Amazon EFS (`efs`) | 🔴 Incorrecto | — | Es un sistema de archivos que se monta desde cómputo; los servicios de análisis y de descubrimiento de datos sensibles trabajan sobre almacenamiento de objetos. |  |
| Amazon EBS (`ebs`) | 🔴 Incorrecto | — | Es un disco atado a una instancia: los sistemas de ventas no podrían dejar sus archivos ahí sin un servidor de por medio. |  |
| Amazon DynamoDB (`dynamodb`) | 🔴 Incorrecto | — | Es una base clave-valor para ítems puntuales, no un lugar donde dejar archivos de exportación completos. |  |

Pistas:

1. Los sistemas dejan archivos: buscá almacenamiento de objetos.

### Casillero `pii-discovery`

> Recorre los archivos del lago, detecta datos personales y reporta en qué objetos están.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Macie (`macie`) | 🟢 Óptimo | `protect-pii`, `simple-ops` | Servicio administrado que usa identificadores administrados (y otros propios) para descubrir datos sensibles en el almacenamiento de objetos, con descubrimiento automático o trabajos programados, y genera hallazgos que dicen qué objeto tiene qué tipo de dato. | [1](https://docs.aws.amazon.com/macie/latest/user/what-is-macie.html) [2](https://docs.aws.amazon.com/macie/latest/user/discovery-asdd.html) [3](https://docs.aws.amazon.com/macie/latest/user/data-classification.html) |
| Amazon GuardDuty (`guardduty`) | 🔴 Incorrecto | viola `protect-pii` | Detecta amenazas analizando actividad (llamadas a la API, tráfico, accesos sospechosos), pero no inspecciona el contenido de los archivos en busca de datos personales. |  |
| Amazon Inspector (`inspector`) | 🔴 Incorrecto | viola `protect-pii` | Busca vulnerabilidades de software en instancias, imágenes de contenedores y funciones; no analiza datos. |  |
| AWS Security Hub (`security-hub`) | 🔴 Incorrecto | viola `protect-pii` | Agrega y prioriza hallazgos de otros servicios, incluidos los de datos sensibles, pero no escanea los objetos por sí mismo. |  |
| AWS Config (`config`) | 🔴 Incorrecto | viola `protect-pii` | Evalúa la configuración de los recursos (por ejemplo, si un bucket está cifrado), no el contenido de los archivos. |  |

Pistas:

1. La pregunta no es si el bucket está bien configurado, sino qué hay adentro de los archivos.
2. Buscá un servicio de seguridad especializado en datos sensibles dentro de almacenamiento de objetos.

### Casillero `etl`

> Consolidación nocturna: cruza las exportaciones, limpia, enmascara los datos personales y carga el resultado en el almacén.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Glue (`glue`) | 🟢 Óptimo | `simple-ops`, `protect-pii` | ETL sin servidores: los trabajos de Spark corren sin clústeres que administrar, se cobran por el tiempo que se ejecutan y pueden transformar o enmascarar las columnas con datos personales antes de cargar. Además lleva el catálogo con el esquema de cada exportación. | [1](https://docs.aws.amazon.com/glue/latest/dg/what-is-glue.html) [2](https://docs.aws.amazon.com/glue/latest/dg/author-job-glue.html) |
| Amazon EMR (`emr`) | 🟠 Aceptable | `simple-ops` | Spark sobre una plataforma de big data hace el mismo trabajo y conviene si ya hay trabajos o ajustes finos de clúster. Para una consolidación nocturna sumás configuración de capacidad, versiones y aplicaciones que el ETL sin servidores te ahorra. | [1](https://docs.aws.amazon.com/emr/latest/ManagementGuide/emr-what-is-emr.html) |
| AWS Lambda (`lambda`) | 🔴 Incorrecto | — | Cada invocación tiene un tiempo máximo de 15 minutos y memoria limitada: cruzar exportaciones completas de varios canales no entra, y tendrías que trocear el trabajo a mano. |  |
| Amazon Data Firehose (`data-firehose`) | 🔴 Incorrecto | — | Entrega flujos continuos de registros a un destino; no cruza ni consolida archivos de varios sistemas en un proceso por lotes. |  |

Pistas:

1. Es un proceso por lotes pesado, con Spark, pero el equipo no quiere clústeres.

### Casillero `warehouse`

> Almacén de datos columnar donde quedan las ventas consolidadas para los tableros, con enmascaramiento por rol.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Redshift (`redshift`) | 🟢 Óptimo | `fast-bi`, `own-keys`, `protect-pii` | Data warehouse columnar pensado para cruces complejos y muchos usuarios de BI a la vez. Se cifra con una clave administrada por el cliente y permite enmascaramiento dinámico: cada rol ve las columnas sensibles enmascaradas o en claro según su política. | [1](https://docs.aws.amazon.com/redshift/latest/mgmt/welcome.html) [2](https://docs.aws.amazon.com/redshift/latest/mgmt/working-with-db-encryption.html) [3](https://docs.aws.amazon.com/redshift/latest/dg/t_ddm.html) |
| Amazon Athena (`athena`) | 🟠 Aceptable | `fast-bi` | Consultar el lago con SQL sin servidores sirve para análisis ad hoc y sin cargar datos, pero para decenas de usuarios con tableros que cruzan años de ventas todo el día, un almacén con los datos cargados y optimizados rinde mejor. | [1](https://docs.aws.amazon.com/athena/latest/ug/what-is.html) |
| Amazon RDS (`rds`) | 🔴 Incorrecto | — | Una base relacional transaccional guarda por filas y está pensada para muchas operaciones chicas; con cruces analíticos sobre años de historia se queda corta. |  |
| Amazon DynamoDB (`dynamodb`) | 🔴 Incorrecto | — | Es una base clave-valor: no hace cruces ni agregaciones con SQL para tableros. |  |

Pistas:

1. Buscá un motor columnar para análisis, no una base transaccional.

### Casillero `keys`

> Administra las claves propias con las que se cifran el lago y el almacén, y controla quién puede usarlas.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS KMS (`kms`) | 🟢 Óptimo | `own-keys`, `audit-trail` | Con claves administradas por el cliente, la empresa define en la política quién las usa, puede habilitar la rotación automática o deshabilitarlas, y cada uso de una clave queda registrado en el servicio de auditoría de la cuenta. | [1](https://docs.aws.amazon.com/kms/latest/developerguide/overview.html) [2](https://docs.aws.amazon.com/AmazonS3/latest/userguide/UsingKMSEncryption.html) |
| AWS Secrets Manager (`secrets-manager`) | 🔴 Incorrecto | viola `own-keys` | Guarda y rota secretos como contraseñas de bases o tokens de API; no es el servicio de claves que usan el almacenamiento y el almacén para cifrar en reposo. |  |
| AWS Certificate Manager (`acm`) | 🔴 Incorrecto | viola `own-keys` | Emite y renueva certificados TLS para cifrar en tránsito; no cifra datos en reposo. |  |

Pistas:

1. Los servicios de datos se integran con un servicio de claves para cifrar en reposo.

### Casillero `orchestrator`

> Coordina los pasos de la consolidación nocturna en orden, reintenta los que fallan y marca la ejecución como fallida si no se recupera.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Step Functions (`step-functions`) | 🟢 Óptimo | `reliable-etl`, `simple-ops` | Una máquina de estados sin servidores encadena los trabajos de ETL y la carga, espera a que cada uno termine, reintenta con espera creciente y captura los errores para seguir por otra rama. Cada ejecución queda registrada con su estado. | [1](https://docs.aws.amazon.com/step-functions/latest/dg/welcome.html) [2](https://docs.aws.amazon.com/step-functions/latest/dg/concepts-error-handling.html) [3](https://docs.aws.amazon.com/step-functions/latest/dg/connect-glue.html) |
| Amazon EventBridge (`eventbridge`) | 🟠 Aceptable | `reliable-etl` | Un programador de eventos es justo lo que dispara el proceso cada noche, pero solo inicia un destino: no espera a que un paso termine para lanzar el siguiente ni coordina reintentos entre pasos dependientes. | [1](https://docs.aws.amazon.com/scheduler/latest/UserGuide/what-is-scheduler.html) |
| Amazon SQS (`sqs`) | 🔴 Incorrecto | — | Una cola desacopla productores y consumidores, pero no sabe en qué orden van los pasos ni cuándo terminó cada uno. |  |

Pistas:

1. Necesitás un flujo de trabajo con estado: paso, espera, reintento, siguiente paso.

### Casillero `monitoring`

> Recibe métricas de las ejecuciones fallidas y dispara una alarma que avisa al equipo de guardia.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon CloudWatch (`cloudwatch`) | 🟢 Óptimo | `reliable-etl`, `simple-ops` | El orquestador publica métricas de ejecuciones (iniciadas, fallidas, con tiempo agotado) y una alarma sobre las fallidas puede notificar a un tema de avisos para que el equipo se entere de madrugada. | [1](https://docs.aws.amazon.com/step-functions/latest/dg/procedure-cw-metrics.html) [2](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/AlarmThatSendsEmail.html) |
| AWS CloudTrail (`cloudtrail`) | 🔴 Incorrecto | — | Registra las llamadas a la API para auditoría, pero no tiene alarmas sobre métricas de ejecución. |  |
| AWS X-Ray (`x-ray`) | 🔴 Incorrecto | — | Traza pedidos a través de los componentes de una aplicación para encontrar demoras; no es el lugar para alarmas sobre un proceso por lotes. |  |

Pistas:

1. Métricas, alarmas y un aviso: buscá el servicio de monitoreo.

### Casillero `audit`

> Registro de auditoría de quién hizo qué llamada sobre los datos y las claves, incluidas las lecturas de cada archivo.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS CloudTrail (`cloudtrail`) | 🟢 Óptimo | `audit-trail` | Registra las acciones de usuarios, roles y servicios como eventos. Con los eventos de datos habilitados también registra las lecturas y escrituras de objetos, y los usos de las claves de cifrado quedan como eventos de administración. | [1](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-user-guide.html) [2](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/logging-data-events-with-cloudtrail.html) [3](https://docs.aws.amazon.com/kms/latest/developerguide/logging-using-cloudtrail.html) |
| AWS Config (`config`) | 🔴 Incorrecto | viola `audit-trail` | Guarda el historial de configuración de los recursos y evalúa reglas, pero no registra quién leyó cada archivo ni quién usó cada clave. |  |
| Amazon GuardDuty (`guardduty`) | 🔴 Incorrecto | viola `audit-trail` | Analiza esos registros de actividad para detectar amenazas, pero no es el registro de auditoría que se conserva. |  |
| Amazon CloudWatch (`cloudwatch`) | 🔴 Incorrecto | viola `audit-trail` | Guarda métricas y logs de aplicaciones; por sí solo no registra las llamadas a la API de la cuenta. |  |

Pistas:

1. Pensá en el registro de cada llamada a la API de la cuenta.
2. Las lecturas de objetos son eventos de datos y hay que habilitarlas.

## Referencias

- [Protección de datos en AWS: cifrado con claves administradas por el cliente](https://docs.aws.amazon.com/kms/latest/developerguide/overview.html)
