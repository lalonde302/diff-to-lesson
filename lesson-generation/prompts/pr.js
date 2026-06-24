import { REQUIRED_SHAPE, TOOL_DATA_CONTRACTS } from '../constants.js';

export const PR_SYSTEM_PROMPT =
	'Return only valid JSON for a lesson_config object. Use only text, multiple-choice, true-false, and matching tool types. Never put slide body on content.content; always use content.data per tool type. Pedagogy: slide 1 must be instructional text that frames the PR; include at least one additional text slide explaining concepts before any matching/quiz slides; never ask assessment questions about symbols or behaviors not introduced earlier in text slides.';

export function buildPrLlmPrompt(context, chunks) {
	return {
		task:
			'Create a concise code review lesson from these PR diff chunks. Slide 1 must be instructional text that explains what changed and why it matters; include additional text slides before any quiz/matching slides so learners meet concepts before assessments.',
		pullRequest: {
			repo: `${context.repoOwner}/${context.repoName}`,
			number: context.prNumber,
			url: context.htmlUrl,
		},
		requiredShape: {
			...REQUIRED_SHAPE,
			lessonData: {
				...REQUIRED_SHAPE.lessonData,
				category: 'Code Review',
				difficulty: 'Intermediate',
				estimatedTime: 8,
				tags: ['pull-request', 'code-review'],
			},
		},
		toolDataContracts: TOOL_DATA_CONTRACTS,
		chunks,
	};
}

export function buildPrFallbackLesson(context, chunks) {
	const slides = [
		{
			id: 'overview',
			title: `PR #${context.prNumber} Review Map`,
			content: {
				type: 'text',
				data: {
					content: [
						`# PR #${context.prNumber} Review Map`,
						`Repository: \`${context.repoOwner}/${context.repoName}\``,
						'',
						'This lesson was generated from the pull request diff. LLM narration was not configured, so these slides preserve the review chunks and add a basic comprehension check.',
					].join('\n'),
				},
			},
		},
		...chunks.map((chunk) => ({
			id: chunk.id,
			title: chunk.filePath,
			content: {
				type: 'text',
				data: {
					content: [
						`## ${chunk.filePath}`,
						'',
						`Hunk: \`${chunk.header}\``,
						'',
						'```diff',
						chunk.diff,
						'```',
					].join('\n'),
				},
			},
		})),
		buildPrFallbackQuizSlide(context, chunks),
	];

	return {
		slides,
		currentSlideIndex: 0,
		lessonData: {
			title: `PR #${context.prNumber}: Review Lesson`,
			description: `Generated review lesson for ${context.repoOwner}/${context.repoName}#${context.prNumber}.`,
			category: 'Code Review',
			difficulty: 'Intermediate',
			estimatedTime: Math.max(5, Math.min(20, chunks.length * 3)),
			tags: ['pull-request', 'code-review', context.repoName],
		},
	};
}

function buildPrFallbackQuizSlide(context, chunks) {
	const primaryFile = chunks[0]?.filePath ?? 'the pull request';

	return {
		id: 'quiz-review-focus',
		title: 'Review Check',
		content: {
			type: 'multiple-choice',
			data: {
				question: `What should you review first in ${context.repoOwner}/${context.repoName}#${context.prNumber}?`,
				options: [
					`The behavior changed in ${primaryFile}`,
					'Only formatting changes, regardless of the diff',
					'Unrelated files outside the pull request',
					'The repository README before looking at the diff',
				],
				correctAnswer: 0,
			},
		},
	};
}
