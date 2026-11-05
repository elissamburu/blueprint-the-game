# Mockup · Edición Huawei Cloud

Prototipo visual para mostrarle al equipo de Huawei Cloud cómo se vería una edición del juego con su look & feel. **No es código del juego**: es un HTML autocontenido, sin dependencias ni build, con datos de ejemplo. La evaluación real vive en `packages/game-engine`.

## Cómo abrirlo

Abrí [index.html](index.html) en el navegador (doble clic, o desde PowerShell: `Start-Process .\docs\design\mockups\huawei-cloud\index.html`).

## Qué muestra

- Brief del escenario con restricciones y metas.
- Tablero con grupos (nube, global, región), actores, casilleros y pasos del flujo numerados.
- Paleta de servicios de Huawei Cloud agrupada por las categorías de su portal, con buscador.
- Arrastrar, o elegir casillero y después servicio (los mismos comandos, [ADR-0008](../../../adr/0008-interaccion-desacoplada.md)).
- Feedback óptimo (verde), aceptable (naranja, en el casillero "Borde" con Global Accelerator) e incorrecto (rojo, con "Viola: …" en "Archivos" con ECS/EVS/SFS).
- Pistas con penalización, puntaje y resumen final.

El escenario es una adaptación de `static-website-https` (sitio estático de una ONG con HTTPS) a OBS, CDN, DNS y SSL Certificate Manager.

## Pendiente antes de mostrarlo como producto

- **Marca**: el logo es un marcador ("HC" sobre rojo). Reemplazarlo por el asset oficial que entregue Huawei y confirmar con ellos colores y tipografía. El rojo `#c7000b` y la fuente HarmonyOS Sans (si está instalada; si no, la del sistema) son aproximaciones.
- **Íconos**: los servicios usan cuadros con la sigla. Reemplazar por los íconos oficiales de arquitectura de Huawei Cloud si los autorizan.
- **Contenido técnico — TODO(verificar)**: los nombres de servicios y las justificaciones son genéricas y no tienen referencias a la documentación oficial. En particular:
  - Que DNS resuelva el dominio raíz (sin `www`) hacia la CDN.
  - Que SSL Certificate Manager despliegue el certificado en la CDN y cómo se renueva.
  - Que la CDN use un bucket privado de OBS como origen.
  - El grado "aceptable" de Global Accelerator en el borde.
- **Alcance**: una edición multi-nube real implica catálogo, íconos, `kind` de grupos y contenido por proveedor. Eso no está en el [roadmap](../../../05-roadmap.md) y necesitaría un ADR propio.
