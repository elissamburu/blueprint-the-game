# Notas del autor · salida-de-datos-y-recuperacion

## Intención pedagógica
- Edición ARTEX: qué pasa si el atacante ya entró. Limitar lo que puede sacar y asegurar que la recuperación sea posible.
- Complementa a `private-vpc-service-access`: allá no hay ninguna salida a internet; acá hay una, y hay que controlarla.

## Decisiones de calibración
- **El borrado de copias es una precaución.** Las fuentes consultadas sobre ARTEX (AWS, FBI y Wiz) no lo documentan, y el contexto lo dice como precaución. No cambiarlo sin una fuente.
- **Endpoint de interfaz para el almacenamiento = naranja** por `low-cost`: cumple las restricciones, pero cobra por hora y por GB.
- **NAT Gateway hacia el almacenamiento = rojo por `low-cost`**, no por `approved-egress`: combinado con el firewall podría cumplir la restricción.
- En una arquitectura real la salida filtrada también necesita un NAT o un internet gateway detrás del firewall. No se dibuja para no sumar piezas; el foco es dónde se decide qué sale.

## Pendiente
- [ ] Jugarlo en preview y medir el tiempo real (`estimatedMinutes`).
