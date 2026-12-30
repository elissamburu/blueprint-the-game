<!-- Archivo generado por pnpm content:gen a partir de scenario.yaml. No se edita a mano. -->

# Evidencia de auditoría siempre al día

> ⚠️ **Spoilers:** esta ficha contiene las respuestas del escenario. Si lo querés jugar, no sigas leyendo.

Una empresa de pagos junta capturas de pantalla durante semanas antes de cada auditoría. Quiere que la evidencia se reúna sola, en todas sus cuentas.

| Campo | Valor |
|---|---|
| Id | `evidencia-de-auditoria-continua` |
| Versión | 1 |
| Estado | beta |
| Nivel | 100 |
| Áreas | `security` |
| Duración estimada | 5 min |
| Autores | @elissamburu |
| Paleta | auto |

## Contexto

Una **empresa de pagos** pasa una auditoría de seguridad por año. Las semanas previas, tres
personas dejan todo para sacar **capturas de pantalla** y completar planillas. Cuando terminan,
la mitad ya quedó vieja: los equipos crean y borran recursos todos los días. Además, la
auditoría pide **documentos**, como políticas escritas y registros de capacitación.

La empresa tiene **doce cuentas** de AWS, una por equipo, y cada una se administra por su lado.

Quieren llegar a la próxima auditoría con la evidencia ya reunida, para todas las cuentas, y
poder mostrar **cómo estaba configurado** un recurso en una fecha pasada.

## Objetivos

| Id | Tipo | Categoría | Objetivo |
|---|---|---|---|
| `evidence-alone` | Restricción | compliance | La evidencia, técnica y documental, se mantiene al día en forma continua y ordenada según los requisitos de cada norma. |
| `every-account` | Restricción | compliance | Ninguna cuenta de la empresa queda afuera, tampoco las que se creen después. |
| `trace-changes` | Meta | compliance | Se puede mostrar cómo estaba configurado un recurso en una fecha pasada. |

## Diagrama con las respuestas óptimas

Los casilleros tienen borde punteado.

```mermaid
flowchart LR
  n_compliance(["Equipo de cumplimiento"])
  n_auditor(["Auditoría externa"])
  subgraph g_cloud["Nube"]
    n_payments_app["Amazon ECS"]
    n_payments_data["Amazon RDS"]
    n_account_tree["AWS Organizations"]
    n_evidence["AWS Assurance"]
    n_history["AWS Config"]
  end
  n_account_tree --o|"1. Incluye cada cuenta"| n_payments_app
  n_account_tree --o|"1. También las nuevas"| n_payments_data
  n_payments_app ==>|"2. Evidencia de los recursos"| n_evidence
  n_payments_data ==>|"3. Cada cambio"| n_history
  n_evidence -.->|"4. Qué falta y qué está"| n_compliance
  n_history ==>|"5. Estado en una fecha"| n_auditor
  n_compliance -->|"6. Entrega la evidencia"| n_auditor
  classDef slot stroke-dasharray: 6 4,stroke-width:2px
  class n_account_tree,n_evidence,n_history slot
```

## Respuestas

### Casillero `account-tree`

> Reúne las doce cuentas de la empresa bajo una sola administración, con las nuevas incluidas.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Organizations (`organizations`) | 🟢 Óptimo | `every-account` | Agrupa las cuentas de la empresa y permite administrarlas en conjunto. Los servicios que se integran con ella se pueden habilitar para todas las cuentas o para un grupo, en vez de configurar cada una por separado. | [1](https://docs.aws.amazon.com/organizations/latest/userguide/orgs_introduction.html) |
| AWS IAM (`iam`) | 🔴 Incorrecto | — | Define permisos dentro de una cuenta; no agrupa varias. |  |
| AWS Resource Access Manager (`ram`) | 🔴 Incorrecto | — | Comparte recursos puntuales entre cuentas; no las administra en conjunto. |  |

Pistas:

1. Doce cuentas sueltas son doce lugares donde olvidarse de algo.

### Casillero `evidence`

> Descubre recursos en todas las cuentas, reúne evidencia y la relaciona con los requisitos de cada norma.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Assurance (`assurance`) | 🟢 Óptimo | `evidence-alone`, `every-account` | Descubre recursos en forma continua, reúne evidencia y la relaciona con más de 15 marcos normativos, como SOC 2 y PCI DSS, o con uno propio. Para lo que no es técnico, como una política escrita, pide el documento y evalúa si alcanza. Está disponible desde diciembre de 2026, todavía no en todas las regiones. | [1](https://aws.amazon.com/about-aws/whats-new/2026/12/aws-assurance-ga/) [2](https://docs.aws.amazon.com/assurance/) |
| Amazon Inspector (`inspector`) | 🔴 Incorrecto | viola `evidence-alone` | Busca fallas conocidas en programas. Sus resultados sirven como un dato más, pero no arma la evidencia de una norma completa. |  |
| AWS Security Hub (`security-hub`) | 🔴 Incorrecto | viola `evidence-alone` | Ayuda a priorizar riesgos de seguridad. No pide ni evalúa documentos, como políticas o registros de capacitación, que una auditoría también exige. |  |
| AWS Config (`config`) | 🔴 Incorrecto | viola `evidence-alone` | Evalúa la configuración de los recursos contra reglas, que se pueden agrupar por norma. No reúne los documentos que también pide la auditoría. |  |
| Amazon CloudWatch (`cloudwatch`) | 🔴 Incorrecto | viola `evidence-alone` | Vigila métricas y logs; no los relaciona con los requisitos de una norma. |  |

Pistas:

1. No alcanza con detectar problemas: hay que mostrar evidencia por requisito.
2. Es un servicio de cumplimiento presentado en re:Invent 2026.

### Casillero `history`

> Guarda cómo estaba configurado cada recurso a lo largo del tiempo y qué cambió.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Config (`config`) | 🟢 Óptimo | `trace-changes` | Da una vista detallada de la configuración de los recursos, de cómo se relacionan y de cómo estaban en el pasado. Responde preguntas como «¿esta base estaba cifrada en marzo?». | [1](https://docs.aws.amazon.com/config/latest/developerguide/WhatIsConfig.html) |
| AWS CloudTrail (`cloudtrail`) | 🔴 Incorrecto | — | Registra quién hizo cada acción y cuándo. Es un complemento, pero reconstruir la configuración completa de un recurso a partir de esas acciones es trabajo manual. |  |
| AWS X-Ray (`x-ray`) | 🔴 Incorrecto | — | Sigue pedidos dentro de una aplicación; no guarda la configuración de los recursos. |  |

Pistas:

1. Es una línea de tiempo de la configuración, no de las personas.
