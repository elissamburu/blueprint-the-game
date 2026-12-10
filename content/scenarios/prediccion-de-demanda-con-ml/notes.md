# Notas del autor · prediccion-de-demanda-con-ml

## Intención pedagógica
- Recorre los cuatro dominios de MLA-C02: preparación de datos (almacén versionado + ETL con catálogo), desarrollo del modelo (entrenamiento efímero + registro de modelos), orquestación y despliegue (flujo semanal con condición sobre métricas, imágenes propias, endpoint) y operación/seguridad (control de desvío, alarma, aviso y un rol por etapa).
- **Orquestador**: Step Functions es óptimo porque lanza con `.sync` tanto el trabajo de Glue como el entrenamiento de SageMaker AI. SageMaker Pipelines queda naranja (`simple-ops`): tiene linaje y pasos de ML nativos, pero **no tiene un paso de Glue** y hay que lanzarlo con un paso Lambda o Callback (verificado en la lista de tipos de paso).
- **Control de desvío**: SageMaker Model Monitor **ya no acepta clientes nuevos** (página "Model Monitor availability change", consultada el 2026-12-10). Por eso el casillero no es "el monitor integrado" sino una tarea programada que compara la muestra capturada con la línea base y publica una métrica personalizada. AWS propone como reemplazo una función disparada por EventBridge o un trabajo de procesamiento de SageMaker AI (con Evidently): ambos son óptimos. CloudWatch es rojo en ese casillero para remarcar que la alarma no calcula el desvío.
- La captura de datos del endpoint (Data Capture) sigue siendo la fuente de la muestra en las soluciones de reemplazo que propone AWS.
- `iam` como casillero: un rol por etapa con credenciales temporales; Secrets Manager con claves de acceso fijas viola `least-privilege`.

## Decisiones de calibración discutibles
- **EMR (sin servidores) = naranja** en el ETL por `simple-ops`: más configuración (versión de la plataforma, aplicación) y el catálogo es otra pieza. Con EMR sobre EC2 violaría `no-servers`; la rationale habla del modo sin servidores.
- **SageMaker AI = naranja** en el ETL: los Processing jobs preparan datos, pero no registran el esquema en un catálogo compartido, que el rol pide.
- **AWS Batch = naranja** en el entrenamiento: con Fargate no hay servidores, pero no trae registro de métricas, artefactos ni aprobación.
- **Lambda = naranja** en el endpoint: sirve un modelo chico desde una imagen, pero sin captura de datos ni despliegue desde el registro.
- SageMaker AI aparece como óptimo en tres casilleros (entrenamiento, endpoint, control de desvío): es la plataforma central del examen; los roles distinguen cada capacidad.

## TODO(verificar)
- TODO(verificar): que la captura de datos del endpoint (`model-monitor-data-capture.html`) siga disponible para clientes nuevos aunque Model Monitor no acepte clientes nuevos. La página de reemplazo la usa ("Real-time endpoint (Data Capture)"), pero no lo dice explícitamente.
- TODO(verificar): que la URL `https://docs.aws.amazon.com/sagemaker/latest/dg/model-monitor-data-capture.html` siga respondiendo 200 (sección de Model Monitor).
- TODO(verificar): que el registro de modelos se considere parte de "entrenamiento" para el jugador; si confunde, separar un casillero de registro (ojo con el máximo de 10 casilleros del nivel 300).

## Fuentes verificadas (2026-12-10)
- Tipos de paso de SageMaker Pipelines (sin paso de Glue): https://docs.aws.amazon.com/sagemaker/latest/dg/build-and-manage-steps-types.html
- Model Monitor no acepta clientes nuevos; reemplazos con Lambda programada / Processing + CloudWatch + SNS: https://docs.aws.amazon.com/sagemaker/latest/dg/model-monitor-availability-change.html
- Step Functions + Glue con `.sync`: https://docs.aws.amazon.com/step-functions/latest/dg/connect-glue.html
- EMR Serverless (versión de la plataforma, aplicación, capacidad pre-inicializada): https://docs.aws.amazon.com/emr/latest/EMR-Serverless-UserGuide/emr-serverless.html
- Roles de ejecución de SageMaker AI: https://docs.aws.amazon.com/sagemaker/latest/dg/sagemaker-roles.html

## Pendiente
- [ ] Jugarlo en preview y medir el tiempo real (`estimatedMinutes`).
