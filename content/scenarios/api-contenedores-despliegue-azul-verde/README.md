<!-- Archivo generado por pnpm content:gen a partir de scenario.yaml. No se edita a mano. -->

# Una API de venta de entradas que se despliega varias veces por día

> ⚠️ **Spoilers:** esta ficha contiene las respuestas del escenario. Si lo querés jugar, no sigas leyendo.

Cada commit se compila, se prueba y llega a producción en azul/verde, con vuelta atrás automática si suben los errores.

| Campo | Valor |
|---|---|
| Id | `api-contenedores-despliegue-azul-verde` |
| Versión | 1 |
| Estado | beta |
| Nivel | 300 |
| Áreas | `devops`, `containers` |
| Duración estimada | 14 min |
| Autores | @elissamburu |
| Paleta | auto |

## Contexto

Una empresa de **venta de entradas** para recitales y partidos atiende su web y su app con
una **API empaquetada en contenedores**. El equipo sube cambios **varias veces por día** a
su repositorio Git y quiere que cada commit:

- se **compile y se pruebe** automáticamente;
- genere una **imagen de contenedor** que se guarde en un registro **privado** de la cuenta;
- llegue a producción con un despliegue **azul/verde**: la versión nueva se levanta al lado
  de la actual y recibe tráfico recién cuando está lista.

Cuando sale a la venta un recital grande, un error en producción cuesta caro: si las
**alarmas de errores** se disparan durante un despliegue, el sistema tiene que **volver
solo** a la versión anterior. Y desde el último incidente hay una regla: **nadie despliega
a mano**.

El equipo de plataforma son tres personas: no quieren servidores de integración continua
ni nodos que parchear.

## Objetivos

| Id | Tipo | Categoría | Objetivo |
|---|---|---|---|
| `no-manual-deploys` | Restricción | operations | Nadie despliega a mano: cada commit recorre el mismo camino automatizado hasta producción. |
| `auto-rollback` | Restricción | availability | Si las alarmas de errores se disparan durante un despliegue, se vuelve a la versión anterior sin intervención humana. |
| `private-images` | Restricción | security | Las imágenes se guardan en un registro privado de la cuenta, con acceso controlado por permisos. |
| `zero-downtime` | Meta | availability | Los clientes no notan los despliegues: la versión nueva recibe tráfico recién cuando está sana. |
| `managed-ops` | Meta | operations | Equipo chico: servicios administrados, sin servidores de compilación ni nodos que parchear. |

## Diagrama con las respuestas óptimas

Los casilleros tienen borde punteado.

```mermaid
flowchart LR
  n_devs(["Equipo de desarrollo"])
  n_repo{{"Repositorio Git"}}
  n_buyers(["Compradores de entradas"])
  subgraph g_cloud["Nube"]
    n_pipeline["AWS CodePipeline"]
    n_build["AWS CodeBuild"]
    n_registry["Amazon ECR"]
    n_orchestrator["Amazon ECS"]
    n_capacity["AWS Fargate"]
    n_deployer["AWS CodeDeploy / Amazon ECS"]
    n_balancer["Application Load Balancer"]
    n_alarms["Amazon CloudWatch"]
  end
  n_devs -->|"1. Sube un commit"| n_repo
  n_repo -.->|"2. Avisa del cambio"| n_pipeline
  n_pipeline --o|"3. Compila y prueba"| n_build
  n_build ==>|"4. Publica la imagen versionada"| n_registry
  n_pipeline --o|"5. Pide el despliegue"| n_deployer
  n_deployer --o|"6. Crea las tareas verdes"| n_orchestrator
  n_orchestrator ==>|"7. Descarga la imagen"| n_registry
  n_orchestrator --o|"7. Ubica las tareas"| n_capacity
  n_deployer --o|"8. Mueve el tráfico a verde"| n_balancer
  n_buyers -->|"9. Compra entradas"| n_balancer
  n_balancer -->|"10. Reparte los pedidos"| n_capacity
  n_balancer ==>|"11. Métricas de errores HTTP"| n_alarms
  n_alarms --o|"12. Si suena, vuelve a azul"| n_deployer
  classDef slot stroke-dasharray: 6 4,stroke-width:2px
  class n_pipeline,n_build,n_registry,n_orchestrator,n_capacity,n_deployer,n_balancer,n_alarms slot
```

## Respuestas

### Casillero `pipeline`

> Detecta cada commit y encadena las etapas de origen, compilación y despliegue, sin pasos manuales.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS CodePipeline (`codepipeline`) | 🟢 Óptimo | `no-manual-deploys`, `managed-ops` | Un servicio de entrega continua administrado modela el camino como etapas (origen, compilación, despliegue) que se disparan solas con cada cambio en el repositorio. No hay servidor que operar y cada ejecución queda registrada, así que el único camino a producción es el automatizado. | [1](https://docs.aws.amazon.com/codepipeline/latest/userguide/welcome.html) [2](https://docs.aws.amazon.com/codepipeline/latest/userguide/tutorials-ecs-ecr-codedeploy.html) |
| AWS CodeDeploy (`codedeploy`) | 🔴 Incorrecto | — | Sabe desplegar y mover tráfico, pero no detecta commits ni compila: es una etapa del camino, no quien lo orquesta. |  |
| Amazon EventBridge (`eventbridge`) | 🔴 Incorrecto | — | Puede reaccionar a un evento del repositorio, pero no modela etapas con su estado, sus artefactos y su historial. |  |
| AWS Step Functions (`step-functions`) | 🔴 Incorrecto | — | Orquesta pasos con estado, pero no trae integración con el repositorio ni etapas de compilación y despliegue: tendrías que programar y mantener todo eso. |  |

Pistas:

1. Buscá un servicio que modele el camino completo como etapas que se disparan con cada cambio.
2. Es el director de orquesta: no compila ni despliega, llama a quienes lo hacen.

### Casillero `build`

> Compila el código, corre las pruebas y construye la imagen del contenedor en un entorno efímero.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS CodeBuild (`codebuild`) | 🟢 Óptimo | `no-manual-deploys`, `managed-ops` | Un servicio de compilación administrado levanta un entorno limpio por ejecución, corre las pruebas y puede construir y publicar la imagen en el registro privado. Cobra por minuto de compilación y no hay servidores que mantener. | [1](https://docs.aws.amazon.com/codebuild/latest/userguide/welcome.html) [2](https://docs.aws.amazon.com/codebuild/latest/userguide/sample-docker.html) |
| Amazon EC2 (`ec2`) | 🟠 Aceptable | `managed-ops` | Un servidor de integración continua propio en una instancia funciona, pero el equipo tiene que instalarlo, parchearlo, escalarlo y pagarlo aunque no haya compilaciones: justo lo que quería evitar. | [1](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/concepts.html) |
| AWS CodeDeploy (`codedeploy`) | 🔴 Incorrecto | — | Despliega una versión ya construida; no compila ni corre pruebas. |  |
| AWS CodePipeline (`codepipeline`) | 🔴 Incorrecto | — | Encadena las etapas, pero delega la compilación en otro servicio: por sí solo no compila nada. |  |
| AWS Lambda (`lambda`) | 🔴 Incorrecto | — | Cada invocación tiene un límite de 15 minutos y no está pensada para compilar y empaquetar imágenes de contenedor. |  |

Pistas:

1. La compilación corre en un entorno que se crea y se descarta en cada ejecución.

### Casillero `registry`

> Registro privado donde se publican las imágenes versionadas y desde donde se descargan al desplegar.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon ECR (`ecr`) | 🟢 Óptimo | `private-images`, `managed-ops` | Un registro de imágenes administrado y privado: el acceso se controla con permisos de la cuenta, las imágenes se guardan cifradas y se pueden escanear en busca de vulnerabilidades. El orquestador las descarga directamente desde ahí. | [1](https://docs.aws.amazon.com/AmazonECR/latest/userguide/what-is-ecr.html) [2](https://docs.aws.amazon.com/AmazonECR/latest/userguide/image-scanning.html) |
| Amazon S3 (`s3`) | 🔴 Incorrecto | — | Guarda objetos, pero no es un registro de imágenes: el orquestador no puede descargar una imagen de contenedor desde un bucket. |  |
| Amazon EFS (`efs`) | 🔴 Incorrecto | — | Es un sistema de archivos compartido; no implementa la API de un registro de imágenes. |  |

Pistas:

1. Tiene que hablar el mismo protocolo que usás para subir y bajar imágenes de contenedores.

### Casillero `orchestrator`

> Orquestador que mantiene corriendo las tareas de la API y las registra en el balanceador.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon ECS (`ecs`) | 🟢 Óptimo | `auto-rollback`, `zero-downtime`, `managed-ops` | El orquestador de contenedores propio de AWS no tiene plano de control que operar y se integra con los despliegues azul/verde: crea el conjunto de tareas nuevo, lo registra en un grupo de destino aparte y deja el anterior listo para volver atrás. | [1](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/Welcome.html) [2](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-type-bluegreen.html) |
| Amazon EKS (`eks`) | 🟠 Aceptable | `managed-ops` | Kubernetes administrado puede correr la API, pero el azul/verde con vuelta atrás por alarma requiere sumar y operar herramientas del ecosistema, y el equipo tiene que dominar Kubernetes: más piezas para un equipo de tres. | [1](https://docs.aws.amazon.com/eks/latest/userguide/what-is-eks.html) |
| AWS Batch (`batch`) | 🔴 Incorrecto | — | Planifica trabajos por lotes que terminan; no mantiene un servicio atendiendo pedidos detrás de un balanceador. |  |

Pistas:

1. Buscá el orquestador más simple de operar que se integre con despliegues azul/verde.

### Casillero `capacity`

> Capacidad de cómputo donde corren las tareas de la API, sin instancias que parchear.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Fargate (`fargate`) | 🟢 Óptimo | `managed-ops` | Corre las tareas sin servidores ni clústeres de instancias que administrar: cada tarea tiene su propio aislamiento y durante el azul/verde la capacidad extra para la versión nueva aparece sola, sin pensar en nodos. | [1](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/AWS_Fargate.html) [2](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/launch_types.html) |
| Amazon EC2 (`ec2`) | 🟠 Aceptable | `managed-ops` | Las tareas pueden correr en instancias propias del clúster, pero el equipo tiene que parchear el sistema operativo, actualizar el agente y dejar lugar para que convivan las dos versiones durante el despliegue. | [1](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/launch_types.html) |
| AWS Lambda (`lambda`) | 🔴 Incorrecto | — | Ejecuta funciones por evento; no es capacidad donde el orquestador pueda ubicar las tareas de un servicio. |  |

Pistas:

1. La regla del equipo: nada de nodos que parchear.

### Casillero `deployer`

> Controla el azul/verde: levanta la versión nueva, mueve el tráfico y vuelve atrás si suenan las alarmas.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS CodeDeploy (`codedeploy`) | 🟢 Óptimo | `auto-rollback`, `zero-downtime`, `no-manual-deploys` | Crea el conjunto de tareas de reemplazo, lo prueba por un listener de prueba, mueve el tráfico de producción (de una vez, por partes o en forma lineal) y, si una alarma asociada se dispara, revierte el despliegue automáticamente al conjunto original. | [1](https://docs.aws.amazon.com/codedeploy/latest/userguide/deployment-steps-ecs.html) [2](https://docs.aws.amazon.com/codedeploy/latest/userguide/deployments-rollback-and-redeploy.html) |
| Amazon ECS (`ecs`) | 🟢 Óptimo | `auto-rollback`, `zero-downtime`, `no-manual-deploys` | El orquestador también ofrece su propia estrategia azul/verde: levanta la revisión nueva al lado de la actual, la valida, mueve el tráfico del balanceador y mantiene la anterior durante un tiempo de espera para poder volver atrás. | [1](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-type-blue-green.html) [2](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-alarm-failure.html) |
| AWS CodePipeline (`codepipeline`) | 🔴 Incorrecto | — | Dispara la etapa de despliegue, pero no mueve tráfico entre versiones ni las vigila con alarmas. |  |
| AWS CodeBuild (`codebuild`) | 🔴 Incorrecto | — | Podría correr un script de despliegue, pero el cambio de tráfico y la vuelta atrás quedarían programados a mano. |  |

Pistas:

1. Necesitás algo que sepa alternar entre dos grupos de destino del balanceador.
2. Además de mover el tráfico, tiene que vigilar alarmas y deshacer el cambio solo.

### Casillero `balancer`

> Balanceador HTTP con dos grupos de destino (azul y verde) y un listener de producción y otro de prueba.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Application Load Balancer (`alb`) | 🟢 Óptimo | `zero-downtime`, `auto-rollback` | Un balanceador de capa 7 enruta HTTP hacia grupos de destino con chequeos de salud, y el despliegue azul/verde cambia sus listeners de un grupo al otro. Además publica métricas de códigos HTTP 5XX, las que se recomiendan para las alarmas de despliegue. | [1](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/introduction.html) [2](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-alarm-failure.html) |
| Network Load Balancer (`nlb`) | 🟠 Aceptable | `zero-downtime` | También se puede usar en un azul/verde, pero trabaja en capa 4: no ve los códigos HTTP de la API para alarmar sobre errores y, en la estrategia azul/verde del orquestador, cada cambio de tráfico suma unos minutos de espera. | [1](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-type-blue-green.html) |
| Amazon API Gateway (`apigateway`) | 🔴 Incorrecto | — | Publica y protege APIs, pero no tiene grupos de destino que el despliegue pueda alternar entre la versión azul y la verde. |  |
| Amazon CloudFront (`cloudfront`) | 🔴 Incorrecto | — | Es una red de entrega de contenido en el borde; no reparte tráfico entre tareas ni cambia de versión. |  |

Pistas:

1. Es la pieza que alterna el tráfico entre la versión vieja y la nueva.

### Casillero `alarms`

> Alarmas sobre la tasa de errores HTTP que deciden si el despliegue sigue o se revierte.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon CloudWatch (`cloudwatch`) | 🟢 Óptimo | `auto-rollback` | Las alarmas vigilan una métrica (por ejemplo, los errores 5XX del balanceador) contra un umbral; el controlador del despliegue las consulta y, si alguna entra en estado de alarma, revierte a la versión anterior. | [1](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/AlarmThatSendsEmail.html) [2](https://docs.aws.amazon.com/codedeploy/latest/userguide/deployments-rollback-and-redeploy.html) |
| AWS CloudTrail (`cloudtrail`) | 🔴 Incorrecto | — | Registra llamadas a la API de la cuenta para auditoría; no mide errores de la aplicación ni dispara alarmas. |  |
| AWS X-Ray (`x-ray`) | 🔴 Incorrecto | — | Sigue un pedido a través de los servicios para diagnosticar, pero el despliegue se revierte a partir de alarmas sobre métricas. |  |
| AWS Config (`config`) | 🔴 Incorrecto | — | Evalúa la configuración de los recursos; no mide la tasa de errores de la API. |  |

Pistas:

1. El despliegue necesita una señal binaria: todo bien o algo superó un umbral.

## Referencias

- [Despliegues azul/verde de Amazon ECS con CodeDeploy](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-type-bluegreen.html)
- [Pipeline con origen en ECR y despliegue de ECS con CodeDeploy](https://docs.aws.amazon.com/codepipeline/latest/userguide/tutorials-ecs-ecr-codedeploy.html)
