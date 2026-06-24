import { formatPedagogyRulesBlock } from './pedagogy.js';
import { generateLessonWithLlm } from './llm.js';
import { normalizeLessonConfig } from './normalize.js';
import { validateLessonConfig, validateLessonPedagogy } from './validate.js';

const DATA_OBJECT_HINT =
	'Each slide content must be { "type": "<tool>", "data": { ... } }. Text slides require data.content (Markdown string).';

/**
 * LLM call + validateLessonConfig + validateLessonPedagogy, with one retry that surfaces validation errors and pedagogy rules.
 */
export async function generateValidatedLessonConfig({
	apiKey,
	model,
	baseUrl,
	systemPrompt,
	userPayload,
	maxAttempts = 2,
}) {
	if (!apiKey || !model) {
		throw new Error('LLM apiKey and model are required for LLM generation.');
	}

	let payload = userPayload;
	let lastError;

	for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
		const lessonConfig = normalizeLessonConfig(await generateLessonWithLlm({
			apiKey,
			model,
			baseUrl,
			systemPrompt,
			userPayload: payload,
		}));

		try {
			validateLessonConfig(lessonConfig);
			validateLessonPedagogy(lessonConfig.slides);
			return lessonConfig;
		} catch (error) {
			lastError = error;
			if (attempt >= maxAttempts - 1) {
				break;
			}

			const message = error instanceof Error ? error.message : String(error);
			const base =
				typeof userPayload === 'string' ? userPayload : JSON.stringify(userPayload, null, 2);
			const shapeHint = message.includes('data object is required') ? `\n\n${DATA_OBJECT_HINT}` : '';

			payload = `${base}

---
VALIDATION FAILED (attempt ${attempt + 1}). Return a corrected full lesson_config JSON.

Error: ${message}
${shapeHint}

${formatPedagogyRulesBlock()}`;
		}
	}

	throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
