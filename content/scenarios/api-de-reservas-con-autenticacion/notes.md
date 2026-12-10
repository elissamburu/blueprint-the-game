# Notas del autor · api-de-reservas-con-autenticacion

## Intención pedagógica
- Patrón clásico de DVA: app móvil → directorio de usuarios (Cognito) → API REST con autorizador → función → tabla clave-valor, con trazas de punta a punta.
- **Diferencia con `serverless-pdf-processing`**: acá el foco es **identidad y autorización** (registro, login, tokens, "cada jugador ve solo lo suyo") y **observabilidad** (trazas), no la ingesta asíncrona de archivos. No hay almacenamiento de objetos, colas ni IA.
- **Autorización por identidad del token**: la función usa el id del jugador que viene en los claims del token ya validado por la API como clave de partición, nunca un parámetro que manda la app. Es la idea central de `own-bookings-only`.
- **REST y no HTTP API**: el trazado con X-Ray en API Gateway existe para las API REST (la página oficial dice "REST APIs"). Por eso el rol y el contexto dicen "API REST" y una pista lo remarca.

## Decisiones de calibración discutibles
- **ALB = naranja** (`low-cost`): cobra por hora aunque no haya pedidos y su autenticación integrada (OIDC/Cognito) está pensada para navegadores con redirecciones y cookies; con tokens de app móvil hay que validarlos en código. Podría discutirse rojo por `own-bookings-only`, pero se puede cumplir validando en la función.
- **Aurora y RDS = naranja** (`predictable-latency`, `low-cost`): funcionan, pero suman conexiones desde funciones, esquema y (en RDS) costo por hora. No violan `no-servers` porque son administradas (no se gestionan sistema operativo ni parches).
- **CloudWatch = naranja** en trazas: con logs y métricas se detecta la lentitud, pero no se ve el pedido de punta a punta sin correlacionar a mano.
- **AppSync = rojo** sin `violates`: funciona con Cognito y trazas, pero el contexto fija una API REST ya usada por el cliente.
- **DynamoDB en el directorio de usuarios = rojo** sin `violates`: no rompe una restricción, pero obliga a programar el login, que el equipo descartó.

## TODO(verificar)
- TODO(verificar): que la URL `https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/HowItWorks.CoreComponents.html` siga vigente (no se abrió en esta sesión).
- TODO(verificar): la afirmación de la rationale de ALB sobre su autenticación integrada orientada a navegadores (redirecciones/cookies); está basada en la doc de `listener-authenticate-users`, no consultada en esta sesión.

## Fuentes verificadas (2026-12-10)
- Autorizador de grupo de usuarios en API REST, rechaza pedidos sin token válido: https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-integrate-with-cognito.html
- X-Ray en API Gateway para API REST: https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-xray.html

## Pendiente
- [ ] Jugarlo en preview y medir el tiempo real (`estimatedMinutes`).
