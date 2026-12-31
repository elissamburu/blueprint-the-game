# Notas del autor · evidencia-de-auditoria-continua

## Intención pedagógica
- Edición re:Invent 2026. Presenta AWS Assurance (GA el 1 de diciembre de 2026) junto a dos servicios conocidos, para que lo nuevo tenga dónde apoyarse.
- Distingue **evidencia por norma**, **historial de configuración** y **agrupación de cuentas**.

## Decisiones de calibración
- **Security Hub en la evidencia = rojo con `violates`**: tiene controles alineados con normas, pero no cubre los requisitos no técnicos. Es la calibración más discutible; con un caso solo técnico podría ser naranja.
- AWS Audit Manager también reúne evidencia, pero no está en el catálogo del juego. Si se agrega, este casillero tiene que considerarlo.
- El diagrama no afirma que Assurance lea datos de AWS Config: no lo encontré en la documentación consultada.

## TODO(verificar)
- TODO(verificar): si las cuentas nuevas se incluyen solas al habilitarlo para toda la organización. El anuncio dice que se puede habilitar «across your accounts or specific organization units»; el texto del escenario le atribuye la inclusión de cuentas nuevas a la organización, no a Assurance.

## Pendiente
- [ ] Jugarlo en preview y medir el tiempo real (`estimatedMinutes`).
