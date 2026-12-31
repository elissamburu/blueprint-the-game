# Notas del autor · modelado-de-amenazas-temprano

## Intención pedagógica
- Edición re:Invent 2026. Presenta el modelado de amenazas de AWS Continuum (GA el 1 de diciembre de 2026) dentro de una entrega conocida.
- Contrapone **falla de diseño** (nadie la publicó en una lista) y **vulnerabilidad conocida**: necesitan herramientas distintas.

## Decisiones de calibración
- **Inspector** es rojo en la revisión del diseño y verde en el análisis de imágenes: es el contraste central.
- El flujo de entrega decide si publica, según el resultado del análisis (e8) y la aprobación.
- Solo se usa la parte de Continuum disponible: el modelado de amenazas. Otras partes (amenazas, agentes, cadena de suministro) siguen en preview.

## TODO(verificar)
- TODO(verificar): la guía de usuario todavía se llama «AWS Security Agent (now part of AWS Continuum)». Revisar el enlace cuando AWS la renombre.

## Pendiente
- [ ] Jugarlo en preview y medir el tiempo real (`estimatedMinutes`).
