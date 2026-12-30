# Ediciones especiales: ARTEX y Novedades re:Invent 2026 · Diseño

- Fecha: 2026-12-29
- RF: RF-NAV-09 (nuevo). ADR: 0032 (nuevo)
- Estado: aprobado por el mantenedor en la conversación

## Intención
Aprovechar dos temas del momento para enseñar arquitectura que siga sirviendo después: defenderse de ataques hechos con agentes de IA (ARTEX) y usar lo presentado en re:Invent 2026.

## Qué ve el jugador
- Una sección **«Ediciones especiales»** (`/ediciones`) con una tarjeta por edición, y una página por edición (`/ediciones/<id>`): presentación, fecha de actualización, escenarios en orden con progreso y bloqueos, fuentes y, si corresponde, «Para seguir de cerca».
- La sección aparece en el menú solo si hay al menos una edición con escenarios.

| Edición | Nivel | Escenario | Id |
|---|---|---|---|
| ARTEX | 100 | Un portal de proveedores olvidado y abierto a internet | `portal-proveedores-expuesto` |
| ARTEX | 200 | Una clave de acceso publicada por error | `clave-de-acceso-publicada` |
| ARTEX | 300 | Contener una intrusión en minutos, sin esperar a la guardia | `contencion-automatica-de-intrusiones` |
| ARTEX | 300 | Cortar la salida de datos y recuperar lo borrado | `salida-de-datos-y-recuperacion` |
| re:Invent | 100 | Evidencia de auditoría siempre al día | `evidencia-de-auditoria-continua` |
| re:Invent | 200 | Agentes que entienden los datos de la empresa | `agentes-con-contexto-de-negocio` |
| re:Invent | 300 | Encontrar fallas de diseño antes de publicar | `modelado-de-amenazas-temprano` |

## Hechos en los que se apoya
- ARTEX no agrega técnicas, agrega velocidad y persistencia. Entradas vistas por AWS desde agosto: claves de acceso expuestas (casi la mitad), credenciales de instancias (cerca de un tercio) y aplicaciones expuestas o sin parches. [Guía de AWS](https://aws.amazon.com/blogs/security/how-to-detect-and-defend-against-artex-ai-agent-activity-in-your-aws-environment/), [alerta del FBI](https://www.ic3.gov/CSA/2026/261113.pdf).
- Disponibles (GA): [AWS Assurance](https://aws.amazon.com/about-aws/whats-new/2026/12/aws-assurance-ga/), [AWS Context](https://aws.amazon.com/about-aws/whats-new/2026/12/aws-context-is-now-generally-available/) y el [modelado de amenazas de AWS Continuum](https://aws.amazon.com/about-aws/whats-new/2026/12/continuum-continuous-pentest-ga/). Las ontologías de Context y varios de sus conectores siguen en preview.
- Las fuentes leídas **no** documentan borrado de respaldos por ARTEX. El cuarto escenario lo presenta como precaución, no como algo que ARTEX haya hecho.

## Decisiones del mantenedor
- Dos ediciones que comparten el mismo mecanismo.
- Un servicio en preview nunca es respuesta: solo aparece en «Para seguir de cerca».
- Solo defensa, con empresas ficticias y sin instrucciones de ataque.
- Se mantienen las reglas de desbloqueo. Escenarios en `beta`, con fuentes oficiales.
- Cuatro PR: decisión y requisitos; sección; escenarios ARTEX; escenarios re:Invent.

## No objetivos
Insignias propias, edición con fecha de cierre, filtro por edición en el listado, nivel 0, rediseño de Rutas.

## Anti-objetivos
- Nombrar víctimas reales o dar detalles que sirvan para atacar.
- Que la página de una edición revele las respuestas de sus escenarios. Las fuentes que nombran un servicio oculto van en las referencias del escenario, que se ven al terminar.
- Presentar algo en preview como disponible.

## Enfoques considerados
1. **Archivo `content/editions.yaml` con página propia** (elegido): se siente especial, tiene orden y reutiliza el progreso y las tarjetas de Rutas.
2. Una etiqueta en cada escenario: más barato, pero sin portada ni orden.
3. Reutilizar `certifications.yaml`: exige examen, dominios y guía oficial; mezcla ediciones con exámenes.

## Decisiones tomadas al escribir (corregibles)
- El escenario no lleva etiqueta de edición: la pertenencia vive solo en `editions.yaml`.
- El PR de la sección sale con la lista vacía; cada PR de contenido suma su edición. Así no se publica una portada sin escenarios.
- Los desbloqueos ya ganados son permanentes (RF-NAV-03), así que sumar los primeros escenarios de seguridad de nivel 100 no le cierra nada a nadie.

## Queda al implementador
Textos finales, coordenadas de los diagramas, íconos y layout dentro de `docs/design`.
