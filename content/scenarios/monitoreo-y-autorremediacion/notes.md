# Notas del autor · monitoreo-y-autorremediacion

## Intención pedagógica
- Nivel 200: el jugador arma el circuito completo **medir → alarmar → corregir → avisar solo si
  falla**, en vez de avisar a una persona por cada alarma.
- Muestra que el uso de disco (y la memoria) no son métricas estándar de las instancias: necesitan
  el agente. Es un clásico de SOA-C03.
- Dos caminos de corrección: la latencia se resuelve con capacidad (escalado) y el servicio colgado
  o el disco lleno con un runbook dentro de la instancia.

## Decisiones de calibración
- Sin respuestas `acceptable`: en cada casillero la alternativa razonable dentro del catálogo es la
  óptima, y las demás no cumplen el rol.
- **CloudTrail como rojo con `violates: [central-telemetry]`**: es el confundido típico con el
  servicio de monitoreo y no aporta métricas ni logs de la aplicación.
- **Lambda como rojo** en corrección: podría llamar a la API de Systems Manager, pero por sí sola no
  ejecuta comandos dentro de las instancias. Discutible si se quiere premiar la función como
  "pegamento"; se dejó en rojo para no confundir el rol del casillero.
- El balanceador y la flota son nodos fijos: el foco es observabilidad y operación, no la topología.

## TODO(verificar)
- TODO(verificar): los eventos de Automation de Systems Manager hacia EventBridge se emiten "best
  effort" según la doc; el aviso "solo si falló" depende de ese evento. Evaluar si conviene
  mencionarlo en la rationale.
- TODO(verificar): que la latencia del balanceador (`TargetResponseTime`) sea una métrica válida
  para una política de seguimiento de objetivo o si conviene describirlo como escalado por pasos
  con una alarma; la rationale lo deja general («una métrica supera el objetivo»).

## Pendiente
- [ ] `pnpm content:gen` (lo corre el lead).
- [ ] Jugarlo en preview y medir el tiempo real (`estimatedMinutes`).
