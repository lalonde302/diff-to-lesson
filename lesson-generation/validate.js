import { ALLOWED_TOOL_TYPES, ASSESSMENT_TOOL_TYPES } from './constants.js';
import { PEDAGOGY_RULES } from './pedagogy.js';

const TOOL_DATA_VALIDATORS = {
	text: validateTextData,
	'multiple-choice': validateMultipleChoiceData,
	'true-false': validateTrueFalseData,
	matching: validateMatchingData,
};

export function validateLessonConfig(lessonConfig) {
	if (!lessonConfig || typeof lessonConfig !== 'object') {
		throw new Error('Generated lesson_config must be an object.');
	}

	if (!Array.isArray(lessonConfig.slides) || lessonConfig.slides.length === 0) {
		throw new Error('Generated lesson_config must include at least one slide.');
	}

	for (const slide of lessonConfig.slides) {
		if (!slide.id || !slide.title || !slide.content) {
			throw new Error('Every slide must include id, title, and content.');
		}

		if (!ALLOWED_TOOL_TYPES.has(slide.content.type)) {
			throw new Error(`Unsupported learning tool type: ${slide.content.type}`);
		}

		const validator = TOOL_DATA_VALIDATORS[slide.content.type];
		const errors = validator ? validator(slide.content.data) : [];
		if (errors.length > 0) {
			throw new Error(
				`Invalid data for slide "${slide.id}" (${slide.content.type}): ${errors.join('; ')}`,
			);
		}
	}

	if (!lessonConfig.lessonData?.title) {
		throw new Error('Generated lesson_config.lessonData.title is required.');
	}
}

function validateTextData(data) {
	if (!data || typeof data !== 'object') {
		return ['data object is required'];
	}

	if (typeof data.content !== 'string' || data.content.trim().length === 0) {
		return ['data.content must be a non-empty string'];
	}

	return [];
}

function validateMultipleChoiceData(data) {
	const errors = [];
	if (!data || typeof data !== 'object') {
		return ['data object is required'];
	}

	if (typeof data.question !== 'string' || data.question.trim().length === 0) {
		errors.push('data.question must be a non-empty string');
	}

	if (!Array.isArray(data.options) || data.options.length !== 4) {
		errors.push('data.options must contain exactly 4 strings');
	} else {
		data.options.forEach((option, index) => {
			if (typeof option !== 'string' || option.trim().length === 0) {
				errors.push(`data.options[${index}] must be a non-empty string`);
			}
		});
	}

	if (
		typeof data.correctAnswer !== 'number' ||
		!Number.isInteger(data.correctAnswer) ||
		data.correctAnswer < 0 ||
		data.correctAnswer > 3
	) {
		errors.push('data.correctAnswer must be an integer from 0 to 3');
	}

	return errors;
}

function validateTrueFalseData(data) {
	const errors = [];
	if (!data || typeof data !== 'object') {
		return ['data object is required'];
	}

	if (typeof data.question !== 'string' || data.question.trim().length === 0) {
		errors.push('data.question must be a non-empty string');
	}

	if (typeof data.correctAnswer !== 'boolean') {
		errors.push('data.correctAnswer must be a boolean');
	}

	if (
		data.showExplanation === true &&
		(typeof data.explanation !== 'string' || data.explanation.trim().length === 0)
	) {
		errors.push('data.explanation must be provided when data.showExplanation is true');
	}

	return errors;
}

function validateMatchingData(data) {
	const errors = [];
	if (!data || typeof data !== 'object') {
		return ['data object is required'];
	}

	const leftColumn = Array.isArray(data.leftColumn) ? data.leftColumn : [];
	const rightColumn = Array.isArray(data.rightColumn) ? data.rightColumn : [];
	const correctPairs = Array.isArray(data.correctPairs) ? data.correctPairs : [];

	if (leftColumn.length < 2) {
		errors.push('data.leftColumn must contain at least 2 items');
	}

	if (rightColumn.length < 2) {
		errors.push('data.rightColumn must contain at least 2 items');
	}

	if (leftColumn.length !== rightColumn.length) {
		errors.push('data.leftColumn and data.rightColumn must have the same length');
	}

	const leftIds = validateMatchingItems(leftColumn, 'leftColumn', errors);
	const rightIds = validateMatchingItems(rightColumn, 'rightColumn', errors);

	if (correctPairs.length !== leftColumn.length) {
		errors.push('data.correctPairs must contain one pair per leftColumn item');
	}

	correctPairs.forEach((pair, index) => {
		if (!pair || typeof pair !== 'object') {
			errors.push(`data.correctPairs[${index}] must be an object`);
			return;
		}

		if (typeof pair.leftId !== 'string' || !leftIds.has(pair.leftId)) {
			errors.push(`data.correctPairs[${index}].leftId must reference a leftColumn id`);
		}

		if (typeof pair.rightId !== 'string' || !rightIds.has(pair.rightId)) {
			errors.push(`data.correctPairs[${index}].rightId must reference a rightColumn id`);
		}
	});

	return errors;
}

function validateMatchingItems(items, fieldName, errors) {
	const ids = new Set();

	items.forEach((item, index) => {
		if (!item || typeof item !== 'object') {
			errors.push(`data.${fieldName}[${index}] must be an object`);
			return;
		}

		if (typeof item.id !== 'string' || item.id.trim().length === 0) {
			errors.push(`data.${fieldName}[${index}].id must be a non-empty string`);
		} else if (ids.has(item.id)) {
			errors.push(`data.${fieldName}[${index}].id must be unique`);
		} else {
			ids.add(item.id);
		}

		if (typeof item.content !== 'string' || item.content.trim().length === 0) {
			errors.push(`data.${fieldName}[${index}].content must be a non-empty string`);
		}
	});

	return ids;
}

export function validateLessonPedagogy(slides) {
	if (!Array.isArray(slides) || slides.length === 0) {
		throw new Error('Pedagogy validation requires slides array.');
	}

	const firstType = slides[0]?.content?.type;
	if (firstType !== 'text') {
		throw new Error(`Lesson pedagogy (${PEDAGOGY_RULES[0]}): first slide must use type "text".`);
	}

	for (let index = 0; index < slides.length; index += 1) {
		const slide = slides[index];
		const toolType = slide?.content?.type;
		if (!ASSESSMENT_TOOL_TYPES.has(toolType)) {
			continue;
		}

		const hasPriorInstruction = slides.slice(0, index).some((prior) => prior?.content?.type === 'text');
		if (!hasPriorInstruction) {
			throw new Error(
				`Lesson pedagogy (${PEDAGOGY_RULES[1]}): slide "${slide.id}" (${toolType}) needs at least one earlier text slide introducing its concepts.`,
			);
		}
	}
}
