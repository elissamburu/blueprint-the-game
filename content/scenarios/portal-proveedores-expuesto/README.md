<!-- Archivo generado por pnpm content:gen a partir de scenario.yaml. No se edita a mano. -->

# Un portal de proveedores olvidado y abierto a internet

> ⚠️ **Spoilers:** esta ficha contiene las respuestas del escenario. Si lo querés jugar, no sigas leyendo.

Un portal viejo que nadie mira recibe miles de pedidos automáticos. Hay que frenarlos, saber qué está sin parches y cerrar el acceso de administración.

| Campo | Valor |
|---|---|
| Id | `portal-proveedores-expuesto` |
| Versión | 1 |
| Estado | beta |
| Nivel | 100 |
| Áreas | `security`, `networking` |
| Duración estimada | 6 min |
| Autores | @elissamburu |
| Paleta | auto |

## Contexto

Una **distribuidora de alimentos** tiene un portal donde sus proveedores cargan facturas. Lo
armó un equipo que ya no está, corre en una instancia y **nadie lo revisa** desde hace meses.

Esta semana empezó a recibir miles de pedidos automáticos desde direcciones que cambian todo
el tiempo: prueban contraseñas y buscan páginas con fallas conocidas. Un atacante con un
**agente de IA** no usa trucos nuevos, pero prueba todo, rápido y sin cansarse.

Además, el puerto de administración quedó **abierto a internet** «por las dudas», para que la
persona de sistemas entre desde su casa.

El portal tiene que seguir funcionando para los proveedores.

## Objetivos

| Id | Tipo | Categoría | Objetivo |
|---|---|---|---|
| `filter-requests` | Restricción | security | Los pedidos maliciosos y los que llegan demasiado rápido se frenan antes de tocar el portal. |
| `no-open-admin` | Restricción | security | Ningún puerto de administración queda abierto a internet. |
| `known-weaknesses` | Meta | security | El equipo sabe en todo momento qué programas tienen fallas conocidas y qué quedó expuesto. |
| `low-upkeep` | Meta | operations | Poco trabajo de mantenimiento: hay una sola persona de sistemas. |

## Diagrama con las respuestas óptimas

Los casilleros tienen borde punteado.

```mermaid
flowchart LR
  n_suppliers(["Proveedores"])
  n_attacker(["Pedidos automáticos"])
  n_admin(["Persona de sistemas"])
  subgraph g_cloud["Nube"]
    n_filter["AWS WAF"]
    n_balancer["Application Load Balancer"]
    n_portal["Amazon EC2"]
    n_scanner["Amazon Inspector"]
    n_admin_access["AWS Systems Manager"]
  end
  n_suppliers -->|"1. Cargan facturas"| n_filter
  n_attacker -->|"1. Prueban de todo"| n_filter
  n_filter -->|"2. Pasa lo legítimo"| n_balancer
  n_balancer -->|"3. Llega al portal"| n_portal
  n_scanner --o|"4. Busca fallas"| n_portal
  n_admin --o|"5. Pide una sesión"| n_admin_access
  n_admin_access --o|"6. Administra la instancia"| n_portal
  classDef slot stroke-dasharray: 6 4,stroke-width:2px
  class n_filter,n_scanner,n_admin_access slot
```

## Respuestas

### Casillero `filter`

> Revisa cada pedido web: frena los de direcciones con mala reputación y los que llegan demasiado rápido.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS WAF (`waf`) | 🟢 Óptimo | `filter-requests`, `low-upkeep` | Inspecciona los pedidos HTTP antes de que el balanceador los pase al portal. Una regla por tasa limita a quien pide demasiado rápido, y las listas de reputación que mantiene AWS bloquean direcciones maliciosas, incluida la infraestructura de herramientas de ataque con agentes. Como las direcciones rotan, conviene usar las dos cosas juntas. | [1](https://docs.aws.amazon.com/waf/latest/developerguide/waf-rule-statement-type-rate-based.html) [2](https://docs.aws.amazon.com/waf/latest/developerguide/aws-managed-rule-groups-ip-rep.html) |
| AWS Shield (`shield`) | 🔴 Incorrecto | viola `filter-requests` | Protege contra ataques de denegación de servicio. No revisa cada pedido para reconocer una prueba de contraseñas o la búsqueda de una página con fallas. |  |
| Amazon GuardDuty (`guardduty`) | 🔴 Incorrecto | viola `filter-requests` | Detecta comportamiento sospechoso y avisa, pero no está en el camino del pedido: no frena nada antes de que llegue al portal. |  |

Pistas:

1. Tiene que estar en el camino del pedido, no mirar desde afuera.
2. Buscá un firewall que entienda pedidos web.

### Casillero `scanner`

> Busca en forma continua programas con fallas conocidas y puertos accesibles desde internet.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Inspector (`inspector`) | 🟢 Óptimo | `known-weaknesses`, `low-upkeep` | Descubre las instancias y las analiza en forma continua: compara los programas instalados con las fallas publicadas y avisa si un puerto quedó accesible desde internet. Vuelve a analizar cuando cambia algo o aparece una falla nueva. | [1](https://docs.aws.amazon.com/inspector/latest/user/what-is-inspector.html) [2](https://docs.aws.amazon.com/inspector/latest/user/findings-types.html) |
| Amazon Macie (`macie`) | 🔴 Incorrecto | — | Busca datos sensibles en el almacenamiento de objetos; no revisa los programas instalados en una instancia. |  |
| AWS Config (`config`) | 🔴 Incorrecto | — | Registra cómo están configurados los recursos y sus cambios; no compara los programas instalados con las fallas publicadas. |  |

Pistas:

1. Un atacante busca fallas conocidas. ¿Quién las encuentra antes?
2. Es un servicio de gestión de vulnerabilidades.

### Casillero `admin-access`

> Da acceso de administración a la instancia con los permisos de la cuenta, sin puertos de entrada abiertos.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Systems Manager (`systems-manager`) | 🟢 Óptimo | `no-open-admin`, `low-upkeep` | Abre una sesión en la instancia desde la consola o la línea de comandos sin puertos de entrada abiertos, sin servidores intermedios y sin claves SSH que cuidar. Los permisos de la cuenta deciden quién puede entrar. | [1](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager.html) |
| Internet gateway (`internet-gateway`) | 🔴 Incorrecto | viola `no-open-admin` | Conecta la red con internet: es parte de lo que hoy permite llegar al puerto de administración desde cualquier lado. |  |
| AWS Direct Connect (`direct-connect`) | 🔴 Incorrecto | — | Es un enlace físico dedicado entre una oficina y AWS: no sirve para una persona que entra desde su casa y suma costo y trabajo. |  |

Pistas:

1. ¿Y si no hiciera falta ningún puerto abierto?
2. El mismo servicio que administra flotas de instancias permite abrir una sesión en ellas.

## Referencias

- [Cómo detectar y defenderse de la actividad de agentes de IA ARTEX en AWS (en inglés)](https://aws.amazon.com/blogs/security/how-to-detect-and-defend-against-artex-ai-agent-activity-in-your-aws-environment/)
