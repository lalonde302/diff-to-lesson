const PATTERNS = [
	{
		pattern: /(api[_-]?key|secret|token|password|private[_-]?key)(\s*[:=]\s*)["']?[^"'\s]+/gi,
		replacement: '$1$2[REDACTED]',
	},
	{
		pattern: /(sk|pk)_(live|test)_[A-Za-z0-9]{16,}/g,
		replacement: '[REDACTED_KEY]',
	},
	{
		pattern: /gh[pousr]_[A-Za-z0-9_]{20,}/g,
		replacement: '[REDACTED_GITHUB_TOKEN]',
	},
	{
		pattern: /-----BEGIN [A-Z ]+ PRIVATE KEY-----[\s\S]*?-----END [A-Z ]+ PRIVATE KEY-----/g,
		replacement: '[REDACTED_PRIVATE_KEY]',
	},
];

export function redactSecrets(text) {
	return PATTERNS.reduce((current, entry) => current.replace(entry.pattern, entry.replacement), text);
}
