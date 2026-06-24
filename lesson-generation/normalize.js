const TEXT_CONTENT_FIELDS = ['content', 'text', 'body', 'markdown'];

export function normalizeLessonConfig(lessonConfig) {
	if (!lessonConfig || typeof lessonConfig !== 'object' || !Array.isArray(lessonConfig.slides)) {
		return lessonConfig;
	}

	return {
		...lessonConfig,
		slides: lessonConfig.slides.map(normalizeSlide),
	};
}

function normalizeSlide(slide) {
	if (!slide || typeof slide !== 'object') {
		return slide;
	}

	return {
		...slide,
		content: normalizeToolContent(slide.content),
	};
}

export function normalizeToolContent(content) {
	if (!content || typeof content !== 'object') {
		return content;
	}

	const { type } = content;
	if (!type) {
		return content;
	}

	const hasDataObject = content.data !== undefined && content.data !== null;
	let data = content.data;
	if (!hasDataObject) {
		const { type: _type, data: _data, ...inlineData } = content;
		data = Object.keys(inlineData).length > 0 ? inlineData : data;
	}

	if (type === 'text') {
		const normalizedData = normalizeTextData(data);
		return hasDataObject ? { ...content, data: normalizedData } : { type, data: normalizedData };
	}

	return hasDataObject ? content : { type, data };
}

function normalizeTextData(data) {
	if (typeof data === 'string') {
		return { content: data };
	}

	if (!data || typeof data !== 'object') {
		return data;
	}

	if (typeof data.content === 'string') {
		return data;
	}

	const contentField = TEXT_CONTENT_FIELDS.find((field) => {
		const value = data[field];
		return typeof value === 'string' && value.trim().length > 0;
	});

	if (!contentField) {
		return data;
	}

	return {
		...data,
		content: data[contentField],
	};
}
