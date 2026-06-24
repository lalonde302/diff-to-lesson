export {
	ALLOWED_TOOL_TYPES,
	ASSESSMENT_TOOL_TYPES,
	DEFAULT_MAX_CHUNKS,
	DEFAULT_MAX_CHUNK_CHARS,
	DEFAULT_LLM_BASE_URL,
	TOOL_DATA_CONTRACTS,
	REQUIRED_SHAPE,
} from './constants.js';

export { stripJsonFence, hashContent } from './utils.js';
export { normalizeLessonConfig, normalizeToolContent } from './normalize.js';
export { validateLessonConfig, validateLessonPedagogy } from './validate.js';
export { redactSecrets } from './redact-secrets.js';
export { chunkPlainText } from './chunk-plain-text.js';
export { chunkUnifiedDiff } from './chunk-unified-diff.js';
export { generateLessonWithLlm } from './llm.js';
export { generateValidatedLessonConfig } from './generate-validated-lesson.js';

export { PEDAGOGY_RULES, formatPedagogyRulesBlock } from './pedagogy.js';
export { PR_SYSTEM_PROMPT, buildPrLlmPrompt, buildPrFallbackLesson } from './prompts/pr.js';
