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
- **Catálogo de servicios** (menú superior, o `index.html#catalogo`): 21 servicios en las 7 categorías del portal, con buscador, filtro por categoría y "Solo los de este escenario". Cada ficha muestra qué es el servicio, cuándo conviene, cuándo no, en qué escenario aparece y un enlace a su página de producto. Los servicios que colocaste como óptimos en el juego quedan marcados como "Dominado".

El escenario es una adaptación de `static-website-https` (sitio estático de una ONG con HTTPS) a OBS, CDN, DNS y SSL Certificate Manager.

## Pendiente antes de mostrarlo como producto

- **Marca**: el logo es un marcador ("HC" sobre rojo). Reemplazarlo por el asset oficial que entregue Huawei y confirmar con ellos colores y tipografía. El rojo `#c7000b` y la fuente HarmonyOS Sans (si está instalada; si no, la del sistema) son aproximaciones.
- **Íconos**: los servicios usan cuadros con la sigla. Huawei no publica un paquete descargable de íconos de arquitectura, como sí hace AWS: los íconos están dentro de su herramienta de diseño, el Design Center de InnoStage Workbench. Hay que pedírselos al equipo de Huawei junto con la autorización de uso. Cuando estén, se copian a [icons/](icons/README.md) con el nombre `<id>.svg` y el mockup los toma solo.
- **Contenido técnico — TODO(verificar)**: los nombres de servicios y las justificaciones son genéricas y no tienen referencias a la documentación oficial. En particular:
  - Que DNS resuelva el dominio raíz (sin `www`) hacia la CDN.
  - Que SSL Certificate Manager despliegue el certificado en la CDN y cómo se renueva.
  - Que la CDN use un bucket privado de OBS como origen.
  - El grado "aceptable" de Global Accelerator en el borde.
  - Las descripciones del catálogo ("qué es", "cuándo conviene", "cuándo no"). Los enlaces apuntan a las páginas de producto de `huaweicloud.com/intl/es-us/product/`, que respondieron bien el 05/11/2026. CSMS enlaza a DEW y RDS a `mysql.html`, porque no tienen página propia con esos nombres.
- **Alcance**: una edición multi-nube real implica catálogo, íconos, `kind` de grupos y contenido por proveedor. Eso no está en el [roadmap](../../../05-roadmap.md) y necesitaría un ADR propio.
