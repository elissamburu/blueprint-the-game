# Notas del autor · contencion-automatica-de-intrusiones

## Intención pedagógica
- Edición ARTEX: el FBI informó intrusiones que llegaron a acceso privilegiado en menos de tres horas. Si la respuesta espera a una persona, llega tarde; si es 100 % automática, puede romper producción. El escenario muestra el punto medio: contener solo, pedir permiso para lo destructivo.
- Distingue detectar, priorizar, disparar, coordinar, actuar, avisar e investigar: siete roles que suelen quedar mezclados.

## Decisiones de calibración
- **Systems Manager en la contención = naranja** por `low-upkeep`: es una alternativa válida con runbooks. Es la calibración más discutible; quien ya opera con runbooks podría preferirla.
- **Lambda y Systems Manager como coordinadores = naranja** por `low-upkeep`: las funciones durables y los runbooks con aprobación también cubren el rol, con más lógica propia en código o scripts.
- El detector también puede enviar hallazgos directo al bus de eventos. Se pasa por la lista única para cumplir `one-queue`.
- La copia de discos como evidencia se simplifica en la arista e5.

## Pendiente
- [ ] Jugarlo en preview y medir el tiempo real (`estimatedMinutes`).
