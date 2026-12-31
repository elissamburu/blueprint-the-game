<!-- Archivo generado por pnpm content:gen a partir de scenario.yaml. No se edita a mano. -->

# Una clave de acceso publicada por error

> ⚠️ **Spoilers:** esta ficha contiene las respuestas del escenario. Si lo querés jugar, no sigas leyendo.

Una clave permanente terminó en un repositorio público. Hay que dejar de depender de claves fijas y enterarse enseguida si alguien usa una credencial robada.

| Campo | Valor |
|---|---|
| Id | `clave-de-acceso-publicada` |
| Versión | 1 |
| Estado | beta |
| Nivel | 200 |
| Áreas | `security`, `devops` |
| Duración estimada | 9 min |
| Autores | @elissamburu |
| Paleta | auto |

## Contexto

En una **empresa de turnos médicos**, una persona del equipo subió por error una **clave de
acceso permanente** a un repositorio público. Un programa la encontró en minutos y empezó a
preguntar qué permisos tenía. La clave ya se desactivó, pero nadie sabe bien qué alcanzó a ver.

Al revisar, el equipo encontró el mismo problema en todos lados:

- cada desarrollador usa una **clave personal que no vence**;
- el **pipeline de despliegue**, que corre fuera de la nube, tiene otra;
- la aplicación lleva la contraseña del **proveedor de mensajería** escrita en el código.

Quieren que una credencial filtrada valga poco y dure poco, y enterarse rápido si alguien la usa.

## Objetivos

| Id | Tipo | Categoría | Objetivo |
|---|---|---|---|
| `no-permanent-keys` | Restricción | security | Ni las personas ni los programas usan claves permanentes para entrar a la cuenta. |
| `audit-trail` | Restricción | compliance | Queda registrado quién hizo cada acción en la cuenta, cuándo y desde dónde. |
| `early-warning` | Meta | security | El equipo se entera enseguida si una credencial se usa de forma extraña. |
| `low-upkeep` | Meta | operations | Poco para mantener: nada de rotar contraseñas a mano ni de revisar registros línea por línea. |

## Diagrama con las respuestas óptimas

Los casilleros tienen borde punteado.

```mermaid
flowchart LR
  n_developers(["Desarrolladores"])
  n_pipeline{{"Pipeline de despliegue"}}
  n_security_team(["Equipo de seguridad"])
  n_provider{{"Proveedor de mensajería"}}
  subgraph g_cloud["Nube"]
    n_staff_access["AWS IAM Identity Center"]
    n_workload_permissions["AWS IAM"]
    n_app["AWS Fargate"]
    n_secret_store["AWS Secrets Manager"]
    n_activity_log["AWS CloudTrail"]
    n_anomaly_detection["Amazon GuardDuty"]
  end
  n_developers -->|"1. Inician sesión"| n_staff_access
  n_pipeline -->|"2. Asume un rol"| n_workload_permissions
  n_workload_permissions --o|"3. Credenciales temporales"| n_app
  n_app -->|"4. Pide la contraseña"| n_secret_store
  n_secret_store --o|"5. Rota el valor"| n_provider
  n_app -.->|"6. Deja registro"| n_activity_log
  n_activity_log ==>|"7. Actividad de la cuenta"| n_anomaly_detection
  n_anomaly_detection -.->|"8. Avisa lo anómalo"| n_security_team
  classDef slot stroke-dasharray: 6 4,stroke-width:2px
  class n_staff_access,n_workload_permissions,n_secret_store,n_activity_log,n_anomaly_detection slot
```

## Respuestas

### Casillero `staff-access`

> Un solo lugar donde el personal inicia sesión y recibe credenciales que vencen para cada cuenta.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS IAM Identity Center (`iam-identity-center`) | 🟢 Óptimo | `no-permanent-keys`, `low-upkeep` | Conecta al personal con las cuentas de AWS: cada persona inicia sesión una vez y recibe credenciales temporales según los permisos asignados. Si una se filtra, vence sola. Al irse alguien, se corta el acceso en un solo lugar. | [1](https://docs.aws.amazon.com/singlesignon/latest/userguide/what-is.html) [2](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html) |
| Amazon Cognito (`cognito`) | 🔴 Incorrecto | — | Maneja el registro y el ingreso de los usuarios finales de una aplicación, no el acceso del personal a las cuentas de AWS. |  |
| AWS Organizations (`organizations`) | 🔴 Incorrecto | — | Agrupa cuentas y les pone límites, pero no es donde las personas inician sesión. |  |

Pistas:

1. Pensá en empleados, no en clientes de la aplicación.
2. Es un inicio de sesión único para el personal.

### Casillero `workload-permissions`

> Roles que la aplicación y el pipeline asumen para recibir credenciales temporales con los permisos justos.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS IAM (`iam`) | 🟢 Óptimo | `no-permanent-keys`, `low-upkeep` | Un rol no tiene claves permanentes: quien lo asume recibe credenciales temporales y solo los permisos del rol. La aplicación lo usa desde donde corre, y un pipeline externo puede asumirlo si se confía en su proveedor de identidad. | [1](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles.html) [2](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html) [3](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_providers_create_oidc.html) |
| AWS KMS (`kms`) | 🔴 Incorrecto | — | Administra claves para cifrar datos, no credenciales para entrar a la cuenta. El nombre confunde: son otras claves. |  |
| Amazon Cognito (`cognito`) | 🔴 Incorrecto | — | Es para los usuarios finales de una aplicación; no define qué puede hacer un programa en la cuenta. |  |

Pistas:

1. La mejor clave permanente es la que no existe.
2. Un programa puede tomar prestada una identidad por un rato.

### Casillero `secret-store`

> Guarda la contraseña del proveedor, la entrega a la aplicación cuando la pide y permite rotarla.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Secrets Manager (`secrets-manager`) | 🟢 Óptimo | `low-upkeep` | Saca la contraseña del código: la aplicación la pide en el momento de usarla. Permite automatizar la rotación, así que un valor filtrado deja de servir. Conviene para los secretos de terceros, que no se pueden reemplazar por un rol. | [1](https://docs.aws.amazon.com/secretsmanager/latest/userguide/intro.html) [2](https://docs.aws.amazon.com/secretsmanager/latest/userguide/rotating-secrets.html) |
| AWS KMS (`kms`) | 🔴 Incorrecto | — | Protege las claves de cifrado, pero no guarda ni entrega contraseñas de terceros. |  |
| AWS Certificate Manager (`acm`) | 🔴 Incorrecto | — | Emite y renueva certificados TLS; no guarda contraseñas de aplicaciones. |  |

Pistas:

1. Esta contraseña es de un tercero: no la podés reemplazar por un rol.

### Casillero `activity-log`

> Registra cada llamada a la API de la cuenta: quién la hizo, cuándo, desde qué dirección y con qué resultado.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS CloudTrail (`cloudtrail`) | 🟢 Óptimo | `audit-trail` | Las acciones de usuarios, roles y servicios quedan registradas como eventos. Permite responder qué hizo la clave filtrada antes de desactivarla. Para guardar la historia a largo plazo se crea un registro permanente que los envía a un almacenamiento. | [1](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-user-guide.html) |
| Amazon CloudWatch (`cloudwatch`) | 🔴 Incorrecto | viola `audit-trail` | Junta métricas y logs de aplicaciones; por sí solo no registra quién llamó a cada API de la cuenta. |  |
| AWS X-Ray (`x-ray`) | 🔴 Incorrecto | viola `audit-trail` | Sigue el recorrido de un pedido dentro de una aplicación para encontrar demoras; no audita la cuenta. |  |

Pistas:

1. Después de una filtración, la primera pregunta es: ¿qué hizo esa clave?

### Casillero `anomaly-detection`

> Analiza la actividad de la cuenta y avisa cuando una credencial se comporta distinto de lo habitual.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon GuardDuty (`guardduty`) | 🟢 Óptimo | `early-warning`, `low-upkeep` | Analiza la actividad de la cuenta y de la red en forma continua. Tiene hallazgos específicos para credenciales: pedidos anómalos, llamadas desde direcciones maliciosas o credenciales de una instancia usadas desde otro lado. No hay reglas que escribir. | [1](https://docs.aws.amazon.com/guardduty/latest/ug/guardduty_finding-types-iam.html) [2](https://docs.aws.amazon.com/guardduty/latest/ug/guardduty_data-sources.html) |
| Amazon Inspector (`inspector`) | 🔴 Incorrecto | — | Busca fallas conocidas en programas y puertos expuestos; no mira cómo se usa una credencial. |  |
| AWS WAF (`waf`) | 🔴 Incorrecto | — | Filtra pedidos web a una aplicación; una llamada a la API de AWS con una clave robada no pasa por ahí. |  |

Pistas:

1. Alguien tiene que leer esos registros todo el tiempo, y no puede ser una persona.
2. Es un servicio de detección de amenazas.

## Referencias

- [Cómo detectar y defenderse de la actividad de agentes de IA ARTEX en AWS (en inglés)](https://aws.amazon.com/blogs/security/how-to-detect-and-defend-against-artex-ai-agent-activity-in-your-aws-environment/)
