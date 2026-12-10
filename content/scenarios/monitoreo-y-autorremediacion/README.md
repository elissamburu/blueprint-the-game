<!-- Archivo generado por pnpm content:gen a partir de scenario.yaml. No se edita a mano. -->

# Una tienda online que se arregla sola antes de despertar a la guardia

> ⚠️ **Spoilers:** esta ficha contiene las respuestas del escenario. Si lo querés jugar, no sigas leyendo.

Métricas y logs de toda la flota en un lugar, alarmas de latencia y disco, corrección automática y aviso solo cuando la automatización falla.

| Campo | Valor |
|---|---|
| Id | `monitoreo-y-autorremediacion` |
| Versión | 1 |
| Estado | beta |
| Nivel | 200 |
| Áreas | `observability`, `compute` |
| Duración estimada | 10 min |
| Autores | @elissamburu |
| Paleta | auto |

## Contexto

Una **tienda online** de artículos deportivos corre en una **flota de instancias** detrás de
un balanceador. Hoy, cuando algo anda mal, alguien de la guardia entra por la noche a una
instancia, mira los logs a mano y reinicia el servicio.

El equipo quiere dar vuelta eso:

- juntar **métricas y logs** de todas las instancias en un solo lugar, incluido el **uso de
  disco**, que no se mide sin instalar nada;
- tener **alarmas** sobre la **latencia** de la tienda y sobre el **disco**;
- que las fallas conocidas se **corrijan solas**: si el servicio deja de responder, reiniciarlo;
  si la latencia sube por exceso de tráfico, **sumar instancias**;
- que la guardia reciba un aviso **solo cuando la corrección automática falla**.

## Objetivos

| Id | Tipo | Categoría | Objetivo |
|---|---|---|---|
| `central-telemetry` | Restricción | operations | Métricas y logs de todas las instancias en un solo lugar, incluidos el uso de disco y la latencia. |
| `self-healing` | Restricción | operations | Las fallas conocidas se corrigen solas, sin que nadie entre a las instancias. |
| `quiet-on-call` | Meta | team | La guardia recibe un aviso solo cuando la corrección automática falla. |
| `pay-for-peaks` | Meta | cost | La capacidad extra se paga solo mientras hace falta. |

## Diagrama con las respuestas óptimas

Los casilleros tienen borde punteado.

```mermaid
flowchart LR
  n_shoppers(["Clientes de la tienda"])
  n_on_call(["Guardia"])
  subgraph g_cloud["Nube"]
    n_entry["Application Load Balancer"]
    n_fleet["Amazon EC2"]
    n_monitoring["Amazon CloudWatch"]
    n_routing["Amazon EventBridge"]
    n_remediation["AWS Systems Manager"]
    n_scaling["Amazon EC2 Auto Scaling"]
    n_notify["Amazon SNS"]
  end
  n_shoppers -->|"1. Compra en la tienda"| n_entry
  n_entry -->|"2. Reparte los pedidos"| n_fleet
  n_fleet ==>|"3. Disco, métricas y logs"| n_monitoring
  n_entry ==>|"3. Latencia de los pedidos"| n_monitoring
  n_monitoring --o|"4. Alarma de latencia"| n_scaling
  n_monitoring -.->|"4. Alarma de disco o servicio"| n_routing
  n_scaling --o|"5. Suma o saca instancias"| n_fleet
  n_routing --o|"5. Lanza la corrección"| n_remediation
  n_remediation --o|"6. Reinicia o limpia"| n_fleet
  n_remediation -.->|"7. Resultado de la corrección"| n_routing
  n_routing -.->|"8. Solo si falló"| n_notify
  n_notify -.->|"9. Aviso a la guardia"| n_on_call
  classDef slot stroke-dasharray: 6 4,stroke-width:2px
  class n_monitoring,n_routing,n_remediation,n_scaling,n_notify slot
```

## Respuestas

### Casillero `monitoring`

> Recibe métricas y logs de la flota y del balanceador, y dispara alarmas de latencia y de disco.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon CloudWatch (`cloudwatch`) | 🟢 Óptimo | `central-telemetry` | Junta métricas y logs en un solo lugar. El uso de disco no es una métrica estándar de las instancias: lo envía un agente instalado en cada una, que también manda los logs. Las alarmas vigilan esas métricas y la latencia del balanceador contra un umbral. | [1](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/Install-CloudWatch-Agent.html) [2](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/metrics-collected-by-CloudWatch-agent.html) [3](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/AlarmThatSendsEmail.html) |
| AWS CloudTrail (`cloudtrail`) | 🔴 Incorrecto | viola `central-telemetry` | Registra llamadas a la API de la cuenta; no junta métricas de disco ni logs de la aplicación. |  |
| AWS X-Ray (`x-ray`) | 🔴 Incorrecto | — | Muestra trazas de pedidos para diagnosticar latencia, pero no mide el disco ni dispara las alarmas de la flota. |  |
| AWS Config (`config`) | 🔴 Incorrecto | — | Registra cómo están configurados los recursos; no mide su rendimiento. |  |

Pistas:

1. El uso de disco se ve desde adentro de la instancia: hace falta un agente.

### Casillero `routing`

> Recibe los cambios de estado de las alarmas y de las correcciones, y los envía al destino que corresponde.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon EventBridge (`eventbridge`) | 🟢 Óptimo | `self-healing`, `quiet-on-call` | Cada cambio de estado de una alarma es un evento: una regla lo envía a la corrección automática. Otra regla escucha el resultado de esa corrección y, solo si falló, avisa a la guardia. | [1](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/cloudwatch-and-eventbridge.html) [2](https://docs.aws.amazon.com/systems-manager/latest/userguide/automation-cwe-target.html) [3](https://docs.aws.amazon.com/systems-manager/latest/userguide/monitoring-eventbridge-events.html) |
| Amazon SQS (`sqs`) | 🔴 Incorrecto | — | Guarda mensajes para que un consumidor los busque; no filtra eventos por contenido ni dispara acciones por sí sola. |  |
| Amazon Kinesis Data Streams (`kinesis-data-streams`) | 🔴 Incorrecto | — | Es un stream para grandes volúmenes de datos; no enruta eventos sueltos según reglas. |  |

Pistas:

1. Necesitás reglas del tipo «si pasa X, hacé Y».
2. La misma pieza escucha el resultado de la corrección para decidir si avisa.

### Casillero `remediation`

> Ejecuta pasos de corrección dentro de las instancias (reiniciar el servicio, limpiar el disco) sin entrar a mano.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Systems Manager (`systems-manager`) | 🟢 Óptimo | `self-healing` | Un runbook de automatización corre comandos en las instancias administradas (por ejemplo, reiniciar el servicio o borrar archivos temporales) sin abrir puertos ni entrar por SSH, y su resultado queda registrado. | [1](https://docs.aws.amazon.com/systems-manager/latest/userguide/systems-manager-automation.html) [2](https://docs.aws.amazon.com/systems-manager/latest/userguide/run-command.html) |
| AWS Lambda (`lambda`) | 🔴 Incorrecto | — | Corre código por evento, pero fuera de las instancias: por sí sola no puede ejecutar comandos dentro de ellas. |  |
| AWS CodeDeploy (`codedeploy`) | 🔴 Incorrecto | — | Despliega versiones nuevas de la aplicación; no está pensado para correr pasos de corrección ante una alarma. |  |

Pistas:

1. Buscá cómo ejecutar comandos en una flota de instancias sin conectarte a ninguna.

### Casillero `scaling`

> Suma instancias a la flota cuando sube la latencia y las saca cuando baja la demanda.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon EC2 Auto Scaling (`ec2-auto-scaling`) | 🟢 Óptimo | `self-healing`, `pay-for-peaks` | Un grupo con una política de escalado dinámico agrega instancias cuando una métrica supera el objetivo y las quita cuando baja, así que la capacidad extra se paga solo durante el pico. Además reemplaza las instancias que fallan los chequeos de salud. | [1](https://docs.aws.amazon.com/autoscaling/ec2/userguide/as-scaling-target-tracking.html) [2](https://docs.aws.amazon.com/autoscaling/ec2/userguide/as-scale-based-on-demand.html) [3](https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-health-checks.html) |
| AWS Lambda (`lambda`) | 🔴 Incorrecto | — | Escala sus propias ejecuciones, pero no agrega instancias a la flota de la tienda. |  |
| AWS Batch (`batch`) | 🔴 Incorrecto | — | Aprovisiona capacidad para trabajos por lotes que terminan, no para un sitio web que atiende pedidos. |  |

Pistas:

1. Pensá en un grupo de instancias con una política que mire la latencia.

### Casillero `notify`

> Avisa a la guardia por correo y por mensaje de texto cuando la corrección automática no alcanzó.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon SNS (`sns`) | 🟢 Óptimo | `quiet-on-call` | Un tópico de pub/sub entrega el aviso en el momento a todos sus suscriptores: correo, mensajes de texto o herramientas de guardia. | [1](https://docs.aws.amazon.com/sns/latest/dg/welcome.html) |
| Amazon SQS (`sqs`) | 🔴 Incorrecto | — | Retiene el mensaje hasta que alguien lo busque; no avisa a personas. |  |
| Amazon MQ (`mq`) | 🔴 Incorrecto | — | Un broker para aplicaciones; no entrega correos ni mensajes de texto. |  |

Pistas:

1. Un aviso, varios canales, en el momento.

## Referencias

- [Ejecutar automatizaciones a partir de eventos](https://docs.aws.amazon.com/systems-manager/latest/userguide/automation-cwe-target.html)
- [Métricas recolectadas por el agente de CloudWatch](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/metrics-collected-by-CloudWatch-agent.html)
