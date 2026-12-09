# Rutas de certificación (F4.1) · Diseño

- Fecha: 2026-12-09
- RF: RF-NAV-07 (sin el modo examen, RF-PLAY-12, que sigue en F7)
- Estado: aprobado por el mantenedor

## Intención
Mostrar una novedad visible en la web: que el jugador elija un camino de aprendizaje según una certificación de AWS y vea su progreso en esa ruta. Se adelanta una parte de F7, como ya se hizo con F4 MVP para la demo.

## Objetivos
- `content/certifications.yaml` con **CLF-C02** y **SAA-C03**: código, nombre, enlace a la guía oficial, versión de la guía, dominios (número y nombre tal como figuran en la guía) y la ruta ordenada de escenarios.
- Campo opcional `certifications: [{ exam, domains: [n] }]` en `scenario.yaml`. No cambia respuestas ni grados: no se sube `version`.
- Validación: cada etiqueta apunta a un examen y un dominio existentes; la ruta solo lista escenarios existentes y etiquetados con ese examen.
- Web: página «Rutas» (una tarjeta por certificación → ruta ordenada con progreso; los bloqueados se ven bloqueados, la ruta no saltea RF-NAV-03) y filtro por certificación y dominio en el listado.
- Cada certificación enlaza su **guía oficial del examen en PDF** (además de la página de la guía), para que el usuario vea qué entra en el examen. El enlace apunta al PDF publicado por AWS; no se copia el PDF al repo.
- Aviso: práctica de diseño relacionada con los dominios del examen, no preparación oficial ni garantía; no afiliación con AWS (RF-OPS-03).

## No objetivos
Modo examen, certificación en el onboarding, escenarios nuevos, otros exámenes.

## Anti-objetivos
- Incluir preguntas de examen o contenido "parecido al examen" (CA RF-NAV-07).
- Inventar dominios: salen de las guías oficiales; si no se pueden confirmar, `TODO(verificar)`.
- Lógica de progreso o desbloqueo duplicada en la UI: se reutiliza la del motor.

## Restricciones
Paquetes puros sin `fs`/`fetch`; Zod en la frontera del archivo; accesibilidad según [accesibilidad](../../accesibilidad.md); sin dependencias nuevas.

## Enfoques considerados
1. **Fase adelantada F4.1, solo rutas + filtro** (elegido): visible, chico, sin tocar el motor de evaluación.
2. Rutas + modo examen juntos (F7 tal cual): más grande y el modo examen no suma a la novedad.
3. Ruta personalizada por áreas sin certificaciones: no responde a lo pedido y repite lo que ya hace el onboarding.

## Decisiones del mantenedor
- Exámenes iniciales: CLF-C02 y SAA-C03.
- La UI muestra el código del examen (uso descriptivo permitido por RF-NAV-07).

## Queda al implementador
Dónde se agrega la regla de lint (C0xx), el orden de cada ruta, la etiqueta de cada escenario con sus dominios, y el layout de la página siguiendo `docs/design`.
