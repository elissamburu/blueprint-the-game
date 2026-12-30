<!-- Archivo generado por pnpm content:gen a partir de scenario.yaml. No se edita a mano. -->

# Encontrar fallas de diseño antes de publicar

> ⚠️ **Spoilers:** esta ficha contiene las respuestas del escenario. Si lo querés jugar, no sigas leyendo.

La revisión de seguridad llega siempre al final, cuando cambiar el diseño cuesta semanas. Hay que revisar desde el documento y frenar lo inseguro en el camino.

| Campo | Valor |
|---|---|
| Id | `modelado-de-amenazas-temprano` |
| Versión | 1 |
| Estado | beta |
| Nivel | 300 |
| Áreas | `security`, `devops` |
| Duración estimada | 12 min |
| Autores | @elissamburu |
| Paleta | auto |

## Contexto

Una **empresa de alquiler de autos** publica cambios todas las semanas. Seguridad revisa **al
final**, cuando ya está todo hecho. En la última revisión apareció un problema de diseño:
cualquier cliente podía ver las reservas de otro. Arreglarlo llevó un mes.

El equipo quiere mover la seguridad al principio, sin frenar el ritmo:

- revisar el **documento de diseño** y el código para encontrar amenazas antes de construir;
- que cada cambio pase por las mismas etapas, con **aprobación** antes de producción;
- que una imagen con **fallas críticas conocidas** no llegue a los clientes;
- que las contraseñas que usa la compilación **no estén en el código**;
- poder mostrar **quién aprobó** cada cambio.

## Objetivos

| Id | Tipo | Categoría | Objetivo |
|---|---|---|---|
| `design-first` | Restricción | security | Los riesgos de diseño se buscan en el documento y en el código, antes de construir. |
| `no-known-criticals` | Restricción | security | Nada con vulnerabilidades críticas conocidas llega a producción. |
| `no-secrets-in-code` | Restricción | security | Las contraseñas que usa la compilación no quedan escritas en el código. |
| `fast-feedback` | Meta | team | Quien desarrolla recibe la respuesta en el mismo flujo, sin esperar una reunión. |
| `traceability` | Meta | compliance | Se puede reconstruir quién aprobó y publicó cada cambio. |

## Diagrama con las respuestas óptimas

Los casilleros tienen borde punteado.

```mermaid
flowchart LR
  n_architect(["Arquitecta"])
  n_repository{{"Repositorio de código"}}
  subgraph g_cloud["Nube"]
    n_images["Amazon ECR"]
    n_production["Amazon ECS"]
    n_design_review["AWS Continuum"]
    n_stages["AWS CodePipeline"]
    n_builder["AWS CodeBuild"]
    n_build_secrets["AWS Secrets Manager"]
    n_image_scan["Amazon Inspector"]
    n_approval_log["AWS CloudTrail"]
  end
  n_architect -->|"1. Sube el diseño"| n_design_review
  n_repository ==>|"2. Suma el código"| n_design_review
  n_repository -.->|"3. Llega un cambio"| n_stages
  n_stages --o|"4. Compila y prueba"| n_builder
  n_builder -->|"5. Pide una contraseña"| n_build_secrets
  n_builder ==>|"6. Guarda la imagen"| n_images
  n_images ==>|"7. Imagen nueva"| n_image_scan
  n_image_scan --o|"8. Resultado del análisis"| n_stages
  n_stages --o|"9. Publica lo aprobado"| n_production
  n_stages -.->|"10. Quién aprobó"| n_approval_log
  classDef slot stroke-dasharray: 6 4,stroke-width:2px
  class n_design_review,n_stages,n_builder,n_build_secrets,n_image_scan,n_approval_log slot
```

## Respuestas

### Casillero `design-review`

> Lee el documento de diseño y el código, y devuelve las amenazas clasificadas, con su gravedad.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Continuum (`continuum`) | 🟢 Óptimo | `design-first`, `fast-feedback` | Arma un modelo de amenazas a partir de documentos de diseño, código o ambos: describe componentes, flujos y límites de confianza, y clasifica las amenazas con STRIDE. Se puede repetir cuando el diseño cambia. | [1](https://aws.amazon.com/about-aws/whats-new/2026/12/continuum-continuous-pentest-ga/) [2](https://docs.aws.amazon.com/securityagent/latest/userguide/what-is.html) |
| Amazon Inspector (`inspector`) | 🔴 Incorrecto | viola `design-first` | Encuentra fallas conocidas en lo que ya está construido. Que un cliente vea las reservas de otro es un error de diseño: no figura en ninguna lista de fallas publicadas. |  |
| Amazon GuardDuty (`guardduty`) | 🔴 Incorrecto | viola `design-first` | Detecta actividad sospechosa con el sistema en marcha, mucho después del diseño. |  |

Pistas:

1. Este problema se podía ver en el documento, antes de escribir código.
2. En re:Invent 2026 pasó a estar disponible para todos.

### Casillero `stages`

> Lleva cada cambio por las mismas etapas y espera una aprobación antes de producción.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS CodePipeline (`codepipeline`) | 🟢 Óptimo | `no-known-criticals`, `fast-feedback`, `traceability` | Modela y automatiza los pasos para publicar un cambio. Una acción de análisis puede fallar si se supera el umbral de vulnerabilidades críticas, y una aprobación manual detiene el flujo hasta que alguien con permiso decide. | [1](https://docs.aws.amazon.com/codepipeline/latest/userguide/approvals.html) [2](https://docs.aws.amazon.com/codepipeline/latest/userguide/action-reference-InspectorScan.html) |
| AWS Step Functions (`step-functions`) | 🔴 Incorrecto | — | Coordina flujos de trabajo generales. Se podría armar una entrega con él, pero habría que construir el origen, las etapas y el despliegue que un servicio de entrega ya trae. |  |
| Amazon EventBridge (`eventbridge`) | 🔴 Incorrecto | — | Reacciona a eventos sueltos; no lleva un cambio por etapas ni espera aprobaciones. |  |

Pistas:

1. Origen, compilación, análisis, aprobación, despliegue.

### Casillero `builder`

> Compila el código, corre las pruebas y arma la imagen, sin servidores propios de compilación.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS CodeBuild (`codebuild`) | 🟢 Óptimo | `fast-feedback` | Compila, prueba y produce artefactos sin que haya que instalar, actualizar ni escalar servidores de compilación. Si una prueba falla, el cambio se detiene ahí. | [1](https://docs.aws.amazon.com/codebuild/latest/userguide/welcome.html) |
| AWS CodeDeploy (`codedeploy`) | 🔴 Incorrecto | — | Instala una versión ya construida; no compila ni corre las pruebas del código. |  |
| AWS Batch (`batch`) | 🔴 Incorrecto | — | Corre trabajos de cómputo por lotes; no está integrado como etapa de compilación de una entrega. |  |

Pistas:

1. Es la etapa que convierte código en una imagen.

### Casillero `build-secrets`

> Entrega a la compilación las contraseñas que necesita, sin escribirlas en el código ni en su configuración.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Secrets Manager (`secrets-manager`) | 🟢 Óptimo | `no-secrets-in-code` | La compilación hace referencia al secreto por su nombre y lo recibe al ejecutarse; el valor no queda en el repositorio. Los permisos del rol de compilación deciden cuáles puede leer. | [1](https://docs.aws.amazon.com/secretsmanager/latest/userguide/intro.html) [2](https://docs.aws.amazon.com/codebuild/latest/userguide/build-spec-ref.html) |
| AWS KMS (`kms`) | 🔴 Incorrecto | — | Protege claves de cifrado; no guarda ni entrega contraseñas. |  |
| AWS Certificate Manager (`acm`) | 🔴 Incorrecto | — | Emite y renueva certificados TLS; no guarda contraseñas. |  |

Pistas:

1. Un repositorio no es lugar para una contraseña, aunque sea privado.

### Casillero `image-scan`

> Analiza las imágenes guardadas y avisa si contienen programas con vulnerabilidades conocidas.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Inspector (`inspector`) | 🟢 Óptimo | `no-known-criticals`, `fast-feedback` | Analiza las imágenes al subirlas y, con el análisis continuo, las vuelve a revisar cuando aparece una falla nueva. También ofrece una acción para el flujo de entrega que lo detiene si se supera el umbral de gravedad. | [1](https://docs.aws.amazon.com/inspector/latest/user/scanning-ecr.html) [2](https://docs.aws.amazon.com/codepipeline/latest/userguide/action-reference-InspectorScan.html) |
| Amazon Macie (`macie`) | 🔴 Incorrecto | — | Busca datos sensibles en archivos guardados; no revisa los programas de una imagen. |  |
| AWS WAF (`waf`) | 🔴 Incorrecto | viola `no-known-criticals` | Filtra pedidos web cuando la aplicación ya está publicada; no evita que una imagen vulnerable llegue a producción. |  |

Pistas:

1. La imagen trae programas de terceros. ¿Alguno tiene fallas publicadas?

### Casillero `approval-log`

> Registra quién aprobó, quién publicó y cuándo, en cada llamada a la API de la entrega.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS CloudTrail (`cloudtrail`) | 🟢 Óptimo | `traceability` | Las llamadas a la API del servicio de entrega quedan registradas como eventos, con la identidad que las hizo y la hora. Es la prueba de quién dio cada aprobación. | [1](https://docs.aws.amazon.com/codepipeline/latest/userguide/monitoring-cloudtrail-logs.html) |
| AWS X-Ray (`x-ray`) | 🔴 Incorrecto | — | Sigue pedidos dentro de la aplicación publicada; no sabe quién aprobó el cambio. |  |
| Amazon CloudWatch (`cloudwatch`) | 🔴 Incorrecto | — | Muestra métricas y logs de la compilación, pero no está pensado para auditar qué identidad aprobó cada paso. |  |

Pistas:

1. La auditoría va a preguntar por personas, no por métricas.
