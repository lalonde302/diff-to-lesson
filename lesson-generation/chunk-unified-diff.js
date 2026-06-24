function shouldSkipFile(filePath) {
	const generatedPatterns = [
		/package-lock\.json$/,
		/pnpm-lock\.yaml$/,
		/yarn\.lock$/,
		/\.min\.(js|css)$/,
		/\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|mp4|mov)$/i,
	];

	return generatedPatterns.some((pattern) => pattern.test(filePath));
}

export function chunkUnifiedDiff(diff, options) {
	const chunks = [];
	let currentFile = null;
	let currentHunk = null;

	for (const line of diff.split('\n')) {
		const fileMatch = line.match(/^diff --git a\/(.+) b\/(.+)$/);

		if (fileMatch) {
			flushHunk();
			currentFile = fileMatch[2];
			currentHunk = null;
			continue;
		}

		if (!currentFile || shouldSkipFile(currentFile)) {
			continue;
		}

		if (line.startsWith('@@')) {
			flushHunk();
			currentHunk = {
				filePath: currentFile,
				header: line,
				lines: [line],
			};
			continue;
		}

		if (currentHunk) {
			currentHunk.lines.push(line);
		}
	}

	flushHunk();
	return chunks.slice(0, options.maxChunks);

	function flushHunk() {
		if (!currentHunk) {
			return;
		}

		const body = currentHunk.lines.join('\n').slice(0, options.maxChunkChars);
		if (body.trim()) {
			chunks.push({
				id: `chunk-${chunks.length + 1}`,
				filePath: currentHunk.filePath,
				header: currentHunk.header,
				diff: body,
			});
		}

		currentHunk = null;
	}
}
