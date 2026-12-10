# Notas del autor · manuales-tecnicos-rag

## Intención pedagógica
RAG de nivel 200 (AIF-C01 dominios 2 y 3; AIP-C01 dominios 1 y 2) con tres ideas nuevas respecto de los escenarios existentes:

- **RAG vs ajuste fino cuando los documentos cambian cada mes.** Ajustar un modelo con los manuales obliga a reentrenar en cada edición y no permite citar la página: SageMaker AI rojo con `violates: [monthly-refresh]`.
- **Elegir el almacén vectorial por el patrón de consulta.** Acá hay consultas constantes durante la jornada y términos exactos (códigos de falla, números de pieza): búsqueda híbrida en una colección serverless de OpenSearch. Es el espejo de `sensitive-claims-assistant`, donde las consultas son pocas y gana S3 Vectors.
- **"No inventar" se diseña**: verificación de fundamentación (contextual grounding) de las barreras de protección, además de las citas.

## Diferencias con los escenarios existentes
- `insurance-docs-assistant` usa una base de conocimiento **administrada** sin casillero de almacén vectorial; acá la base es **administrada por el cliente** (vuelve `RetrieveAndGenerate` con citas) y el almacén es un casillero.
- `sensitive-claims-assistant` (nivel 300) prioriza red privada, claves y auditoría; acá no hay restricciones de red.

## Decisiones de calibración
- **Casilleros: 6** (L009 de nivel 200: 4–7).
- **Sin casillero de disparador del sync.** La edición es mensual y la dispara documentación al publicar (`StartIngestionJob`); un programador sería un séptimo casillero posible si se quiere subir la dificultad.
- **OpenSearch verde, S3 y Aurora naranjas.** S3 Vectors: la guía de Bedrock lo recomienda "for infrequent query workloads". Aurora: admite búsqueda híbrida ("Amazon RDS" en `kb-test-config.html`) pero es un clúster más que operar.
- **S3 Vectors y la búsqueda híbrida**: S3 Vectors ya tiene búsqueda full-text e híbrida propia (`s3-vectors.html`), pero `kb-test-config.html` lista la búsqueda híbrida de las bases solo para RDS, OpenSearch Serverless y MongoDB. Por eso la rationale de S3 **no** dice que no admita híbrida: pierde por el patrón de consultas frecuentes.
- **Neptune rojo**: el catálogo describe la base de grafos transaccional; las bases de conocimiento usan Neptune Analytics para GraphRAG. Discutible si el jugador piensa en Analytics.
- **IAM Identity Center rojo sin `violates`**: los técnicos incluyen contratistas que se registran en la app móvil; la pieza directa es un directorio de usuarios de aplicaciones. Discutible: Identity Center también puede emitir identidades para aplicaciones propias.
- **EC2 rojo sin `violates`** (los objetivos que rompe son `soft`); AppSync no se declara (como en `insurance-docs-assistant`).

## Fuentes verificadas
- Búsqueda híbrida solo para RDS, OpenSearch Serverless y MongoDB: https://docs.aws.amazon.com/bedrock/latest/userguide/kb-test-config.html
- S3 Vectors "best suited for infrequent query workloads": https://docs.aws.amazon.com/bedrock/latest/userguide/knowledge-base-setup.html
- Sincronización incremental y metadatos por archivo del conector de S3: https://docs.aws.amazon.com/bedrock/latest/userguide/s3-data-source-connector.html
- Verificación de fundamentación: https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-contextual-grounding-check.html

## TODO(verificar)
- [ ] **Número de página en las citas.** No encontramos en docs.aws.amazon.com que la base agregue la página del PDF como metadato del fragmento (algunos ejemplos mencionan `x-amz-bedrock-kb-document-page-number`). La rationale solo dice "citas que apuntan al documento de origen". Si no viene, la página habría que resolverla con fragmentación por página o metadatos propios.
- [ ] Verificación de fundamentación en español: el nivel Classic admite inglés, francés y español; confirmar con el nivel Standard.
- [ ] Que la búsqueda híbrida de la base funcione con Aurora PostgreSQL (la doc dice "Amazon RDS").
- [ ] Jugarlo en preview y medir `estimatedMinutes`.
