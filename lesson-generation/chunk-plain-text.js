export function chunkPlainText(content, options) {
	const { maxChunks, maxChunkChars } = options;
	const normalized = content.trim();

	if (!normalized) {
		return [];
	}

	const paragraphs = normalized.split(/\n{2,}/).map((part) => part.trim()).filter(Boolean);
	const chunks = [];
	let buffer = '';

	const flushBuffer = () => {
		const trimmed = buffer.trim();
		if (!trimmed) {
			buffer = '';
			return;
		}

		chunks.push({
			id: `chunk-${chunks.length + 1}`,
			label: `Section ${chunks.length + 1}`,
			text: trimmed.slice(0, maxChunkChars),
		});
		buffer = '';
	};

	for (const paragraph of paragraphs) {
		const candidate = buffer ? `${buffer}\n\n${paragraph}` : paragraph;

		if (candidate.length <= maxChunkChars) {
			buffer = candidate;
			continue;
		}

		flushBuffer();

		if (paragraph.length <= maxChunkChars) {
			buffer = paragraph;
			continue;
		}

		for (let offset = 0; offset < paragraph.length; offset += maxChunkChars) {
			const slice = paragraph.slice(offset, offset + maxChunkChars).trim();
			if (slice) {
				chunks.push({
					id: `chunk-${chunks.length + 1}`,
					label: `Section ${chunks.length + 1}`,
					text: slice,
				});
			}
		}
	}

	flushBuffer();
	return chunks.slice(0, maxChunks);
}
