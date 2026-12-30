<!-- Archivo generado por pnpm content:gen a partir de scenario.yaml. No se edita a mano. -->

# Contener una intrusión en minutos, sin esperar a la guardia

> ⚠️ **Spoilers:** esta ficha contiene las respuestas del escenario. Si lo querés jugar, no sigas leyendo.

Un atacante automatizado avanza más rápido que una persona de guardia. La respuesta tiene que empezar sola, dejar evidencia y pedir permiso solo para lo destructivo.

| Campo | Valor |
|---|---|
| Id | `contencion-automatica-de-intrusiones` |
| Versión | 1 |
| Estado | beta |
| Nivel | 300 |
| Áreas | `security`, `serverless` |
| Duración estimada | 13 min |
| Autores | @elissamburu |
| Paleta | auto |

## Contexto

Una **plataforma de cursos online** tiene varias cuentas de AWS. El mes pasado alguien entró
por un servidor sin parches un sábado a la madrugada. La alerta llegó, pero la persona de
guardia la vio **tres horas después**, entre decenas de avisos sin importancia.

Un atacante que usa agentes de IA prueba caminos **sin pausa**: esas tres horas alcanzan para
llegar a permisos de administrador. El equipo quiere que lo primero pase solo:

- detectar y reconocer que varios avisos sueltos son **un mismo ataque**;
- **cortar las sesiones** del rol comprometido y **aislar** el servidor;
- **guardar evidencia** antes de tocar nada, y pedir **aprobación humana** para lo que no tiene
  vuelta atrás;
- avisar a la guardia con el contexto completo, para que investigue con calma.

## Objetivos

| Id | Tipo | Categoría | Objetivo |
|---|---|---|---|
| `contain-fast` | Restricción | security | La contención empieza sola en cuanto se confirma un ataque, sin esperar a una persona. |
| `keep-evidence` | Restricción | compliance | Cada paso de la respuesta queda registrado y la evidencia se guarda antes de cambiar algo. |
| `one-queue` | Meta | team | La guardia mira una sola lista priorizada con los problemas de todas las cuentas. |
| `low-upkeep` | Meta | operations | El equipo es chico: poco para mantener, y cada acción de respuesta se puede probar por separado. |

## Diagrama con las respuestas óptimas

Los casilleros tienen borde punteado.

```mermaid
flowchart LR
  n_on_call(["Guardia de seguridad"])
  subgraph g_cloud["Nube"]
    subgraph g_workload["Cuenta de la plataforma"]
      n_server["Amazon EC2"]
    end
    subgraph g_security["Cuenta de seguridad"]
      n_evidence["Amazon S3"]
      n_detection["Amazon GuardDuty"]
      n_findings["AWS Security Hub"]
      n_router["Amazon EventBridge"]
      n_orchestrator["AWS Step Functions"]
      n_containment["AWS Lambda"]
      n_notification["Amazon SNS"]
      n_investigation["Amazon Detective"]
    end
  end
  n_server ==>|"1. Actividad sospechosa"| n_detection
  n_detection -.->|"2. Un ataque, un hallazgo"| n_findings
  n_findings -.->|"3. Hallazgo crítico"| n_router
  n_router --o|"4. Arranca la respuesta"| n_orchestrator
  n_orchestrator ==>|"5. Guarda la evidencia"| n_evidence
  n_orchestrator --o|"6. Pide contener"| n_containment
  n_containment --o|"7. Corta sesiones y aísla"| n_server
  n_orchestrator -.->|"8. Informa y pide aprobación"| n_notification
  n_notification -.->|"9. Avisa a la guardia"| n_on_call
  n_on_call -->|"10. Investiga el alcance"| n_investigation
  classDef slot stroke-dasharray: 6 4,stroke-width:2px
  class n_detection,n_findings,n_router,n_orchestrator,n_containment,n_notification,n_investigation slot
```

## Respuestas

### Casillero `detection`

> Vigila la actividad de las cuentas y reconoce cuando varias señales sueltas forman un mismo ataque.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon GuardDuty (`guardduty`) | 🟢 Óptimo | `contain-fast`, `low-upkeep` | Analiza en forma continua la actividad de las cuentas y de la red. Su detección extendida relaciona eventos de distintas fuentes y genera un solo hallazgo para la secuencia de ataque, en lugar de avisos sueltos que nadie llega a unir. | [1](https://docs.aws.amazon.com/guardduty/latest/ug/what-is-guardduty.html) [2](https://docs.aws.amazon.com/guardduty/latest/ug/guardduty-extended-threat-detection.html) |
| Amazon Inspector (`inspector`) | 🔴 Incorrecto | — | Encuentra fallas conocidas que un atacante podría usar, pero no detecta que alguien las está usando ahora. |  |
| Amazon Macie (`macie`) | 🔴 Incorrecto | — | Encuentra datos sensibles guardados; no sigue la actividad de un atacante entre servicios. |  |

Pistas:

1. Un aviso suelto no dice mucho. Varios, en orden, cuentan una historia.

### Casillero `findings`

> Reúne los hallazgos de seguridad de todas las cuentas, los relaciona y los ordena por prioridad.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Security Hub (`security-hub`) | 🟢 Óptimo | `one-queue`, `low-upkeep` | Relaciona y completa las señales de varios servicios de seguridad para destacar lo más crítico. La guardia mira un solo lugar y cada hallazgo puede disparar una respuesta automática. | [1](https://docs.aws.amazon.com/securityhub/latest/userguide/what-is-securityhub-v2.html) [2](https://docs.aws.amazon.com/securityhub/latest/userguide/securityhub-v2-automations.html) |
| AWS Config (`config`) | 🔴 Incorrecto | — | Registra la configuración de los recursos y evalúa reglas sobre ella; no reúne ni prioriza hallazgos de otros servicios de seguridad. |  |
| Amazon Detective (`detective`) | 🔴 Incorrecto | — | Ayuda a investigar un hallazgo en profundidad; no es la lista priorizada de todos. |  |

Pistas:

1. Decenas de avisos en lugares distintos terminan en que nadie los mira.

### Casillero `router`

> Escucha los hallazgos y, cuando uno cumple la regla de gravedad, arranca la respuesta.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon EventBridge (`eventbridge`) | 🟢 Óptimo | `contain-fast`, `low-upkeep` | Los hallazgos llegan como eventos. Una regla filtra por gravedad y tipo, y envía solo los que importan al destino elegido, sin consultar cada tanto ni mantener un proceso encendido. | [1](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-rules.html) [2](https://docs.aws.amazon.com/securityhub/latest/userguide/securityhub-v2-cwe-event-types.html) |
| Amazon SQS (`sqs`) | 🔴 Incorrecto | — | Guarda mensajes hasta que un consumidor los busca; no evalúa reglas sobre el contenido del hallazgo para elegir un destino. |  |
| Amazon Kinesis Data Streams (`kinesis-data-streams`) | 🔴 Incorrecto | — | Transporta grandes volúmenes de datos continuos; para reaccionar a hallazgos sueltos agrega piezas que mantener. |  |

Pistas:

1. «Si pasa algo así de grave, hacé esto».

### Casillero `orchestrator`

> Coordina la respuesta paso a paso: evidencia, contención, reintentos y espera de aprobación para lo destructivo.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Step Functions (`step-functions`) | 🟢 Óptimo | `contain-fast`, `keep-evidence`, `low-upkeep` | Define la respuesta como un flujo: primero la evidencia, después la contención, con reintentos si algo falla. Puede quedar en pausa hasta que una persona apruebe un paso destructivo, y el historial de cada ejecución muestra qué se hizo y cuándo. | [1](https://docs.aws.amazon.com/step-functions/latest/dg/concepts-error-handling.html) [2](https://docs.aws.amazon.com/step-functions/latest/dg/tutorial-human-approval.html) |
| AWS Lambda (`lambda`) | 🟠 Aceptable | `low-upkeep` | Con funciones durables puede guardar el avance, reintentar y quedar en pausa hasta que alguien apruebe. Funciona, pero el orden y las esperas viven en el código: es más para mantener, y seguir la respuesta cuesta más que en un flujo visual. | [1](https://docs.aws.amazon.com/lambda/latest/dg/durable-functions.html) |
| AWS Systems Manager (`systems-manager`) | 🟠 Aceptable | `low-upkeep` | Un runbook de automatización tiene pasos en orden y puede esperar una aprobación. Funciona, pero está pensado para operar recursos: la lógica propia termina en scripts dentro del runbook, más difíciles de probar por separado. | [1](https://docs.aws.amazon.com/systems-manager/latest/userguide/automation-action-approve.html) |
| AWS Batch (`batch`) | 🔴 Incorrecto | — | Corre trabajos de cómputo por lotes; no está pensado para coordinar pasos cortos con aprobaciones. |  |

Pistas:

1. Hay un orden que respetar y un paso en el que hay que esperar a una persona.
2. Es un flujo de trabajo con estado.

### Casillero `containment`

> Código breve para cada acción: cortar las sesiones del rol comprometido y dejar el servidor aislado.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Lambda (`lambda`) | 🟢 Óptimo | `contain-fast`, `low-upkeep` | Una función por acción, sin servidores que mantener: una niega los permisos a las sesiones ya emitidas del rol y otra cambia las reglas de red del servidor. Cada una se prueba por separado y corre solo cuando hace falta. | [1](https://docs.aws.amazon.com/lambda/latest/dg/welcome.html) [2](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_use_revoke-sessions.html) |
| AWS Systems Manager (`systems-manager`) | 🟠 Aceptable | `low-upkeep` | Sus runbooks de automatización también pueden llamar a las API de contención, y hay varios predefinidos. Funciona, pero la lógica propia termina en scripts dentro del runbook, más difíciles de probar por separado que una función chica. | [1](https://docs.aws.amazon.com/systems-manager/latest/userguide/systems-manager-automation.html) |
| Amazon EC2 (`ec2`) | 🔴 Incorrecto | — | Un servidor encendido todo el tiempo para correr acciones ocasionales es otra máquina que cuidar y otra que atacar. |  |
| AWS Glue (`glue`) | 🔴 Incorrecto | — | Transforma y prepara datos; no está pensado para ejecutar acciones de seguridad. |  |

Pistas:

1. Son acciones cortas y ocasionales.

### Casillero `notification`

> Envía en el momento un aviso a la guardia, por varios canales, con el resumen y el pedido de aprobación.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon SNS (`sns`) | 🟢 Óptimo | `low-upkeep` | Publica un mensaje una vez y lo entrega a todos los suscriptores: correo, mensaje de texto u otras aplicaciones. El aviso llega cuando la contención ya empezó, con lo que se hizo y lo que falta aprobar. | [1](https://docs.aws.amazon.com/sns/latest/dg/welcome.html) |
| Amazon SQS (`sqs`) | 🔴 Incorrecto | — | Retiene el mensaje hasta que un programa lo busca; no avisa a una persona. |  |
| Amazon MQ (`mq`) | 🔴 Incorrecto | — | Es un broker para integrar aplicaciones; no manda correos ni mensajes de texto. |  |

Pistas:

1. Un mensaje, varios canales.

### Casillero `investigation`

> Permite recorrer la historia del ataque: qué tocó el rol comprometido, desde dónde y qué relación hay entre eventos.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Detective (`detective`) | 🟢 Óptimo | `keep-evidence`, `low-upkeep` | Reúne la actividad de las cuentas y la muestra relacionada en el tiempo. Desde un hallazgo se llega a los roles, direcciones y recursos vinculados, para encontrar la causa y saber hasta dónde llegó. | [1](https://docs.aws.amazon.com/detective/latest/userguide/what-is-detective.html) |
| Amazon CloudWatch (`cloudwatch`) | 🔴 Incorrecto | — | Muestra métricas y logs, pero relacionar roles, direcciones y recursos queda a cargo de quien investiga. |  |
| Amazon Inspector (`inspector`) | 🔴 Incorrecto | — | Dice qué fallas tiene el servidor, no qué hizo el atacante después de entrar. |  |

Pistas:

1. Ya está contenido. Ahora falta saber cómo entró y qué alcanzó a tocar.

## Referencias

- [Cómo detectar y defenderse de la actividad de agentes de IA ARTEX en AWS (en inglés)](https://aws.amazon.com/blogs/security/how-to-detect-and-defend-against-artex-ai-agent-activity-in-your-aws-environment/)
- [Alerta del FBI sobre ARTEX, 13 de noviembre de 2026 (en inglés)](https://www.ic3.gov/CSA/2026/261113.pdf)
