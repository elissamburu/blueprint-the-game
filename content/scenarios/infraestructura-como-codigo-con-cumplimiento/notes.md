# Notas del autor · infraestructura-como-codigo-con-cumplimiento

## Intención pedagógica
- Nivel 300, multicuenta: el jugador separa **crear** (plantillas desplegadas en toda la
  organización), **detectar** (registro y evaluación de configuración), **corregir** (runbooks),
  **avisar** (bus de eventos + pub/sub) y **auditar** (registro de llamadas a la API).
- El par que más se confunde es "cómo quedó el recurso" (registro de configuración) vs. "quién lo
  cambió" (registro de llamadas a la API): por eso cada uno aparece como distractor del otro.
- La deriva se cubre por dos caminos: la detección de deriva de las pilas y la regla administrada
  `cloudformation-stack-drift-detection-check`, que la convierte en un incumplimiento más.

## Decisiones de calibración
- **Organizations y Control Tower, los dos `optimal`**: Control Tower se apoya en Organizations y
  agrega la landing zone; para lo que pide el escenario los dos cumplen.
- **Lambda como naranja** en corrección: funciona, pero es código propio por caso, contra la meta
  `soft` de usar procedimientos estándar.
- **SNS como naranja** en el bus de eventos: el canal de entrega del registro de configuración
  publica directo en un tópico, pero sin filtrar (mucho ruido).
- **Security Hub como rojo** (sin `violates`) en el casillero de cumplimiento: sus controles CSPM
  dependen de que AWS Config esté registrando y no cubren la deriva de las pilas. Discutible.
- No hay casillero de pipeline para las plantillas: se dejó el foco en gobierno y cumplimiento para
  no superar los 10 casilleros.

## TODO(verificar)
- TODO(verificar): que exista un runbook administrado por AWS para bloquear el acceso público de un
  bucket utilizable como corrección automática (se cita como ejemplo en la rationale).
- TODO(verificar): que, con permisos administrados por el servicio, los StackSets desplegados sobre
  una unidad organizativa lleguen solos a las cuentas nuevas (despliegue automático).
- TODO(verificar): que las cuentas miembro vean el registro de la organización pero no puedan
  modificarlo ni borrarlo (página `creating-trail-organization`).

## Pendiente
- [ ] `pnpm content:gen` (lo corre el lead).
- [ ] Jugarlo en preview y medir el tiempo real (`estimatedMinutes`).
