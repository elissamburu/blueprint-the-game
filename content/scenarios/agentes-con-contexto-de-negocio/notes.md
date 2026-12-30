# Notas del autor · agentes-con-contexto-de-negocio

## Intención pedagógica
- Edición re:Invent 2026. Presenta AWS Context (GA el 1 de diciembre de 2026) con un problema reconocible: el agente falla porque nadie le dijo qué significan los términos.
- Separa el catálogo técnico (qué tablas hay) del significado de negocio (qué quiere decir un número).

## Decisiones de calibración
- **Neptune y OpenSearch = rojo sin `violates`**: se podría construir algo parecido, pero el rol pide permisos por persona y citas ya resueltos.
- **Athena en el catálogo = rojo**: lee definiciones de un catálogo, no las guarda.
- No se usan funciones que siguen en preview: ontologías, aprendizaje a partir de los agentes y conectores a otros productos.

## Pendiente
- [ ] Jugarlo en preview y medir el tiempo real (`estimatedMinutes`).
