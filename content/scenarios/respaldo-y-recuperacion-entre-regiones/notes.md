# Notas del autor · respaldo-y-recuperacion-entre-regiones

## Intención pedagógica
- Nivel 200: recuperación ante la pérdida de una región entera, para el dominio 2 de SOA-C03 (confiabilidad y continuidad) y el dominio 4 de SAP-C03 (resiliencia y continuidad del negocio).
- Los objetivos de RPO y RTO son del negocio (minutos y una hora), no límites de servicios: el escenario no afirma cifras de los servicios salvo la latencia típica de replicación de la base global, que está en la documentación citada.
- La idea central: **réplica ≠ respaldo**. La base y los documentos se replican para cumplir RPO y RTO; los respaldos centralizados con bloqueo de bóveda protegen contra borrados y corrupción, que la réplica copia igual (lo explica la arista e9).
- Los casilleros de la base y de los documentos van de a pares (principal y secundaria) para que el jugador vea que la copia en la otra región es el mismo tipo de recurso.

## Decisiones de calibración
- **Réplica de lectura entre regiones del motor relacional clásico = naranja** por `rto-hour`: cumple el RPO de minutos con replicación asíncrona, pero la promoción es manual y hay que reconfigurar la aplicación.
- **Respaldos en el casillero de la base secundaria = rojo con `violates: [rpo-minutes]`**: restaurar desde copias periódicas pierde todo desde la última copia.
- **Acelerador global = naranja** por `low-cost`: conmuta bien, pero cobra un cargo fijo y un recargo por tráfico.
- **CDN = rojo sin `violates`**: su conmutación entre orígenes solo aplica a GET, HEAD y OPTIONS (verificado en la página de origin failover), así que no sirve para un back office que escribe.
- **Sistema de archivos replicado = naranja** por `low-cost` en ambos casilleros de documentos.

## TODO(verificar)
- TODO(verificar): que el acelerador global conmute "más rápido porque no depende de cachés de DNS" y su modelo de cobro (cargo fijo por hora más recargo por transferencia). Se dejó sin cifras; revisar contra la página de precios de Global Accelerator.
- TODO(verificar): que una réplica de lectura entre regiones de RDS cumpla un RPO de "unos minutos" en condiciones normales: la replicación es asíncrona y el atraso depende de la carga. Si se considera que no lo garantiza, pasar `rds` a rojo con `violates: [rpo-minutes]` (cambio de grado: subir `version` si ya está publicado).

## Pendiente
- [ ] Validar enlaces con el job de link-check (L017).
- [ ] Jugarlo en preview y medir el tiempo real (`estimatedMinutes`).
