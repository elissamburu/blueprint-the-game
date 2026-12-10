# Notas del autor · reclamos-resumen-ia

## Intención pedagógica
Escenario de nivel 100 sobre **elegir el tipo de IA correcto para cada tarea** y sobre **empezar chico** (AIB-C01 dominios 1 y 2; AIF-C01 dominios 1 y 2):

- **IA especializada vs IA generativa.** Voz a texto (Transcribe), análisis de lenguaje con etiquetas fijas (Comprehend) y redacción de resúmenes (Bedrock) son tareas distintas. Comprehend gana en clasificar porque su salida es consistente y contable; Bedrock gana en resumir porque redacta texto nuevo.
- **Un mismo criterio para dos canales.** Las llamadas se transcriben primero; desde ahí siguen el mismo camino que los reclamos escritos.
- **Piloto en lote y por uso.** Todos los pasos son trabajos en lote que leen y escriben en S3; el comité mide con SQL (Athena, nodo fijo) y compara con el análisis manual antes de escalar.
- **No entrenar modelos propios** (SageMaker AI rojo con `violates`).

## Diferencias con los escenarios existentes
No hay recuperación de documentos (RAG) ni asistente conversacional: es un pipeline analítico en lote. Distinto de `insurance-docs-assistant` y `sensitive-claims-assistant`.

## Decisiones de calibración
- **Casilleros: 4** (L009 de nivel 100). La orquestación (Lambda) y la consulta (Athena) son nodos `fixed`.
- **Bedrock naranja en voz a texto**: Bedrock Data Automation procesa audio y devuelve transcripción y resumen (`audio-processing.html`), así que funciona. Pierde contra `brand-names` porque el servicio especializado documenta vocabularios personalizados para marcas. La rationale no afirma que BDA no los tenga.
- **Bedrock naranja en el análisis de texto**: puede clasificar con un prompt, pero la salida es menos determinista; pierde contra `comparable-metrics`. Es discutible: con salida estructurada y validación, un modelo fundacional podría ser verde si hacen falta categorías propias.
- **Comprehend rojo en voz a texto con `violates: [both-channels]`**: sin transcribir, las llamadas quedan afuera.
- **Targeted sentiment** solo está en inglés: la rationale de Comprehend habla de sentimiento del documento, frases clave y entidades, que sí soportan español.
- **Transcribe Call Analytics** también da sentimiento y resúmenes de llamadas; no se menciona para no confundir el nivel 100 (además, no aplica a los reclamos escritos).

## Fuentes verificadas
- Idiomas de Comprehend (sentimiento, frases clave y entidades en todos los idiomas soportados; targeted sentiment solo en inglés): https://docs.aws.amazon.com/comprehend/latest/dg/supported-languages.html
- Vocabularios personalizados de Transcribe (marcas, "all supported languages"): https://docs.aws.amazon.com/transcribe/latest/dg/custom-vocabulary.html
- Inferencia en lote de Bedrock desde y hacia S3: https://docs.aws.amazon.com/bedrock/latest/userguide/batch-inference.html
- BDA para audio (transcripción y resumen): https://docs.aws.amazon.com/bedrock/latest/userguide/audio-processing.html

## TODO(verificar)
- [ ] Idiomas de entrada que admite Bedrock Data Automation para audio y si admite vocabularios personalizados. Si los admite, revisar el naranja.
- [ ] Mínimo de registros por trabajo de inferencia en lote de Bedrock (cuotas): un mes de reclamos (~5.000) debería alcanzar, pero no lo confirmamos.
- [ ] Jugarlo en preview y medir `estimatedMinutes`.
