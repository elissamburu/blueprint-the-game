<!-- Archivo generado por pnpm content:gen a partir de scenario.yaml. No se edita a mano. -->

# Pronóstico semanal de demanda para una cadena de supermercados

> ⚠️ **Spoilers:** esta ficha contiene las respuestas del escenario. Si lo querés jugar, no sigas leyendo.

Un modelo propio que se reentrena cada semana con las ventas, se sirve detrás de un endpoint y avisa cuando los datos cambian.

| Campo | Valor |
|---|---|
| Id | `prediccion-de-demanda-con-ml` |
| Versión | 1 |
| Estado | beta |
| Nivel | 300 |
| Áreas | `ml`, `data` |
| Duración estimada | 14 min |
| Autores | @elissamburu |
| Paleta | auto |

## Contexto

Una cadena de **60 supermercados** quiere pronosticar cuántas unidades de cada producto va a
vender cada sucursal la semana siguiente, para ajustar los pedidos de reposición.

Las cajas de las sucursales suben **todas las noches** un archivo con las ventas del día.
Una vez por semana, esas ventas se limpian, se cruzan con el calendario de feriados y
promociones, y con ese dataset se **entrena y evalúa** un modelo propio de pronóstico. El
código de entrenamiento e inferencia lo escribió el equipo y lo empaqueta en contenedores;
el entrenamiento tarda **más de una hora**.

Si la nueva versión del modelo mejora las métricas de la anterior, se despliega detrás de un
**endpoint** que consulta el sistema de reposición de las sucursales. Cuando los datos que
recibe el modelo empiezan a parecerse poco a los del entrenamiento (una promoción nueva, una
sucursal que abre), el equipo quiere **enterarse en el día**.

El equipo de datos son tres personas que saben de modelos, no de infraestructura. Auditoría
pidió que cada etapa tenga **solo los permisos que necesita** y que no haya claves de acceso
guardadas en el código.

## Objetivos

| Id | Tipo | Categoría | Objetivo |
|---|---|---|---|
| `no-servers` | Restricción | operations | No administrar servidores, clústeres ni sistemas operativos para preparar datos, entrenar ni servir el modelo. |
| `least-privilege` | Restricción | security | Cada etapa usa credenciales temporales con permisos solo sobre sus datos y acciones; nada de claves fijas en el código. |
| `reproducible` | Meta | operations | Cada versión del modelo se puede reproducir: con qué datos, qué código y qué métricas se entrenó, y sin pasos manuales. |
| `drift-alert` | Meta | performance | Si los datos que recibe el modelo se alejan de los del entrenamiento, el equipo se entera en el día sin mirar tableros. |
| `simple-ops` | Meta | team | Un equipo chico de ciencia de datos: pocas piezas para configurar y servicios que se integran entre sí. |

## Diagrama con las respuestas óptimas

Los casilleros tienen borde punteado.

```mermaid
flowchart LR
  n_stores{{"Cajas de las sucursales"}}
  n_data_team(["Equipo de datos"])
  n_replenishment{{"Sistema de reposición"}}
  subgraph g_cloud["Nube"]
    n_scheduler["Amazon EventBridge"]
    n_metrics["Amazon CloudWatch"]
    n_sales_store["Amazon S3"]
    n_data_prep["AWS Glue"]
    n_stage_roles["AWS IAM"]
    n_orchestrator["AWS Step Functions"]
    n_image_registry["Amazon ECR"]
    n_training["Amazon SageMaker AI"]
    n_endpoint["Amazon SageMaker AI"]
    n_drift_check["AWS Lambda / Amazon SageMaker AI"]
    n_notify["Amazon SNS"]
  end
  n_stores ==>|"1. Sube las ventas del día"| n_sales_store
  n_scheduler --o|"2. Dispara el flujo semanal"| n_orchestrator
  n_orchestrator --o|"3. Lanza la preparación"| n_data_prep
  n_stage_roles --o|"3. Credenciales temporales"| n_data_prep
  n_data_prep ==>|"4. Escribe el dataset versionado"| n_sales_store
  n_orchestrator --o|"5. Lanza entrenamiento y evaluación"| n_training
  n_stage_roles --o|"5. Credenciales temporales"| n_training
  n_image_registry ==>|"6. Imagen de entrenamiento"| n_training
  n_training ==>|"6. Lee el dataset y guarda el modelo"| n_sales_store
  n_orchestrator --o|"7. Despliega si mejoró"| n_endpoint
  n_image_registry ==>|"8. Imagen de inferencia"| n_endpoint
  n_replenishment -->|"9. Pide el pronóstico"| n_endpoint
  n_endpoint ==>|"10. Captura pedidos y respuestas"| n_sales_store
  n_scheduler --o|"11. Dispara el control diario"| n_drift_check
  n_drift_check ==>|"12. Lee la muestra y la línea base"| n_sales_store
  n_drift_check --o|"13. Publica el desvío como métrica"| n_metrics
  n_metrics -.->|"14. La alarma supera el umbral"| n_notify
  n_notify -.->|"15. Avisa al equipo"| n_data_team
  classDef slot stroke-dasharray: 6 4,stroke-width:2px
  class n_sales_store,n_data_prep,n_stage_roles,n_orchestrator,n_image_registry,n_training,n_endpoint,n_drift_check,n_notify slot
```

## Respuestas

### Casillero `sales-store`

> Almacén durable y versionado de las ventas crudas, el dataset preparado, los artefactos del modelo y los datos capturados.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon S3 (`s3`) | 🟢 Óptimo | `no-servers`, `reproducible` | Almacenamiento de objetos sin servidores que es la fuente y el destino natural de los trabajos de preparación y entrenamiento. Con el versionado activado, cada versión del dataset queda guardada y se puede volver a la exacta con la que se entrenó un modelo. | [1](https://docs.aws.amazon.com/AmazonS3/latest/userguide/Versioning.html) [2](https://docs.aws.amazon.com/sagemaker/latest/dg/how-it-works-training.html) |
| Amazon EBS (`ebs`) | 🔴 Incorrecto | viola `no-servers` | Es un disco en bloque que se conecta a una instancia: necesitás un servidor para escribir y leer, y no lo comparten la preparación, el entrenamiento y el endpoint. |  |
| Amazon EFS (`efs`) | 🔴 Incorrecto | — | Es un sistema de archivos que se monta desde cómputo dentro de una red; las cajas no pueden subir directo y no trae versionado de cada archivo. |  |
| Amazon Redshift (`redshift`) | 🔴 Incorrecto | — | Es un data warehouse para análisis con SQL. Sirve para reportes, pero no es donde se guardan archivos crudos, artefactos del modelo ni datos capturados del endpoint. |  |
| Amazon DynamoDB (`dynamodb`) | 🔴 Incorrecto | — | Es una base clave-valor con ítems chicos; no está pensada para guardar archivos de ventas ni artefactos de modelos. |  |

Pistas:

1. Todos los trabajos del diagrama leen y escriben archivos acá.
2. Buscá almacenamiento de objetos que guarde versiones anteriores de cada archivo.

### Casillero `data-prep`

> ETL sin servidores que limpia y cruza las ventas, escribe el dataset preparado y registra su esquema en un catálogo de tablas.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Glue (`glue`) | 🟢 Óptimo | `no-servers`, `reproducible`, `simple-ops` | Ejecuta trabajos de Spark sin servidores, cobra mientras corre el trabajo y registra las tablas en su catálogo de datos, que también pueden consultar los analistas. Se lanza desde un orquestador y espera a que termine, como un paso más del flujo semanal. | [1](https://docs.aws.amazon.com/glue/latest/dg/what-is-glue.html) [2](https://docs.aws.amazon.com/step-functions/latest/dg/connect-glue.html) |
| Amazon EMR (`emr`) | 🟠 Aceptable | `simple-ops` | Su opción sin servidores corre los mismos trabajos de Spark sin clúster que operar, pero tenés que elegir versión de la plataforma y configurar la aplicación, y el catálogo de tablas es otra pieza: más configuración que un ETL sin servidores con catálogo integrado para un lote semanal. | [1](https://docs.aws.amazon.com/emr/latest/EMR-Serverless-UserGuide/emr-serverless.html) |
| Amazon SageMaker AI (`sagemaker-ai`) | 🟠 Aceptable | `simple-ops` | Sus trabajos de procesamiento preparan datos sin servidores y encajan bien en un flujo de ML, pero no registran el esquema en un catálogo de tablas compartido: tendrías que sumar otra pieza para que los analistas encuentren y consulten el dataset. | [1](https://docs.aws.amazon.com/sagemaker/latest/dg/processing-job.html) |
| Amazon EC2 (`ec2`) | 🔴 Incorrecto | viola `no-servers` | Podrías correr Spark en instancias propias, pero tendrías que administrar sistema operativo, parches y el escalado del clúster. |  |
| AWS Lambda (`lambda`) | 🔴 Incorrecto | — | Cada ejecución tiene un tiempo máximo de 15 minutos y memoria acotada: no es el motor para cruzar todo el histórico de ventas de la cadena. |  |
| Amazon Data Firehose (`data-firehose`) | 🔴 Incorrecto | — | Entrega flujos de datos a destinos con transformaciones registro por registro; no hace cruces ni agregaciones sobre todo el histórico. |  |

Pistas:

1. Buscá un servicio de ETL sin servidores que además tenga un catálogo de tablas.

### Casillero `stage-roles`

> Identidades que asume cada etapa, con credenciales temporales y permisos solo sobre sus datos y acciones.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS IAM (`iam`) | 🟢 Óptimo | `least-privilege` | Un rol por etapa (preparación, orquestación, entrenamiento, endpoint) entrega credenciales temporales al servicio que lo asume. Cada política da acceso solo a los prefijos de datos y a las acciones de esa etapa, sin claves guardadas en el código. | [1](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles.html) [2](https://docs.aws.amazon.com/sagemaker/latest/dg/sagemaker-roles.html) [3](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html) |
| AWS Secrets Manager (`secrets-manager`) | 🔴 Incorrecto | viola `least-privilege` | Guardar ahí las claves de acceso de un usuario no las vuelve temporales: siguen siendo credenciales de larga duración, y si todas las etapas usan la misma, todas tienen los mismos permisos. |  |
| AWS IAM Identity Center (`iam-identity-center`) | 🔴 Incorrecto | — | Da acceso a las personas del equipo a las cuentas con su usuario corporativo; no es la identidad que asume un trabajo de entrenamiento o un endpoint. |  |
| Amazon Cognito (`cognito`) | 🔴 Incorrecto | — | Administra usuarios finales de aplicaciones web y móviles; no da permisos a los servicios que corren cada etapa. |  |
| AWS KMS (`kms`) | 🔴 Incorrecto | — | Administra las claves de cifrado de los datos. Ayuda a protegerlos, pero no define qué puede hacer cada etapa. |  |

Pistas:

1. Cada servicio asume una identidad y recibe credenciales que vencen solas.
2. Una por etapa, cada una con su propia política.

### Casillero `orchestrator`

> Flujo de trabajo sin servidores que encadena preparación, entrenamiento, evaluación y despliegue, con condiciones y reintentos.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Step Functions (`step-functions`) | 🟢 Óptimo | `no-servers`, `reproducible`, `simple-ops` | Tiene integraciones optimizadas que lanzan el trabajo de ETL y el de entrenamiento y esperan a que terminen, una condición sobre las métricas para decidir el despliegue y un historial de cada ejecución. No hay servidores y el flujo queda versionado como código. | [1](https://docs.aws.amazon.com/step-functions/latest/dg/connect-sagemaker.html) [2](https://docs.aws.amazon.com/step-functions/latest/dg/connect-glue.html) |
| Amazon SageMaker AI (`sagemaker-ai`) | 🟠 Aceptable | `simple-ops` | Sus pipelines nativos registran el linaje de punta a punta y tienen pasos de entrenamiento, condición y registro del modelo, pero no tienen un paso nativo para el ETL de este diagrama: lo tendrías que lanzar con una función o con un paso de espera por aviso externo. | [1](https://docs.aws.amazon.com/sagemaker/latest/dg/build-and-manage-steps-types.html) |
| AWS Lambda (`lambda`) | 🔴 Incorrecto | — | Una función que lance cada paso y espere su resultado choca con el máximo de 15 minutos por ejecución: el entrenamiento dura más y el estado del flujo se perdería. |  |
| AWS CodePipeline (`codepipeline`) | 🔴 Incorrecto | — | Automatiza la entrega de cambios de código (fuente, compilación, despliegue); no está pensado para coordinar un reentrenamiento semanal con datos y condiciones sobre las métricas del modelo. |  |
| Amazon SQS (`sqs`) | 🔴 Incorrecto | — | Una cola guarda mensajes para que alguien los procese; no coordina pasos, no espera trabajos largos ni decide según las métricas. |  |

Pistas:

1. Buscá un orquestador de pasos con estado que sepa esperar trabajos largos.
2. Tiene que poder lanzar tanto el ETL como el entrenamiento sin código intermedio.

### Casillero `image-registry`

> Registro privado de imágenes de contenedor con el código propio de entrenamiento e inferencia, versionadas por etiqueta.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon ECR (`ecr`) | 🟢 Óptimo | `reproducible`, `no-servers`, `least-privilege` | Registro de contenedores administrado de donde los trabajos de entrenamiento y el endpoint descargan las imágenes propias. Cada versión queda con su etiqueta y su digest, y el acceso se controla con políticas por repositorio. | [1](https://docs.aws.amazon.com/AmazonECR/latest/userguide/what-is-ecr.html) [2](https://docs.aws.amazon.com/sagemaker/latest/dg/docker-containers.html) |
| Amazon S3 (`s3`) | 🔴 Incorrecto | — | Podés guardar un archivo con la imagen exportada, pero el entrenamiento y el endpoint descargan imágenes de un registro de contenedores, no de un almacén de objetos. |  |
| AWS CodeBuild (`codebuild`) | 🔴 Incorrecto | — | Puede construir la imagen a partir del código, pero no la almacena para que otros servicios la descarguen. |  |
| Amazon ECS (`ecs`) | 🔴 Incorrecto | — | Orquesta y ejecuta contenedores; no es el registro donde se guardan las imágenes. |  |

Pistas:

1. Es donde quedan las imágenes después de construirlas.

### Casillero `training`

> Entrena y evalúa el modelo en cómputo que existe solo durante la ejecución y registra cada versión con sus métricas.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon SageMaker AI (`sagemaker-ai`) | 🟢 Óptimo | `no-servers`, `reproducible`, `simple-ops` | Los trabajos de entrenamiento crean la capacidad, corren tu imagen con los datos del almacén y la liberan al terminar: pagás solo esas horas. El registro de modelos guarda cada versión con sus métricas y su estado de aprobación antes de desplegarla. | [1](https://docs.aws.amazon.com/sagemaker/latest/dg/how-it-works-training.html) [2](https://docs.aws.amazon.com/sagemaker/latest/dg/model-registry.html) |
| AWS Batch (`batch`) | 🟠 Aceptable | `reproducible`, `simple-ops` | Con capacidad sin servidores puede correr el contenedor de entrenamiento como un trabajo por lotes, pero no guarda métricas, artefactos ni versiones del modelo: el seguimiento de experimentos y la aprobación los tenés que armar vos. | [1](https://docs.aws.amazon.com/batch/latest/userguide/fargate.html) |
| Amazon EC2 (`ec2`) | 🔴 Incorrecto | viola `no-servers` | Entrenar en instancias propias funciona, pero tenés que administrar el sistema operativo, los drivers y apagarlas al terminar. |  |
| Amazon Bedrock (`bedrock`) | 🔴 Incorrecto | — | Ofrece y personaliza modelos fundacionales generativos; no entrena desde cero un modelo propio de pronóstico con tu código. |  |
| AWS Glue (`glue`) | 🔴 Incorrecto | — | Es un ETL: prepara datos, pero no entrena ni registra versiones de modelos. |  |

Pistas:

1. Buscá la plataforma de aprendizaje automático que crea la capacidad solo mientras entrena.

### Casillero `endpoint`

> Sirve la versión aprobada del modelo detrás de un endpoint HTTPS y captura una muestra de los pedidos y respuestas.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon SageMaker AI (`sagemaker-ai`) | 🟢 Óptimo | `no-servers`, `drift-alert`, `simple-ops` | Despliega el modelo aprobado en un endpoint de tiempo real administrado, con escalado automático, y puede capturar los pedidos y respuestas en el almacén de objetos para compararlos después con los datos de entrenamiento. | [1](https://docs.aws.amazon.com/sagemaker/latest/dg/realtime-endpoints.html) [2](https://docs.aws.amazon.com/sagemaker/latest/dg/model-monitor-data-capture.html) |
| AWS Lambda (`lambda`) | 🟠 Aceptable | `drift-alert`, `simple-ops` | Una función con el modelo empaquetado en una imagen de contenedor puede responder pronósticos sin servidores, pero perdés la captura de datos integrada y el despliegue directo desde el registro de modelos: los tenés que programar vos. | [1](https://docs.aws.amazon.com/lambda/latest/dg/images-create.html) |
| Amazon EC2 (`ec2`) | 🔴 Incorrecto | viola `no-servers` | Un servidor de inferencia propio funciona, pero tenés que administrar instancias, parches y escalado. |  |
| Amazon Bedrock (`bedrock`) | 🔴 Incorrecto | — | Sirve modelos fundacionales generativos; no está pensado para servir un modelo tabular de pronóstico entrenado por el equipo. |  |
| Amazon API Gateway (`apigateway`) | 🔴 Incorrecto | — | Expone APIs, pero no ejecuta el modelo: necesitaría algo detrás que haga la inferencia. |  |

Pistas:

1. Es la misma plataforma donde entrenaste y registraste el modelo.

### Casillero `drift-check`

> Tarea programada que compara los datos capturados del endpoint con la línea base del entrenamiento y publica el desvío como métrica.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Lambda (`lambda`) | 🟢 Óptimo | `no-servers`, `drift-alert`, `simple-ops` | Una función disparada por un programa compara la muestra capturada con la línea base del entrenamiento y publica el desvío como métrica personalizada. Es uno de los patrones que AWS recomienda para reemplazar el monitor de modelos integrado, que ya no acepta clientes nuevos. | [1](https://docs.aws.amazon.com/sagemaker/latest/dg/model-monitor-availability-change.html) [2](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/publishingMetrics.html) |
| Amazon SageMaker AI (`sagemaker-ai`) | 🟢 Óptimo | `no-servers`, `drift-alert` | Un trabajo de procesamiento programado puede correr la misma comparación con tu propio contenedor, sin servidores, y publicar el desvío como métrica. AWS lo propone como alternativa al monitor de modelos integrado, que ya no acepta clientes nuevos. | [1](https://docs.aws.amazon.com/sagemaker/latest/dg/model-monitor-availability-change.html) [2](https://docs.aws.amazon.com/sagemaker/latest/dg/processing-job.html) |
| Amazon CloudWatch (`cloudwatch`) | 🔴 Incorrecto | — | Guarda métricas y dispara alarmas, pero no lee los datos capturados ni calcula su distribución: alguien tiene que calcular el desvío y publicarlo como métrica. |  |
| AWS X-Ray (`x-ray`) | 🔴 Incorrecto | — | Traza pedidos entre servicios para encontrar demoras; no analiza la distribución de los datos que recibe el modelo. |  |
| AWS CloudTrail (`cloudtrail`) | 🔴 Incorrecto | — | Registra las llamadas a la API de AWS para auditoría; no mira el contenido de los pedidos al modelo. |  |

Pistas:

1. Alguien tiene que leer la muestra capturada, compararla con la línea base y publicar un número.
2. Corre unos minutos por día: cómputo por evento o un trabajo que se apaga al terminar.

### Casillero `notify`

> Canal que recibe la alarma de desvío y avisa al equipo por correo o mensaje en el momento.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon SNS (`sns`) | 🟢 Óptimo | `drift-alert`, `simple-ops` | Las alarmas de métricas publican directamente en un tema, que reparte el aviso a todas sus suscripciones (correo, mensajes, otros sistemas) en el momento. | [1](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/AlarmThatSendsEmail.html) [2](https://docs.aws.amazon.com/sns/latest/dg/welcome.html) |
| Amazon SQS (`sqs`) | 🔴 Incorrecto | — | Retiene el mensaje hasta que un consumidor lo lea; nadie del equipo se entera si no hay un programa leyendo la cola. |  |
| Amazon MQ (`mq`) | 🔴 Incorrecto | — | Es un broker de mensajería para aplicaciones con protocolos estándar; no avisa a personas por correo y suma un broker que dimensionar. |  |

Pistas:

1. Buscá publicación y suscripción: un aviso, muchos destinatarios.

## Referencias

- [Orquestar flujos de aprendizaje automático con Step Functions y SageMaker AI](https://docs.aws.amazon.com/step-functions/latest/dg/connect-sagemaker.html)
- [Roles de ejecución de SageMaker AI](https://docs.aws.amazon.com/sagemaker/latest/dg/sagemaker-roles.html)
