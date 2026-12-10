# Notas del autor · api-contenedores-despliegue-azul-verde

## Intención pedagógica
- Nivel 300: el jugador arma el camino completo de entrega continua para contenedores y distingue
  las tres piezas que suelen confundirse (orquestar el pipeline, compilar, desplegar).
- Tres restricciones `hard` (sin despliegues manuales, vuelta atrás automática, imágenes privadas)
  y dos `soft` (sin cortes, equipo chico) para separar lo que funciona de lo que conviene.
- El casillero de alarmas muestra que la vuelta atrás depende de una señal de métricas, no de
  auditoría ni de trazas.

## Decisiones de calibración
- **Controlador del azul/verde con dos óptimos**: CodeDeploy es la respuesta clásica de los
  exámenes (DOP-C02, DVA-C03); desde 2025 ECS también tiene su propia estrategia azul/verde. Se
  aceptan los dos como `optimal`. Si las métricas muestran confusión, revisar.
- **EC2 como naranja** en compilación y en capacidad: funciona, pero rompe la meta `soft` de no
  tener servidores ni nodos que parchear.
- **EKS como naranja**: puede hacerlo, pero el azul/verde con vuelta atrás por alarma necesita
  herramientas extra del ecosistema de Kubernetes.
- **NLB como naranja**: está soportado en los dos mecanismos de azul/verde, pero no ve códigos
  HTTP; la doc de ECS recomienda las métricas 5XX/4XX del ALB para las alarmas de despliegue.
- **Step Functions y EventBridge como rojos** en el casillero del pipeline, sin `violates`: se
  podría armar algo con ellos, pero no son un servicio de entrega continua. Discutible.

## TODO(verificar)
- TODO(verificar): que la vuelta atrás por alarmas de CloudWatch (`deploymentConfiguration.alarms`)
  aplique a la estrategia azul/verde nativa de ECS. La página de alarmas dice "solo para el
  controlador de despliegue `ECS`", que es el que usa la estrategia nativa, pero no lo afirma
  explícitamente para azul/verde.
- TODO(verificar): el tiempo extra de los cambios de tráfico con NLB (la doc de ECS dice
  "10 minutos adicionales" en las etapas de cambio de tráfico); la rationale lo deja general.
- TODO(verificar): la rationale de Lambda en compilación menciona el límite de 15 minutos por
  invocación; no afirma nada sobre el motor de contenedores.

## Pendiente
- [ ] `pnpm content:gen` (lo corre el lead).
- [ ] Jugarlo en preview y medir el tiempo real (`estimatedMinutes`).
