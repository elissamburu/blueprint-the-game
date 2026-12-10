<!-- Archivo generado por pnpm content:gen a partir de scenario.yaml. No se edita a mano. -->

# Miles de reclamos de clientes, convertidos en datos para decidir dónde invertir

> ⚠️ **Spoilers:** esta ficha contiene las respuestas del escenario. Si lo querés jugar, no sigas leyendo.

Una distribuidora quiere clasificar y resumir los reclamos escritos y las llamadas grabadas, con un piloto chico que demuestre su valor antes de escalar.

| Campo | Valor |
|---|---|
| Id | `reclamos-resumen-ia` |
| Versión | 1 |
| Estado | beta |
| Nivel | 100 |
| Áreas | `ml` |
| Duración estimada | 6 min |
| Autores | @elissamburu |
| Paleta | auto |

## Contexto

Una **distribuidora de alimentos y bebidas** recibe unos **5.000 reclamos por mes**: la mitad
llega **por escrito** (formulario web y correo) y la otra mitad son **llamadas grabadas** del
centro de atención, todas en español.

Hoy nadie los lee completos. El comité de dirección tiene que decidir dónde invertir el año
que viene (logística, envases, atención) y quiere saber **de qué se queja la gente**, **qué
tan enojada está** y **por qué producto o región**.

La idea es **empezar chico**: procesar en lote un mes de reclamos, comparar el resultado con
lo que hoy hace a mano una analista y, **solo si el valor se demuestra**, ampliarlo. Los
nombres de las marcas propias son poco comunes y se pronuncian de muchas formas en las
llamadas.

La empresa no tiene científicos de datos ni quiere contratarlos para el piloto.

## Objetivos

| Id | Tipo | Categoría | Objetivo |
|---|---|---|---|
| `no-own-models` | Restricción | team | Sin entrenar ni hospedar modelos propios: solo servicios de IA ya entrenados. |
| `both-channels` | Restricción | operations | Analizar con el mismo criterio los reclamos escritos y las llamadas grabadas. |
| `comparable-metrics` | Meta | performance | Cada reclamo queda con indicadores consistentes (sentimiento, temas, productos) que se pueden contar y comparar. |
| `readable-summary` | Meta | operations | Un resumen breve de cada reclamo, para que el comité no tenga que leer miles de textos. |
| `brand-names` | Meta | performance | Las marcas propias se reconocen bien aunque se pronuncien de distintas formas. |
| `start-small` | Meta | cost | Un piloto en lote que se paga por uso, sin capacidad reservada ni compromisos. |

## Diagrama con las respuestas óptimas

Los casilleros tienen borde punteado.

```mermaid
flowchart LR
  n_customers(["Clientes"])
  n_committee(["Comité de dirección"])
  subgraph g_cloud["Nube"]
    n_pipeline["AWS Lambda"]
    n_reports["Amazon Athena"]
    n_intake_store["Amazon S3"]
    n_speech_to_text["Amazon Transcribe"]
    n_text_analytics["Amazon Comprehend"]
    n_summarizer["Amazon Bedrock"]
  end
  n_customers ==>|"1. Reclamos escritos y llamadas"| n_intake_store
  n_pipeline --o|"2. Lanza la transcripción en lote"| n_speech_to_text
  n_speech_to_text ==>|"3. Guarda las transcripciones"| n_intake_store
  n_pipeline -->|"4. Pide sentimiento y temas"| n_text_analytics
  n_pipeline -->|"5. Pide un resumen por reclamo"| n_summarizer
  n_pipeline ==>|"6. Guarda etiquetas y resúmenes"| n_intake_store
  n_committee -->|"7. Consulta el piloto"| n_reports
  n_reports ==>|"8. Lee los resultados"| n_intake_store
  classDef slot stroke-dasharray: 6 4,stroke-width:2px
  class n_intake_store,n_speech_to_text,n_text_analytics,n_summarizer slot
```

## Respuestas

### Casillero `intake-store`

> Repositorio durable donde se juntan los reclamos escritos, las grabaciones y los resultados de cada análisis.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon S3 (`s3`) | 🟢 Óptimo | `both-channels`, `start-small` | Almacenamiento de objetos que cobra por lo guardado y guarda tanto textos como audio. Los trabajos en lote de transcripción, de análisis de texto y de inferencia de modelos leen la entrada desde un bucket y dejan ahí los resultados, que después se consultan con SQL. | [1](https://docs.aws.amazon.com/transcribe/latest/dg/what-is.html) [2](https://docs.aws.amazon.com/comprehend/latest/dg/api-async.html) [3](https://docs.aws.amazon.com/bedrock/latest/userguide/batch-inference.html) |
| Amazon EFS (`efs`) | 🔴 Incorrecto | — | Es un sistema de archivos que se monta desde cómputo; los trabajos en lote de los servicios de IA leen y escriben en almacenamiento de objetos. |  |
| Amazon EBS (`ebs`) | 🔴 Incorrecto | — | Es un disco en bloque conectado a una instancia: requiere un servidor y los servicios de IA no lo leen directamente. |  |
| Amazon DynamoDB (`dynamodb`) | 🔴 Incorrecto | — | Es una base clave-valor con ítems de hasta 400 KB: no sirve para guardar grabaciones de audio ni es la entrada de los trabajos en lote. |  |

Pistas:

1. Tiene que guardar archivos de audio y de texto, y ser la entrada y la salida de los procesos en lote.

### Casillero `speech-to-text`

> Servicio de voz a texto que convierte las llamadas grabadas en transcripciones, con un vocabulario propio para las marcas.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Transcribe (`transcribe`) | 🟢 Óptimo | `both-channels`, `brand-names`, `no-own-models`, `start-small` | Reconocimiento de voz ya entrenado que transcribe en lote archivos guardados en un bucket. Un vocabulario personalizado mejora el reconocimiento de marcas y nombres propios sin entrenar ningún modelo. Así las llamadas pasan a ser texto y se analizan igual que los reclamos escritos. | [1](https://docs.aws.amazon.com/transcribe/latest/dg/what-is.html) [2](https://docs.aws.amazon.com/transcribe/latest/dg/custom-vocabulary.html) |
| Amazon Bedrock (`bedrock`) | 🟠 Aceptable | `brand-names` | Su automatización de datos multimodal también procesa audio: devuelve la transcripción y un resumen. Pero es una canalización más amplia que lo que pide este paso, y para ajustar el reconocimiento de las marcas el servicio especializado de voz a texto ofrece vocabularios personalizados. | [1](https://docs.aws.amazon.com/bedrock/latest/userguide/audio-processing.html) |
| Amazon Comprehend (`comprehend`) | 🔴 Incorrecto | viola `both-channels` | Analiza texto, no audio: sin un paso previo de voz a texto, las llamadas quedarían afuera del análisis. |  |
| Amazon SageMaker AI (`sagemaker-ai`) | 🔴 Incorrecto | viola `no-own-models` | Te permitiría entrenar u hospedar un modelo propio de reconocimiento de voz, justo lo que la empresa no puede hacer. |  |

Pistas:

1. Antes de analizar una llamada, hay que convertirla en texto.
2. Buscá un servicio especializado en voz que acepte una lista de palabras propias.

### Casillero `text-analytics`

> Análisis de lenguaje natural ya entrenado que detecta en cada reclamo el sentimiento, las frases clave y los productos mencionados.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Comprehend (`comprehend`) | 🟢 Óptimo | `comparable-metrics`, `no-own-models`, `start-small` | Procesamiento de lenguaje natural ya entrenado, también en español: devuelve el sentimiento (positivo, negativo, neutro o mixto) con un puntaje, las frases clave y las entidades de cada texto. Son etiquetas con un formato fijo, fáciles de contar por producto y región, y se procesan en trabajos en lote. | [1](https://docs.aws.amazon.com/comprehend/latest/dg/how-sentiment.html) [2](https://docs.aws.amazon.com/comprehend/latest/dg/how-key-phrases.html) [3](https://docs.aws.amazon.com/comprehend/latest/dg/supported-languages.html) |
| Amazon Bedrock (`bedrock`) | 🟠 Aceptable | `comparable-metrics` | Un modelo fundacional puede clasificar el sentimiento y los temas con un prompt, y hasta con categorías propias. Pero la salida es menos determinista: hay que fijar el formato, validarlo y vigilar que la misma queja no reciba etiquetas distintas. | [1](https://docs.aws.amazon.com/bedrock/latest/userguide/what-is-bedrock.html) |
| Amazon Textract (`textract`) | 🔴 Incorrecto | — | Extrae texto, formularios y tablas de documentos escaneados; no detecta sentimiento ni temas. |  |
| Amazon Rekognition (`rekognition`) | 🔴 Incorrecto | — | Analiza imágenes y video; no interpreta el contenido de un texto. |  |
| Amazon SageMaker AI (`sagemaker-ai`) | 🔴 Incorrecto | viola `no-own-models` | Sirve para entrenar y hospedar un clasificador propio: requiere un equipo que la empresa no tiene. |  |

Pistas:

1. Buscá un servicio de lenguaje natural que devuelva etiquetas con formato fijo.
2. El sentimiento y las frases clave ya vienen resueltos, sin entrenar nada.

### Casillero `summarizer`

> Modelo fundacional administrado que redacta un resumen breve de cada reclamo, procesado en lote.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Bedrock (`bedrock`) | 🟢 Óptimo | `readable-summary`, `no-own-models`, `start-small` | Da acceso a modelos fundacionales ya entrenados que redactan un resumen a partir de cada texto. La inferencia en lote toma los pedidos desde un bucket y deja las respuestas en otro, sin capacidad encendida: encaja con un piloto de un mes de reclamos. | [1](https://docs.aws.amazon.com/bedrock/latest/userguide/what-is-bedrock.html) [2](https://docs.aws.amazon.com/bedrock/latest/userguide/batch-inference.html) |
| Amazon Comprehend (`comprehend`) | 🔴 Incorrecto | — | Extrae frases clave y entidades, pero no redacta un resumen con sus propias palabras. |  |
| Amazon SageMaker AI (`sagemaker-ai`) | 🔴 Incorrecto | viola `no-own-models` | Sirve para entrenar, ajustar y hospedar modelos propios en endpoints: más equipo y más operación que lo que el piloto permite. |  |

Pistas:

1. Redactar un texto nuevo es una tarea de IA generativa.

## Referencias

- [Inferencia en lote con modelos fundacionales](https://docs.aws.amazon.com/bedrock/latest/userguide/batch-inference.html)
