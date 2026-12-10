<!-- Archivo generado por pnpm content:gen a partir de scenario.yaml. No se edita a mano. -->

# Una prepaga que tiene que sobrevivir a la caída de una región entera

> ⚠️ **Spoilers:** esta ficha contiene las respuestas del escenario. Si lo querés jugar, no sigas leyendo.

El back office de una prepaga respalda todo con políticas centrales, replica la base y los documentos a otra región y redirige a los usuarios si la principal cae.

| Campo | Valor |
|---|---|
| Id | `respaldo-y-recuperacion-entre-regiones` |
| Versión | 1 |
| Estado | beta |
| Nivel | 200 |
| Áreas | `storage`, `databases` |
| Duración estimada | 10 min |
| Autores | @elissamburu |
| Paleta | auto |

## Contexto

Una **prepaga** (empresa de medicina privada) corre su **back office** en la nube: los
operadores cargan afiliados, pólizas y reclamos, y adjuntan los **documentos escaneados**
de cada reclamo (recetas, facturas, estudios).

El regulador le exige un **plan de continuidad** que contemple la **pérdida completa de
la región** donde corre el sistema. El directorio fijó los objetivos:

- **RPO** (cuántos datos se pueden perder): para la base de pólizas y reclamos, como
  mucho **unos minutos** de transacciones;
- **RTO** (en cuánto tiempo hay que volver a atender): **menos de una hora**, desde la
  otra región;
- además, **respaldos de todo** con políticas centralizadas, la retención que pide el
  regulador y protección contra borrados accidentales o malintencionados.

La aplicación ya está desplegada en las dos regiones (en la secundaria, con la capacidad
mínima) detrás de un balanceador en cada una. Falta resolver los datos y cómo llegan los
usuarios a la región que esté funcionando. La región secundaria casi nunca se usa, así
que tiene que costar lo menos posible.

## Objetivos

| Id | Tipo | Categoría | Objetivo |
|---|---|---|---|
| `survive-region` | Restricción | availability | Si se pierde la región principal, el sistema vuelve a funcionar desde la secundaria, con sus datos. |
| `rpo-minutes` | Restricción | durability | Ante la pérdida de la región, la base de pólizas y reclamos pierde como mucho unos minutos de transacciones. |
| `rto-hour` | Meta | availability | Volver a atender desde la otra región en menos de una hora, con pocos pasos manuales. |
| `central-backups` | Meta | compliance | Respaldos de todos los recursos con políticas centralizadas, la retención que exige el regulador y protección contra borrados. |
| `low-cost` | Meta | cost | La región secundaria cuesta lo menos posible mientras no se usa. |

## Diagrama con las respuestas óptimas

Los casilleros tienen borde punteado.

```mermaid
flowchart LR
  n_users(["Operadores"])
  subgraph g_cloud["Nube"]
    subgraph g_region_a["Región principal"]
      n_alb_a["Application Load Balancer"]
      n_app_a["AWS Fargate"]
      n_db_primary["Amazon Aurora"]
      n_docs_primary["Amazon S3"]
    end
    subgraph g_region_b["Región secundaria"]
      n_alb_b["Application Load Balancer"]
      n_app_b["AWS Fargate"]
      n_db_secondary["Amazon Aurora"]
      n_docs_secondary["Amazon S3"]
    end
    n_dns["Amazon Route 53"]
    n_backup_plan["AWS Backup"]
  end
  n_users -->|"1. Resuelven el nombre del sistema"| n_dns
  n_dns -->|"2. Responde con la región sana"| n_alb_a
  n_dns --o|"2. Alternativa si cae la principal"| n_alb_b
  n_alb_a -->|"3. Reparte los pedidos"| n_app_a
  n_app_a ==>|"4. Lee y escribe pólizas y reclamos"| n_db_primary
  n_app_a ==>|"4. Guarda documentos escaneados"| n_docs_primary
  n_db_primary -.->|"5. Replica cambios a la otra región"| n_db_secondary
  n_docs_primary -.->|"5. Replica cada documento nuevo"| n_docs_secondary
  n_backup_plan --o|"6. Respalda según el plan"| n_db_primary
  n_backup_plan --o|"6. Respalda según el plan"| n_docs_primary
  n_alb_b -->|"7. Atiende tras la conmutación"| n_app_b
  n_app_b ==>|"8. Usa la base promovida"| n_db_secondary
  n_app_b ==>|"8. Lee los documentos replicados"| n_docs_secondary
  classDef slot stroke-dasharray: 6 4,stroke-width:2px
  class n_dns,n_backup_plan,n_db_primary,n_db_secondary,n_docs_primary,n_docs_secondary slot
```

## Respuestas

### Casillero `dns`

> Resuelve el nombre del sistema hacia la región que está sana: chequea la principal y, si falla, responde con la secundaria.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Route 53 (`route53`) | 🟢 Óptimo | `survive-region`, `rto-hour`, `low-cost` | Con un enrutamiento de conmutación por error y chequeos de salud, el DNS responde con el registro primario mientras esté sano y con el secundario cuando deja de estarlo, sin intervención manual. Cobra por zona, consultas y chequeos. | [1](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover.html) [2](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-failover.html) |
| AWS Global Accelerator (`global-accelerator`) | 🟠 Aceptable | `low-cost` | También dirige el tráfico a la región sana con chequeos de salud y conmuta más rápido porque no depende de cachés de DNS. Pero suma un cargo fijo por hora y un recargo por tráfico que este back office, con pocos usuarios, no necesita. | [1](https://docs.aws.amazon.com/global-accelerator/latest/dg/what-is-global-accelerator.html) |
| Amazon CloudFront (`cloudfront`) | 🔴 Incorrecto | — | Tiene conmutación entre orígenes, pero solo para pedidos GET, HEAD y OPTIONS: las altas de reclamos de los operadores no conmutarían. |  |

Pistas:

1. Los usuarios llegan por un nombre: algo tiene que responder con otra dirección cuando la principal cae.
2. Buscá chequeos de salud combinados con un enrutamiento de conmutación por error.

### Casillero `backup-plan`

> Políticas centrales de respaldo: programa copias de la base y los documentos, las duplica en otra región y las protege contra borrados.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Backup (`backup`) | 🟢 Óptimo | `central-backups`, `survive-region` | Un plan de respaldo define frecuencia, retención y copia a una bóveda en otra región para todos los recursos asignados, desde un solo lugar. Con el bloqueo de bóveda, nadie (ni un administrador) puede borrar copias antes de que venza su retención. | [1](https://docs.aws.amazon.com/aws-backup/latest/devguide/whatisbackup.html) [2](https://docs.aws.amazon.com/aws-backup/latest/devguide/cross-region-backup.html) [3](https://docs.aws.amazon.com/aws-backup/latest/devguide/vault-lock.html) |
| AWS Lambda (`lambda`) | 🟠 Aceptable | `central-backups` | Funciones programadas pueden sacar instantáneas de cada recurso y copiarlas a otra región, pero cada tipo de recurso necesita su propio código, la retención y los reportes de cumplimiento son tuyos, y no hay un bloqueo que impida borrar copias. | [1](https://docs.aws.amazon.com/lambda/latest/dg/welcome.html) |
| AWS Storage Gateway (`storage-gateway`) | 🔴 Incorrecto | — | Conecta almacenamiento de un centro de datos propio con la nube; no define políticas de respaldo para los recursos que ya están en la nube. |  |
| AWS Config (`config`) | 🔴 Incorrecto | — | Puede evaluar si los recursos tienen respaldo, pero no hace las copias ni las duplica en otra región. |  |

Pistas:

1. Buscá un servicio que centralice planes de respaldo para muchos tipos de recursos.
2. Las copias tienen que quedar en una bóveda de otra región, protegidas contra borrados.

### Casillero `db-primary`

> Base relacional de pólizas y reclamos en la región principal, con réplica continua hacia otra región.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Aurora (`aurora`) | 🟢 Óptimo | `rpo-minutes`, `rto-hour`, `survive-region` | Como base global, replica los cambios a clústeres secundarios en otras regiones con infraestructura dedicada y una latencia típica menor a un segundo, y admite conmutación administrada a la región secundaria: cumple holgadamente un RPO de minutos. | [1](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database.html) [2](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database-disaster-recovery.html) |
| Amazon RDS (`rds`) | 🟠 Aceptable | `rto-hour` | Una réplica de lectura en otra región también recibe los cambios de forma asíncrona. Pero para conmutar hay que promoverla a mano, queda como una base independiente y hay que reconfigurar la aplicación: más pasos manuales para cumplir la hora. | [1](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ReadRepl.XRgn.html) |
| Amazon DynamoDB (`dynamodb`) | 🔴 Incorrecto | — | Tiene tablas globales entre regiones, pero es una base NoSQL: no sirve para un modelo relacional de pólizas y reclamos sin reescribir la aplicación. |  |
| Amazon Redshift (`redshift`) | 🔴 Incorrecto | — | Es un data warehouse para análisis, no la base transaccional donde los operadores cargan reclamos. |  |

Pistas:

1. Buscá un motor relacional con una opción de base global entre regiones.

### Casillero `db-secondary`

> Copia de la base en la región secundaria: recibe los cambios en forma continua y se promueve si cae la principal.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Aurora (`aurora`) | 🟢 Óptimo | `rpo-minutes`, `rto-hour`, `survive-region` | Es el clúster secundario de la base global: de solo lectura mientras todo anda bien y promovible a principal ante la pérdida de la región, con datos atrasados típicamente menos de un segundo. | [1](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database-disaster-recovery.html) |
| Amazon RDS (`rds`) | 🟠 Aceptable | `rto-hour` | Una réplica de lectura entre regiones cumple el RPO, pero la promoción es manual y después hay que apuntar la aplicación a la nueva base. | [1](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ReadRepl.XRgn.html) |
| AWS Backup (`backup`) | 🔴 Incorrecto | viola `rpo-minutes` | Restaurar la base desde copias periódicas duplicadas en esta región sirve como último recurso, pero perderías todo lo ocurrido desde la última copia: mucho más que unos minutos. |  |
| Amazon DynamoDB (`dynamodb`) | 🔴 Incorrecto | — | No es relacional: la aplicación no podría usarla como copia de la base principal. |  |

Pistas:

1. Es el mismo motor que la base principal, como segunda pieza de una misma base global.

### Casillero `docs-primary`

> Almacén durable de los documentos escaneados de cada reclamo, con copia automática de cada documento nuevo a otra región.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon S3 (`s3`) | 🟢 Óptimo | `survive-region`, `low-cost` | Almacenamiento de objetos con replicación entre regiones: cada objeto nuevo se copia en forma asíncrona a un bucket de otra región. Requiere el control de versiones activado en ambos y cobra por lo guardado, sin servidores. | [1](https://docs.aws.amazon.com/AmazonS3/latest/userguide/replication.html) [2](https://docs.aws.amazon.com/AmazonS3/latest/userguide/replication-what-is-isnot-replicated.html) |
| Amazon EFS (`efs`) | 🟠 Aceptable | `low-cost` | Un sistema de archivos compartido también se puede replicar a otra región, pero se monta desde el cómputo y cuesta más por GB que el almacenamiento de objetos para documentos que casi nunca se vuelven a leer. | [1](https://docs.aws.amazon.com/efs/latest/ug/efs-replication.html) |
| Amazon EBS (`ebs`) | 🔴 Incorrecto | — | Es un disco de una sola zona atado a una instancia: no lo comparten las tareas de la aplicación ni se replica solo a otra región. |  |
| AWS Storage Gateway (`storage-gateway`) | 🔴 Incorrecto | — | Sirve para acceder desde un centro de datos propio a almacenamiento en la nube; acá no hay nada en un centro de datos propio. |  |

Pistas:

1. Los documentos son archivos enteros que se suben y se leen por la aplicación: buscá almacenamiento de objetos.

### Casillero `docs-secondary`

> Destino de la copia de los documentos en la región secundaria; casi nunca se lee, así que conviene guardarlo en una clase más barata.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon S3 (`s3`) | 🟢 Óptimo | `survive-region`, `low-cost` | Es el bucket de destino de la replicación entre regiones. La regla de replicación puede guardar las copias en una clase de almacenamiento distinta, más barata para datos que solo se leen en una contingencia. | [1](https://docs.aws.amazon.com/AmazonS3/latest/userguide/replication.html) [2](https://docs.aws.amazon.com/AmazonS3/latest/userguide/storage-class-intro.html) |
| Amazon EFS (`efs`) | 🟠 Aceptable | `low-cost` | Es el destino si en la principal usaste un sistema de archivos replicado, pero cuesta más por GB que guardar copias de objetos en una clase de acceso poco frecuente. | [1](https://docs.aws.amazon.com/efs/latest/ug/efs-replication.html) |
| Amazon EBS (`ebs`) | 🔴 Incorrecto | — | Un disco atado a una instancia no puede ser destino de una replicación entre regiones. |  |
| Amazon FSx (`fsx`) | 🔴 Incorrecto | — | Son sistemas de archivos especializados (Windows, Lustre, NetApp, ZFS); no son el destino de la replicación de documentos guardados como objetos. |  |

Pistas:

1. Tiene que ser el mismo tipo de almacenamiento que el origen.

## Referencias

- [Opciones de recuperación ante desastres en la nube](https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html)
