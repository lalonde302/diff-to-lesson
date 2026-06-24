export const ALLOWED_TOOL_TYPES = new Set(['text', 'multiple-choice', 'true-false', 'matching']);
export const ASSESSMENT_TOOL_TYPES = new Set(['multiple-choice', 'true-false', 'matching']);
export const DEFAULT_MAX_CHUNKS = 8;
export const DEFAULT_MAX_CHUNK_CHARS = 7000;
export const DEFAULT_LLM_BASE_URL = 'https://api.openai.com/v1/chat/completions';

export const TOOL_DATA_CONTRACTS = {
	text: { content: 'markdown string' },
	'multiple-choice': { question: 'string', options: ['a', 'b', 'c', 'd'], correctAnswer: 0 },
	'true-false': { question: 'string', correctAnswer: true, showExplanation: true, explanation: 'string' },
	matching: {
		leftColumn: [{ id: 'left-1', content: 'term or entity' }],
		rightColumn: [{ id: 'right-1', content: 'definition or role' }],
		correctPairs: [{ leftId: 'left-1', rightId: 'right-1' }],
		settings: { shuffleItems: true, allowMultipleAttempts: true, showFeedback: true, passingScore: 70 },
	},
};

export const REQUIRED_SHAPE = {
	slides: [
		{
			id: 'string',
			title: 'string',
			content: {
				type: 'text | multiple-choice | true-false | matching',
				data: 'registered tool data',
			},
		},
	],
	currentSlideIndex: 0,
	lessonData: {
		title: 'string',
		description: 'string',
		category: 'string',
		difficulty: 'Beginner | Intermediate | Advanced',
		estimatedTime: 8,
		tags: ['string'],
	},
};
