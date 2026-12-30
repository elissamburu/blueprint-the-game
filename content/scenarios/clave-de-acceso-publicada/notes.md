# Notas del autor · clave-de-acceso-publicada

## Intención pedagógica
- Edición ARTEX: según AWS, casi la mitad de los incidentes que atendió desde agosto de 2026 empezó con claves permanentes expuestas. El escenario enseña a que una credencial filtrada valga poco y dure poco.
- Separa tres casos que suelen mezclarse: personas, programas propios y secretos de terceros.

## Decisiones de calibración
- **Roles en el casillero de permisos = único verde.** El inicio de sesión del personal no sirve para programas.
- **KMS** aparece dos veces como rojo a propósito: «clave de acceso» y «clave de cifrado» se confunden por el nombre.
- La arista entre el registro y la detección es conceptual: el servicio de detección analiza esa actividad por su cuenta, sin que haya que conectarlos.
- La arista «Rota el valor» depende de que el proveedor permita cambiar la contraseña por API.

## Pendiente
- [ ] Jugarlo en preview y medir el tiempo real (`estimatedMinutes`).
