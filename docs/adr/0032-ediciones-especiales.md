# 0032 · Ediciones especiales

- Estado: Propuesto
- Fecha: 2026-12-30

## Contexto
El mantenedor quiere agrupar escenarios alrededor de un tema del momento, con portada, orden y fuentes: defensa ante ataques con agentes de IA (ARTEX) y novedades de re:Invent 2026. Hoy el contenido se agrupa por área, por nivel y por ruta de certificación (RF-NAV-07), y ninguna de esas formas sirve: un área es permanente y define desbloqueos, y una ruta exige un examen con sus dominios oficiales.

Además, los anuncios de re:Invent mezclan servicios disponibles (GA) con otros en preview, que pueden cambiar de nombre, de comportamiento o no publicarse.

## Decisión
1. **Archivo compartido `content/editions.yaml`**: cada edición tiene id, título, resumen, presentación, fecha de actualización, fuentes, una lista opcional «Para seguir de cerca» y la ruta ordenada de escenarios. El formato está en [03 §6](../03-modelo-de-escenarios.md).
2. **La pertenencia vive solo en ese archivo.** El escenario no lleva etiqueta de edición: agregarlo o sacarlo de una edición no toca `scenario.yaml` ni su `version`.
3. **Un servicio en preview nunca es una respuesta** `optimal` ni `acceptable` en ningún escenario. Puede aparecer en «Para seguir de cerca», con la etiqueta «En preview».
4. **La página de una edición no revela respuestas**: el lint (C017) falla si sus textos nombran un servicio oculto en un escenario de su ruta.
5. **No hay reglas nuevas de juego**: el progreso sale de `routeProgress` y los bloqueos de RF-NAV-03.
6. `index.json` pasa a `schemaVersion: 3` e incluye las ediciones que tienen al menos un escenario listado.

## Alternativas consideradas
- **Etiqueta `edition` en cada escenario**: más barata, pero sin portada, fuentes ni orden.
- **Reutilizar `certifications.yaml`**: exige examen, dominios y guía oficial. Hacerlos opcionales debilitaría la validación de las rutas y mezclaría ediciones con exámenes.
- **Un área por edición**: las áreas definen desbloqueos y se eligen en el onboarding; un tema pasajero no debería cambiar ninguna de las dos cosas.

## Consecuencias
- Una edición nueva es un PR de contenido, sin código.
- Las ediciones envejecen: `updatedAt` es visible y, cuando un servicio de «Para seguir de cerca» sale de preview, se actualiza el archivo por PR.
- Los escenarios siguen apareciendo en el listado y en sus áreas como cualquier otro.
