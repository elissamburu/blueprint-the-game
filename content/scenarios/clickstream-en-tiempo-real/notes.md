# Notas del autor · clickstream-en-tiempo-real

## Intención pedagógica
- Nivel 200: la cadena clásica de un lago de datos con streaming (ingesta → entrega → almacenamiento → catálogo → SQL sin servidores), pensada para DEA-C01 (dominios 1 y 2) y el dominio 3 de SAA-C03 (elegir el motor de datos y de ingesta adecuado).
- El foco está en dos confusiones del grupo `streaming-ingest`: **stream con consumidores propios vs servicio de entrega administrado**, y en que el catálogo de datos es una pieza separada del motor de consultas.
- Dos restricciones `hard` (`no-servers`, `sql-analysts`) para que EC2 y EBS sean rojos, y metas `soft` (reproceso, frescura, costo, poco código) para calibrar los naranjas.

## Decisiones de calibración
- **Entrega directa al servicio de entrega en el casillero de ingesta = naranja**: es un diseño válido y más simple, pero no retiene los eventos para reprocesar ni admite más consumidores (`replay-peaks`). Si las métricas muestran que se percibe como "injusto", reforzar el contexto (que ya pide reprocesar y sumar un tablero en vivo) antes de cambiar el grado.
- **Kafka administrado = naranja** por `simple-ops` y `low-cost`: tiene opción sin servidores, así que no viola `no-servers`.
- **Función propia para entregar = naranja** por `simple-ops`: funciona sin servidores, pero el agrupado, el formato y las particiones son código propio.
- **Data warehouse en el casillero de consultas = naranja**: con su modo sin servidores y consultas sobre el lago cumple las restricciones; pierde por modelo de cobro y por sumar un componente.
- **EMR en el casillero de consultas = rojo sin `violates`**: tiene modo sin servidores, así que no lo marco como violación de `no-servers`; pierde porque no es una experiencia de "escribir SQL y ver el resultado" para analistas que no programan. Discutible.

## TODO(verificar)
- TODO(verificar): la afirmación de que el modo sin servidores de MSK tiene "en general un costo base más alto" que un stream bajo demanda para este volumen. Se dejó en términos generales, sin cifras; revisar contra la página de precios de MSK y de Kinesis Data Streams.
- TODO(verificar): que la conversión a formato columnar de Firehose y las particiones dinámicas se puedan usar juntas con un stream como origen (las tres páginas citadas lo describen por separado).

## Pendiente
- [ ] Validar enlaces con el job de link-check (L017).
- [ ] Jugarlo en preview y medir el tiempo real (`estimatedMinutes`).
