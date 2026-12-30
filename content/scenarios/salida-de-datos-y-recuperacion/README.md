<!-- Archivo generado por pnpm content:gen a partir de scenario.yaml. No se edita a mano. -->

# Cortar la salida de datos y recuperar lo borrado

> ⚠️ **Spoilers:** esta ficha contiene las respuestas del escenario. Si lo querés jugar, no sigas leyendo.

Si alguien logra entrar, que no pueda llevarse los archivos ni destruir las copias. Salida a internet controlada, caminos privados y respaldos que nadie puede borrar.

| Campo | Valor |
|---|---|
| Id | `salida-de-datos-y-recuperacion` |
| Versión | 1 |
| Estado | beta |
| Nivel | 300 |
| Áreas | `security`, `networking`, `storage` |
| Duración estimada | 12 min |
| Autores | @elissamburu |
| Paleta | auto |

## Contexto

Un **estudio de arquitectura** guarda planos y contratos de sus clientes. Su aplicación corre en
una subred privada, pero hoy puede conectarse a **cualquier dirección de internet**.

El equipo parte de una idea incómoda: **algún día alguien va a entrar**. Un atacante
automatizado que consigue credenciales busca datos en masa y los saca lo antes posible. Por eso
quieren limitar el daño:

- la aplicación solo puede hablar con el **proveedor de firma digital** y con los servicios de
  AWS que usa;
- saber **dónde hay datos sensibles** y **quién leyó** cada archivo;
- como precaución, tener copias que **nadie pueda borrar** antes de tiempo, ni con permisos de
  administrador.

La aplicación lee **cientos de GB por día** del almacenamiento de archivos.

## Objetivos

| Id | Tipo | Categoría | Objetivo |
|---|---|---|---|
| `approved-egress` | Restricción | security | La aplicación solo se conecta a destinos aprobados; todo lo demás se bloquea. |
| `untouchable-copies` | Restricción | durability | Las copias de respaldo no se pueden borrar ni modificar durante su retención, tampoco con permisos de administrador. |
| `know-the-data` | Meta | compliance | El equipo sabe dónde hay datos sensibles y puede reconstruir quién leyó cada archivo. |
| `low-cost` | Meta | cost | Mover cientos de GB por día hacia el almacenamiento no agrega costo de red. |

## Diagrama con las respuestas óptimas

Los casilleros tienen borde punteado.

```mermaid
flowchart LR
  n_signature{{"Firma digital"}}
  n_security_team(["Equipo de seguridad"])
  subgraph g_region["Región"]
    subgraph g_vpc["Red de la aplicación"]
      subgraph g_private["Subred privada"]
        n_app["Amazon EC2"]
      end
      n_egress["AWS Network Firewall"]
      n_storage_path["Gateway VPC endpoint"]
      n_services_path["Interface VPC endpoint (AWS PrivateLink)"]
    end
    n_files["Amazon S3"]
    n_data_discovery["Amazon Macie"]
    n_read_log["AWS CloudTrail"]
    n_locked_copies["AWS Backup"]
  end
  n_app ==>|"1. Lee planos y contratos"| n_storage_path
  n_storage_path ==>|"2. Por la red de AWS"| n_files
  n_app -->|"3. Llama a otros servicios"| n_services_path
  n_app -->|"4. Intenta salir"| n_egress
  n_egress -->|"5. Solo destinos aprobados"| n_signature
  n_data_discovery --o|"6. Busca datos sensibles"| n_files
  n_files -.->|"7. Lecturas y borrados"| n_read_log
  n_files ==>|"8. Copia programada"| n_locked_copies
  n_read_log -.->|"9. Reconstruye qué se leyó"| n_security_team
  classDef slot stroke-dasharray: 6 4,stroke-width:2px
  class n_egress,n_storage_path,n_services_path,n_data_discovery,n_read_log,n_locked_copies slot
```

## Respuestas

### Casillero `egress`

> Inspecciona todo lo que sale de la red hacia internet y deja pasar solo los dominios aprobados.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Network Firewall (`network-firewall`) | 🟢 Óptimo | `approved-egress` | Filtra el tráfico en el borde de la red. Con una lista de dominios permitidos, niega los destinos que no figuran en ella, así que un servidor comprometido no puede mandar archivos a una dirección cualquiera. Hay que dirigir el tráfico de salida para que pase por él. | [1](https://docs.aws.amazon.com/network-firewall/latest/developerguide/what-is-aws-network-firewall.html) [2](https://docs.aws.amazon.com/network-firewall/latest/developerguide/stateful-rule-groups-domain-names.html) |
| AWS WAF (`waf`) | 🔴 Incorrecto | viola `approved-egress` | Revisa los pedidos web que entran a una aplicación; no controla las conexiones que salen de la red. |  |
| NAT gateway (`nat-gateway`) | 🔴 Incorrecto | viola `approved-egress` | Da salida a internet a una subred privada, pero no filtra por destino: deja salir hacia cualquier dominio. |  |

Pistas:

1. No es lo que entra: es lo que sale.
2. Es un firewall para toda la red, con listas de dominios.

### Casillero `storage-path`

> Camino privado hacia el almacenamiento de archivos, por tabla de rutas, para cientos de GB por día.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Gateway VPC endpoint (`vpc-gateway-endpoint`) | 🟢 Óptimo | `approved-egress`, `low-cost` | Lleva el tráfico al almacenamiento por la red de AWS, sin pasar por internet y sin cargo adicional. Una política en el endpoint puede limitarlo a los depósitos de la empresa, para que no sirva de atajo hacia uno ajeno. | [1](https://docs.aws.amazon.com/vpc/latest/privatelink/gateway-endpoints.html) [2](https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-access.html) |
| Interface VPC endpoint (AWS PrivateLink) (`vpc-interface-endpoint`) | 🟠 Aceptable | `low-cost` | También llega al almacenamiento por un camino privado y admite políticas. Pero se cobra por hora y por GB procesado, y acá se mueven cientos de GB por día desde la misma región. | [1](https://docs.aws.amazon.com/AmazonS3/latest/userguide/privatelink-interface-endpoints.html) [2](https://aws.amazon.com/privatelink/pricing/) |
| NAT gateway (`nat-gateway`) | 🔴 Incorrecto | viola `low-cost` | Funciona como salida hacia direcciones públicas y cobra por cada GB procesado; además mezcla este tráfico con el que hay que vigilar. |  |
| Internet gateway (`internet-gateway`) | 🔴 Incorrecto | viola `approved-egress` | Abre la red a internet: es justo lo que el equipo quiere evitar. |  |

Pistas:

1. Hay dos tipos de camino privado. Uno no tiene cargo adicional.

### Casillero `services-path`

> Direcciones privadas dentro de la red para llegar a las API de los demás servicios de AWS que usa la aplicación.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Interface VPC endpoint (AWS PrivateLink) (`vpc-interface-endpoint`) | 🟢 Óptimo | `approved-egress` | Crea una interfaz de red con una dirección privada en la subred para cada servicio de AWS que haga falta. La aplicación los usa sin salir a internet, y la lista de dominios aprobados queda corta. | [1](https://docs.aws.amazon.com/vpc/latest/privatelink/create-interface-endpoint.html) |
| NAT gateway (`nat-gateway`) | 🔴 Incorrecto | viola `approved-egress` | Llega a los servicios por sus direcciones públicas y, de paso, a cualquier otro destino de internet. |  |
| Gateway VPC endpoint (`vpc-gateway-endpoint`) | 🔴 Incorrecto | — | Es el camino por tabla de rutas y solo existe para S3 y DynamoDB; no llega a las API de los demás servicios. |  |
| AWS Transit Gateway (`transit-gateway`) | 🔴 Incorrecto | — | Conecta redes entre sí; no da acceso privado a las API de los servicios de AWS. |  |

Pistas:

1. Cada servicio aparece como una dirección más dentro de tu red.

### Casillero `data-discovery`

> Recorre los archivos guardados y señala cuáles contienen datos personales, financieros o credenciales.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| Amazon Macie (`macie`) | 🟢 Óptimo | `know-the-data` | Analiza los objetos guardados con aprendizaje automático y patrones para encontrar datos sensibles, y también avisa sobre riesgos de acceso a los depósitos. Ayuda a decidir qué proteger primero y a saber qué se expuso en un incidente. | [1](https://docs.aws.amazon.com/macie/latest/user/what-is-macie.html) |
| Amazon Inspector (`inspector`) | 🔴 Incorrecto | — | Busca fallas en programas y puertos expuestos; no lee el contenido de los archivos. |  |
| Amazon GuardDuty (`guardduty`) | 🔴 Incorrecto | — | Detecta actividad sospechosa, pero no dice qué archivos contienen datos personales. |  |

Pistas:

1. No se puede proteger lo que no se sabe que existe.

### Casillero `read-log`

> Registra cada lectura de un archivo: qué identidad lo pidió, cuándo y desde qué dirección.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS CloudTrail (`cloudtrail`) | 🟢 Óptimo | `know-the-data` | Puede registrar la actividad sobre cada objeto, como lecturas y borrados. Atención: esos eventos de datos no se guardan por defecto, hay que activarlos antes del incidente, y tienen costo. | [1](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/logging-data-events-with-cloudtrail.html) |
| Amazon CloudWatch (`cloudwatch`) | 🔴 Incorrecto | — | Muestra métricas del almacenamiento, como cantidad de pedidos, pero no qué identidad leyó cada archivo. |  |
| AWS Config (`config`) | 🔴 Incorrecto | — | Registra cambios de configuración, por ejemplo si un depósito pasó a ser público; no las lecturas de archivos. |  |

Pistas:

1. Después de un incidente, alguien va a preguntar exactamente qué se llevaron.

### Casillero `locked-copies`

> Hace copias programadas de archivos y servidores, y las guarda bloqueadas contra borrado hasta que vence su retención.

| Servicio | Grado | Objetivos | Justificación | Referencias |
|---|---|---|---|---|
| AWS Backup (`backup`) | 🟢 Óptimo | `untouchable-copies` | Centraliza las copias de varios servicios en bóvedas. Con el bloqueo en modo de cumplimiento, pasado el período de gracia, nadie puede borrar las copias antes de tiempo, ni siquiera un administrador. Conviene probarlo con una retención corta: no tiene vuelta atrás. | [1](https://docs.aws.amazon.com/aws-backup/latest/devguide/vault-lock.html) [2](https://docs.aws.amazon.com/aws-backup/latest/devguide/s3-backups.html) |
| Amazon EBS (`ebs`) | 🔴 Incorrecto | viola `untouchable-copies` | Es el disco de los servidores. Copiar los archivos a otro disco no impide que alguien con permisos lo borre. |  |
| AWS Storage Gateway (`storage-gateway`) | 🔴 Incorrecto | — | Conecta sistemas de una oficina con el almacenamiento en la nube; no es donde se definen copias bloqueadas de estos recursos. |  |

Pistas:

1. Una copia que el atacante puede borrar no es una copia.

## Referencias

- [Cómo detectar y defenderse de la actividad de agentes de IA ARTEX en AWS (en inglés)](https://aws.amazon.com/blogs/security/how-to-detect-and-defend-against-artex-ai-agent-activity-in-your-aws-environment/)
