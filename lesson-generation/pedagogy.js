/** Generic teach-before-assess rules — keep aligned with validateLessonPedagogy(). */
export const PEDAGOGY_RULES = [
	'Slide 1 must be type "text" (orientation before assessments).',
	'Before every matching, multiple-choice, or true-false slide, include at least one earlier "text" slide in the same lesson that introduces the facts being tested.',
	'Never quiz symbols, APIs, or behaviors that were not introduced in an earlier text slide in this lesson.',
	'Typical length: 5–10 slides with a taught narrative (orientation → context → detail → 1–2 low-stakes checks).',
];

export function formatPedagogyRulesBlock() {
	return [
		'PEDAGOGY (required — same rules as server validation):',
		...PEDAGOGY_RULES.map((rule, index) => `${index + 1}. ${rule}`),
	].join('\n');
}
