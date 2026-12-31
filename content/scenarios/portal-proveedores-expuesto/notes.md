# Notas del autor · portal-proveedores-expuesto

## Intención pedagógica
- Primer escenario de la edición ARTEX: la entrada más visible, una aplicación olvidada en internet. La idea es que las defensas conocidas siguen sirviendo; lo que cambia es la velocidad del atacante.
- Tres verbos distintos: **filtrar** (en el camino del pedido), **encontrar** (mirar la instancia) y **entrar** (sin puertos abiertos).

## Decisiones de calibración
- **Shield en el filtro = rojo con `violates`**: Shield Advanced se apoya en reglas de capa 7, pero el casillero pide revisar pedidos y límites por tasa. Es la confusión más discutible.
- **GuardDuty en el filtro = rojo**: detecta y avisa, no frena.
- Solo defensa: no se describe ninguna técnica de ataque en detalle.

## Pendiente
- [ ] Jugarlo en preview y medir el tiempo real (`estimatedMinutes`).
