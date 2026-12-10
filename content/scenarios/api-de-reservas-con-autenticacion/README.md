<!-- Archivo generado por pnpm content:gen a partir de scenario.yaml. No se edita a mano. -->

# Reservas de canchas de pádel desde el celular

> ⚠️ **Spoilers:** esta ficha contiene las respuestas del escenario. Si lo querés jugar, no sigas leyendo.

Una app móvil donde cada jugador se registra, inicia sesión y ve solo sus reservas, sobre una API sin servidores que se puede trazar.

| Campo | Valor |
|---|---|
| Id | `api-de-reservas-con-autenticacion` |
| Versión | 1 |
| Estado | beta |
| Nivel | 200 |
| Áreas | `serverless`, `security` |
| Duración estimada | 9 min |
| Autores | @elissamburu |
| Paleta | auto |

## Contexto

Un grupo de **clubes de pádel** lanza una app móvil para reservar canchas. Cada jugador
**se registra con su correo, inicia sesión** y desde ahí consulta los turnos libres, reserva
y cancela. Un jugador **nunca** puede ver ni cancelar las reservas de otro.

La app habla con una **API REST** (`/reservas`, `/reservas/{id}`). Todas las consultas son
del estilo "las reservas de este jugador, ordenadas por fecha" o "esta reserva": no hay
reportes ni cruces complejos, y la respuesta tiene que ser rápida y pareja aunque crezcan los
clubes y los jugadores.

El equipo son dos desarrolladores. No quieren administrar servidores ni programar el login
desde cero. El uso se concentra a la tarde y los fines de semana, y casi no hay pedidos de
madrugada. Cuando un jugador se queja de que "la app tarda", quieren ver **en qué tramo** del
pedido se fue el tiempo.

## Objetivos

| Id | Tipo | Categoría | Objetivo |
|---|---|---|---|
| `no-servers` | Restricción | operations | No administrar servidores, sistemas operativos ni parches. |
| `own-bookings-only` | Restricción | security | Solo usuarios registrados usan la API, y cada uno ve y cambia solo sus reservas según la identidad de un token validado. |
| `predictable-latency` | Meta | latency | Consultar y crear reservas responde rápido y parejo aunque crezcan los clubes y los jugadores. |
| `low-cost` | Meta | cost | Pagar poco en las horas sin uso: casi no hay pedidos de madrugada. |
| `trace-requests` | Meta | operations | Ante un pedido lento, ver de punta a punta en qué tramo se fue el tiempo. |

## Diagrama con las respuestas óptimas

Los casilleros tienen borde punteado.

```mermaid
flowchart LR
  n_player(["App del jugador"])
  subgraph g_cloud["Nube"]
    n_user_directory["Amazon Cognito"]
    n_api_entry["Amazon API Gateway"]
    n_booking_logic["AWS Lambda"]
    n_bookings_db["Amazon DynamoDB"]
    n_tracing["AWS X-Ray"]
  end
  n_player -->|"1. Se registra e inicia sesión"| n_user_directory
  n_user_directory -->|"2. Devuelve tokens firmados"| n_player
  n_player -->|"3. Pide sus reservas con el token"| n_api_entry
  n_api_entry --o|"4. Valida el token"| n_user_directory
  n_api_entry -->|"5. Reenvía con la identidad del jugador"| n_booking_logic
  n_booking_logic ==>|"6. Consulta por id del jugador"| n_bookings_db
  n_api_entry --o|"7. Envía su tramo de la traza"| n_tracing
  n_booking_logic --o|"7. Envía su tramo de la traza"| n_tracing
  classDef slot stroke-dasharray: 6 4,stroke-width:2px
  class n_user_directory,n_api_entry,n_booking_logic,n_bookings_db,n_tracing slot
```

## Respuestas

### Casillero `user-directory`

> Directorio de usuarios administrado: registro, verificación del correo, inicio de sesión y emisión de tokens firmados.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Cognito (`cognito`) | 🟢 Óptimo | `own-bookings-only`, `no-servers` | Un grupo de usuarios resuelve registro, verificación, inicio de sesión y recuperación de contraseña sin que el equipo guarde contraseñas, y entrega tokens firmados con la identidad del jugador que la API puede validar. | [1](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools.html) [2](https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-integrate-with-cognito.html) |
| AWS IAM (`iam`) | 🔴 Incorrecto | — | Da identidades y permisos a quienes operan la cuenta de AWS y a los servicios; no está pensado para el registro e inicio de sesión de miles de usuarios finales de una app. |  |
| AWS IAM Identity Center (`iam-identity-center`) | 🔴 Incorrecto | — | Da acceso a los empleados a las cuentas y aplicaciones de la empresa; no administra a los jugadores de una app pública. |  |
| Amazon DynamoDB (`dynamodb`) | 🔴 Incorrecto | — | Podrías guardar usuarios y contraseñas cifradas, pero tendrías que programar registro, login, recuperación y emisión de tokens: justo lo que el equipo no quiere hacer. |  |
| AWS Secrets Manager (`secrets-manager`) | 🔴 Incorrecto | — | Guarda secretos de la aplicación (claves, credenciales de bases), no cuentas de usuarios finales ni inicios de sesión. |  |

Pistas:

1. Buscá un servicio de identidad para usuarios finales de apps web y móviles.

### Casillero `api-entry`

> Punto de entrada HTTPS de la API REST: rechaza pedidos sin token válido antes de ejecutar la lógica y participa de la traza.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon API Gateway (`apigateway`) | 🟢 Óptimo | `no-servers`, `own-bookings-only`, `low-cost`, `trace-requests` | Una API REST administrada con un autorizador del directorio de usuarios valida el token en cada pedido y rechaza los inválidos sin invocar la lógica. Cobra por pedido y en las API REST se puede activar el trazado de cada etapa. | [1](https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-integrate-with-cognito.html) [2](https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-xray.html) |
| Application Load Balancer (`alb`) | 🟠 Aceptable | `low-cost` | Un balanceador puede invocar funciones, pero cobra por hora aunque no lleguen pedidos de madrugada, y su autenticación integrada está pensada para navegadores con redirecciones: para tokens de una app móvil tendrías que validarlos en tu código. | [1](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/lambda-functions.html) |
| AWS AppSync (`appsync`) | 🔴 Incorrecto | — | Expone APIs GraphQL; la app ya usa rutas REST y habría que reescribir el cliente y el esquema. |  |
| Amazon CloudFront (`cloudfront`) | 🔴 Incorrecto | — | Es una red de entrega de contenido que cachea cerca del usuario; no valida tokens del directorio ni invoca la lógica por sí sola. |  |
| Amazon EC2 (`ec2`) | 🔴 Incorrecto | viola `no-servers` | Un servidor web propio funciona, pero tendrías que administrar sistema operativo, parches y escalado. |  |

Pistas:

1. Buscá una API administrada que cobre por pedido y valide tokens sin código.
2. Para participar de la traza, conviene el tipo de API REST.

### Casillero `booking-logic`

> Lógica breve que toma la identidad del token validado y lee o escribe solo las reservas de ese jugador.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Lambda (`lambda`) | 🟢 Óptimo | `no-servers`, `low-cost`, `own-bookings-only`, `trace-requests` | Cómputo por evento sin servidores que no cobra cuando no hay pedidos. Recibe los datos del token ya validado por la API y usa el id del jugador como clave al consultar, en vez de confiar en un parámetro que manda la app. Con el trazado activo, envía su tramo. | [1](https://docs.aws.amazon.com/lambda/latest/dg/welcome.html) [2](https://docs.aws.amazon.com/lambda/latest/dg/services-xray.html) |
| AWS Fargate (`fargate`) | 🟠 Aceptable | `low-cost` | Contenedores sin administrar servidores cumplen la restricción, pero para pedidos de milisegundos tenés que mantener tareas encendidas también de madrugada o esperar el arranque de un contenedor en cada pico. | [1](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/AWS_Fargate.html) |
| Amazon EC2 (`ec2`) | 🔴 Incorrecto | viola `no-servers` | Funciona, pero implica administrar instancias, sistema operativo y escalado. |  |
| AWS Step Functions (`step-functions`) | 🔴 Incorrecto | — | Orquesta pasos de un flujo con estado; para leer o escribir una reserva en milisegundos no hay flujo que coordinar. |  |

Pistas:

1. Cada pedido dura milisegundos y de madrugada casi no hay ninguno.

### Casillero `bookings-db`

> Base clave-valor con el jugador como clave y la fecha como orden, con latencia baja y pareja a cualquier escala.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon DynamoDB (`dynamodb`) | 🟢 Óptimo | `predictable-latency`, `no-servers`, `low-cost` | Con el jugador como clave de partición y la fecha como clave de ordenamiento, "mis reservas por fecha" es una sola consulta con latencia pareja aunque crezcan los datos. En modo bajo demanda no hay capacidad que dimensionar y se paga por pedido. | [1](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/HowItWorks.CoreComponents.html) [2](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/on-demand-capacity-mode.html) |
| Amazon Aurora (`aurora`) | 🟠 Aceptable | `predictable-latency`, `low-cost` | Una base relacional administrada puede escalar su capacidad sin servidores, pero suma esquema, manejo de conexiones desde funciones y una latencia que depende de cada consulta, para un acceso que siempre es por clave. | [1](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-serverless-v2.html) |
| Amazon RDS (`rds`) | 🟠 Aceptable | `predictable-latency`, `low-cost` | Una base relacional administrada guarda las reservas sin problema, pero elegís el tamaño de la instancia y la pagás por hora aunque no haya pedidos, y desde funciones tenés que cuidar la cantidad de conexiones. | [1](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Welcome.html) |
| Amazon ElastiCache (`elasticache`) | 🔴 Incorrecto | — | Es una caché en memoria para acelerar lecturas; no es el almacén principal y durable de las reservas. |  |
| Amazon S3 (`s3`) | 🔴 Incorrecto | — | Guarda objetos completos: no está pensado para consultar las reservas de un jugador por rango de fechas ni para actualizar registros chicos con latencia baja. |  |
| Amazon Neptune (`neptune`) | 🔴 Incorrecto | — | Es una base de grafos para relaciones entre muchas entidades; acá el acceso es siempre por jugador y fecha. |  |

Pistas:

1. El acceso es siempre por jugador y por rango de fechas: clave y orden.

### Casillero `tracing`

> Recibe tramos de cada pedido y arma la traza de punta a punta, con un mapa de servicios y el tiempo de cada tramo.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS X-Ray (`x-ray`) | 🟢 Óptimo | `trace-requests` | Junta los segmentos que envían la API y la función (incluidas las llamadas a la base hechas con el SDK) bajo un mismo id de traza, y muestra un mapa de servicios con la latencia de cada tramo para encontrar dónde se va el tiempo. | [1](https://docs.aws.amazon.com/xray/latest/devguide/aws-xray.html) [2](https://docs.aws.amazon.com/lambda/latest/dg/services-xray.html) |
| Amazon CloudWatch (`cloudwatch`) | 🟠 Aceptable | `trace-requests` | Con los logs y las métricas de cada servicio ves que hay pedidos lentos y en qué servicio sube la latencia, pero correlacionar a mano los tramos de un mismo pedido es lento: las trazas distribuidas te lo dan armado. | [1](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/WhatIsCloudWatch.html) |
| AWS CloudTrail (`cloudtrail`) | 🔴 Incorrecto | — | Registra las llamadas a la API de AWS para auditoría (quién creó o cambió qué recurso); no sigue el recorrido de cada pedido de la app. |  |
| AWS Config (`config`) | 🔴 Incorrecto | — | Registra la configuración de los recursos y sus cambios; no mide la latencia de los pedidos. |  |

Pistas:

1. No alcanza con logs sueltos: necesitás unir los tramos de un mismo pedido.

## Referencias

- [Controlar el acceso a una API REST con un grupo de usuarios](https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-integrate-with-cognito.html)
