<!-- Archivo generado por pnpm content:gen a partir de scenario.yaml. No se edita a mano. -->

# Muchas cuentas, una sola forma de crear infraestructura y de vigilarla

> ⚠️ **Spoilers:** esta ficha contiene las respuestas del escenario. Si lo querés jugar, no sigas leyendo.

Una empresa con decenas de cuentas despliega todo desde plantillas, detecta cambios a mano y recursos fuera de norma, corrige algunos sola y avisa al equipo.

| Campo | Valor |
|---|---|
| Id | `infraestructura-como-codigo-con-cumplimiento` |
| Versión | 1 |
| Estado | beta |
| Nivel | 300 |
| Áreas | `devops`, `security` |
| Duración estimada | 14 min |
| Autores | @elissamburu |
| Paleta | auto |

## Contexto

Una empresa de **logística** tiene **decenas de cuentas** de AWS: una por equipo y por
entorno, y cada trimestre se suman cuentas nuevas. El equipo de plataforma quiere que:

- toda la infraestructura se defina **como código** y se despliegue igual en todas las
  cuentas, también en las que se creen mañana;
- se detecten los **cambios hechos a mano** que se apartan del código (la deriva) y los
  recursos que **no cumplen las políticas**, como un bucket público o un volumen sin cifrar;
- los incumplimientos más comunes se **corrijan solos** con procedimientos estándar, sin
  escribir ni mantener código propio para cada caso;
- el **equipo de seguridad** se entere en minutos, por correo o por chat;
- cada cambio quede registrado (**quién, qué y cuándo**) en un archivo central que la
  auditoría externa revisa una vez por año.

## Objetivos

| Id | Tipo | Categoría | Objetivo |
|---|---|---|---|
| `iac-everywhere` | Restricción | operations | Toda la infraestructura se define como código y se despliega igual en todas las cuentas, incluidas las que se creen mañana. |
| `detect-noncompliance` | Restricción | compliance | Detectar en todas las cuentas los recursos que no cumplen las políticas y los cambios hechos a mano fuera del código. |
| `audit-trail` | Restricción | security | Cada cambio queda registrado (quién, qué y cuándo) en un archivo central de toda la organización. |
| `auto-remediation` | Meta | operations | Los incumplimientos conocidos se corrigen solos con procedimientos estándar, sin código propio que mantener. |
| `notify-team` | Meta | team | El equipo de seguridad se entera solo de los incumplimientos, en minutos, sin ruido de otros cambios. |

## Diagrama con las respuestas óptimas

Los casilleros tienen borde punteado.

```mermaid
flowchart LR
  n_platform_team(["Equipo de plataforma"])
  n_security_team(["Equipo de seguridad"])
  subgraph g_cloud["Nube"]
    subgraph g_mgmt["Cuenta de administración"]
      n_org["AWS Organizations / AWS Control Tower"]
      n_iac["AWS CloudFormation"]
      n_trail["AWS CloudTrail"]
    end
    subgraph g_workloads["Cuentas de aplicaciones"]
      n_app_servers["Amazon EC2"]
      n_app_buckets["Amazon S3"]
      n_compliance["AWS Config"]
      n_remediation["AWS Systems Manager"]
    end
    subgraph g_security["Cuenta de seguridad y auditoría"]
      n_log_archive["Amazon S3"]
      n_events["Amazon EventBridge"]
      n_notify["Amazon SNS"]
    end
  end
  n_platform_team -->|"1. Publica las plantillas"| n_iac
  n_iac --o|"2. Obtiene las cuentas de destino"| n_org
  n_iac --o|"3. Crea los recursos"| n_app_servers
  n_iac --o|"3. Crea los recursos"| n_app_buckets
  n_compliance ==>|"4. Registra y evalúa"| n_app_servers
  n_compliance ==>|"4. Registra y evalúa"| n_app_buckets
  n_compliance --o|"5. Corrige el incumplimiento"| n_remediation
  n_compliance -.->|"5. Cambio de cumplimiento"| n_events
  n_remediation --o|"6. Bloquea el acceso público"| n_app_buckets
  n_events -.->|"6. Solo los incumplimientos"| n_notify
  n_notify -.->|"7. Correo y chat"| n_security_team
  n_trail ==>|"8. Guarda quién cambió qué"| n_log_archive
  classDef slot stroke-dasharray: 6 4,stroke-width:2px
  class n_org,n_iac,n_trail,n_compliance,n_remediation,n_events,n_notify slot
```

## Respuestas

### Casillero `org`

> Agrupa todas las cuentas para aplicarles plantillas y reglas desde un lugar central, incluidas las nuevas.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Organizations (`organizations`) | 🟢 Óptimo | `iac-everywhere`, `audit-trail` | Agrupa las cuentas en una organización con unidades organizativas: las plantillas se pueden desplegar por unidad y llegar solas a las cuentas que se suman, y el registro de actividad se puede crear una vez para toda la organización. | [1](https://docs.aws.amazon.com/organizations/latest/userguide/orgs_introduction.html) [2](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/what-is-cfnstacksets.html) |
| AWS Control Tower (`control-tower`) | 🟢 Óptimo | `iac-everywhere`, `audit-trail` | Arma una landing zone gobernada sobre la organización: cuentas estandarizadas, cuentas de auditoría y de archivo de logs, y controles aplicados por unidad organizativa, también a las cuentas nuevas. | [1](https://docs.aws.amazon.com/controltower/latest/userguide/what-is-control-tower.html) |
| AWS Resource Access Manager (`ram`) | 🔴 Incorrecto | — | Comparte recursos entre cuentas, pero no agrupa las cuentas ni sirve de destino para desplegar plantillas en todas. |  |
| AWS IAM Identity Center (`iam-identity-center`) | 🔴 Incorrecto | — | Da acceso de las personas a varias cuentas; no organiza las cuentas para desplegar ni para auditar. |  |

Pistas:

1. Primero necesitás que todas las cuentas formen parte de una misma estructura.

### Casillero `iac`

> Despliega las mismas plantillas en todas las cuentas y regiones, y detecta la deriva de cada pila.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS CloudFormation (`cloudformation`) | 🟢 Óptimo | `iac-everywhere`, `detect-noncompliance` | Las plantillas se despliegan como conjuntos de pilas en varias cuentas y regiones con una sola operación; con la organización como destino, las cuentas nuevas reciben las pilas automáticamente. La detección de deriva compara cada recurso con la plantilla. | [1](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/what-is-cfnstacksets.html) [2](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/using-cfn-stack-drift.html) |
| AWS CodeDeploy (`codedeploy`) | 🔴 Incorrecto | — | Despliega versiones de aplicaciones sobre infraestructura que ya existe; no crea la infraestructura a partir de plantillas. |  |
| AWS Elastic Beanstalk (`elastic-beanstalk`) | 🔴 Incorrecto | — | Crea el entorno de una aplicación web, pero no define ni despliega la infraestructura general de decenas de cuentas. |  |

Pistas:

1. Buscá cómo desplegar la misma plantilla en muchas cuentas y regiones de una vez.

### Casillero `trail`

> Registro de cada llamada a la API en todas las cuentas: quién, qué, cuándo y desde dónde.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS CloudTrail (`cloudtrail`) | 🟢 Óptimo | `audit-trail` | Un registro de actividad creado para la organización guarda las llamadas a la API de todas las cuentas en un bucket central; las cuentas miembro lo ven pero no lo pueden modificar ni borrar. | [1](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/creating-trail-organization.html) [2](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-user-guide.html) |
| AWS Config (`config`) | 🔴 Incorrecto | — | Registra cómo quedó configurado cada recurso a lo largo del tiempo, pero el registro de quién hizo cada llamada a la API es otro servicio. |  |
| Amazon CloudWatch (`cloudwatch`) | 🔴 Incorrecto | — | Guarda métricas y logs que le envíes, pero no registra por sí mismo las llamadas a la API de la cuenta. |  |
| AWS X-Ray (`x-ray`) | 🔴 Incorrecto | — | Sigue pedidos dentro de una aplicación; no audita las acciones sobre la cuenta. |  |

Pistas:

1. La auditoría pregunta quién hizo cada cambio, no cómo quedó el recurso.

### Casillero `compliance`

> Registra la configuración de cada recurso y la evalúa contra reglas, incluida la deriva de las pilas.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Config (`config`) | 🟢 Óptimo | `detect-noncompliance` | Registra la configuración de los recursos y la evalúa con reglas administradas o propias (hay una que marca las pilas con deriva). Los paquetes de conformidad se despliegan en toda la organización y un agregador junta los resultados en una cuenta. | [1](https://docs.aws.amazon.com/config/latest/developerguide/WhatIsConfig.html) [2](https://docs.aws.amazon.com/config/latest/developerguide/cloudformation-stack-drift-detection-check.html) [3](https://docs.aws.amazon.com/config/latest/developerguide/conformance-packs.html) [4](https://docs.aws.amazon.com/config/latest/developerguide/aggregate-data.html) |
| AWS Security Hub (`security-hub`) | 🔴 Incorrecto | — | Prioriza hallazgos y tiene controles de postura, pero esos controles se apoyan en el registro de configuración de otro servicio y no detectan la deriva de las pilas. |  |
| Amazon GuardDuty (`guardduty`) | 🔴 Incorrecto | — | Detecta amenazas analizando actividad; no evalúa si la configuración de un recurso cumple una política. |  |
| Amazon Inspector (`inspector`) | 🔴 Incorrecto | — | Busca vulnerabilidades de software en instancias e imágenes; no evalúa reglas de configuración. |  |

Pistas:

1. Necesitás un inventario de cómo está configurado cada recurso y reglas que lo evalúen.

### Casillero `remediation`

> Procedimientos estándar de corrección que se ejecutan solos sobre el recurso que incumple.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Systems Manager (`systems-manager`) | 🟢 Óptimo | `auto-remediation` | Los runbooks de automatización (muchos ya escritos por AWS, como bloquear el acceso público a un bucket) se asocian a una regla de cumplimiento y se ejecutan solos sobre el recurso que la incumple, sin código propio que mantener. | [1](https://docs.aws.amazon.com/config/latest/developerguide/remediation.html) [2](https://docs.aws.amazon.com/config/latest/developerguide/setup-autoremediation.html) [3](https://docs.aws.amazon.com/systems-manager/latest/userguide/systems-manager-automation.html) |
| AWS Lambda (`lambda`) | 🟠 Aceptable | `auto-remediation` | Una función disparada por el evento de incumplimiento puede corregir el recurso, pero cada caso es código propio que hay que escribir, probar y mantener, cuando ya existen procedimientos estándar listos para usar. | [1](https://docs.aws.amazon.com/lambda/latest/dg/welcome.html) |
| AWS CodeDeploy (`codedeploy`) | 🔴 Incorrecto | — | Despliega aplicaciones; no ejecuta acciones de corrección sobre un recurso puntual. |  |
| AWS Step Functions (`step-functions`) | 🔴 Incorrecto | — | Orquesta pasos, pero no trae acciones de corrección listas: cada paso igual tendría que programarse. |  |

Pistas:

1. Ya existen documentos con pasos de corrección escritos por AWS para los casos comunes.

### Casillero `events`

> Bus que recibe los cambios de cumplimiento de todas las cuentas y los filtra según reglas.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon EventBridge (`eventbridge`) | 🟢 Óptimo | `notify-team` | Cada cambio de cumplimiento genera un evento; una regla filtra solo los que pasaron a "no cumple" y los envía a sus destinos. Los eventos de varias cuentas pueden llegar a un bus central en la cuenta de seguridad. | [1](https://docs.aws.amazon.com/config/latest/developerguide/monitor-config-with-cloudwatchevents.html) [2](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-what-is.html) |
| Amazon SNS (`sns`) | 🟠 Aceptable | `notify-team` | El registro de configuración puede publicar sus notificaciones directo en un tópico, pero manda todo (cambios de configuración, entregas, evaluaciones) sin filtrar: el equipo recibe mucho ruido además de los incumplimientos. | [1](https://docs.aws.amazon.com/config/latest/developerguide/notifications-for-AWS-Config.html) |
| Amazon SQS (`sqs`) | 🔴 Incorrecto | — | Retiene mensajes para un consumidor, pero no filtra eventos por contenido ni los reparte a varios destinos. |  |
| Amazon Kinesis Data Streams (`kinesis-data-streams`) | 🔴 Incorrecto | — | Es un stream para procesar grandes volúmenes de datos; no enruta eventos sueltos según reglas. |  |

Pistas:

1. Lo que importa no es cada cambio, sino solo los que pasan a incumplir.

### Casillero `notify`

> Reparte cada aviso de incumplimiento al correo y al chat del equipo de seguridad.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon SNS (`sns`) | 🟢 Óptimo | `notify-team` | Un tópico de pub/sub entrega cada mensaje a todos sus suscriptores en el momento: correo, chat a través de integraciones, u otros destinos. | [1](https://docs.aws.amazon.com/sns/latest/dg/welcome.html) |
| Amazon SQS (`sqs`) | 🔴 Incorrecto | — | Guarda el mensaje hasta que alguien lo busque; no avisa a personas. |  |
| Amazon MQ (`mq`) | 🔴 Incorrecto | — | Un broker para aplicaciones que hablan protocolos de mensajería; no entrega correos ni avisos a personas. |  |

Pistas:

1. Un mensaje, varios destinatarios, en el momento.

## Referencias

- [StackSets: pilas en varias cuentas y regiones](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/what-is-cfnstacksets.html)
- [Corrección de recursos que no cumplen con AWS Config](https://docs.aws.amazon.com/config/latest/developerguide/remediation.html)
