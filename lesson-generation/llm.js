import { DEFAULT_LLM_BASE_URL } from './constants.js';
import { stripJsonFence } from './utils.js';

const DEFAULT_SYSTEM_PROMPT =
	'Return only valid JSON for a lesson_config object. Follow the required shape and tool data contracts provided in the user message.';

export async function generateLessonWithLlm({ apiKey, model, baseUrl, systemPrompt, userPayload }) {
	if (!apiKey || !model) {
		throw new Error('LLM apiKey and model are required for LLM generation.');
	}

	const response = await fetch(baseUrl || DEFAULT_LLM_BASE_URL, {
		method: 'POST',
		headers: {
			Authorization: `Bearer ${apiKey}`,
			'Content-Type': 'application/json',
		},
		body: JSON.stringify({
			model,
			temperature: 0.2,
			max_tokens: 16_384,
			messages: [
				{
					role: 'system',
					content: systemPrompt || DEFAULT_SYSTEM_PROMPT,
				},
				{
					role: 'user',
					content: typeof userPayload === 'string' ? userPayload : JSON.stringify(userPayload),
				},
			],
		}),
	});

	if (!response.ok) {
		throw new Error(`LLM request failed with ${response.status}: ${await response.text()}`);
	}

	const payload = await response.json();
	const content = payload.choices?.[0]?.message?.content;
	if (!content) {
		throw new Error('LLM response did not include message content.');
	}

	return JSON.parse(stripJsonFence(content));
}
