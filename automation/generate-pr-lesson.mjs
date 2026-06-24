#!/usr/bin/env node

import { appendFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import {
	chunkUnifiedDiff,
	DEFAULT_MAX_CHUNK_CHARS,
	DEFAULT_MAX_CHUNKS,
	generateLessonWithLlm,
	hashContent,
	normalizeLessonConfig,
	PR_SYSTEM_PROMPT,
	buildPrFallbackLesson,
	buildPrLlmPrompt,
	redactSecrets,
	validateLessonConfig,
	validateLessonPedagogy,
} from '../lesson-generation/index.js';

const env = process.env;

main().catch((error) => {
	console.error(error instanceof Error ? error.message : error);
	process.exit(1);
});

async function main() {
	const context = getPullRequestContext();
	const diff = getPullRequestDiff(context);
	const redactedDiff = redactSecrets(diff);
	const diffHash = await hashContent(redactedDiff);
	const chunks = chunkUnifiedDiff(redactedDiff, {
		maxChunks: Number(env.PR_LESSONS_MAX_CHUNKS || DEFAULT_MAX_CHUNKS),
		maxChunkChars: Number(env.PR_LESSONS_MAX_CHUNK_CHARS || DEFAULT_MAX_CHUNK_CHARS),
	});

	if (chunks.length === 0) {
		throw new Error('No reviewable diff chunks found for this pull request.');
	}

	const llmLesson = await generateLessonWithLlm({
		apiKey: env.PR_LESSONS_LLM_API_KEY,
		model: env.PR_LESSONS_LLM_MODEL,
		baseUrl: env.PR_LESSONS_LLM_BASE_URL,
		systemPrompt: PR_SYSTEM_PROMPT,
		userPayload: buildPrLlmPrompt(context, chunks),
	}).catch((error) => {
		console.warn(`LLM generation unavailable, using deterministic fallback: ${error.message}`);
		return null;
	});

	const lessonConfig = normalizeLessonConfig(llmLesson ?? buildPrFallbackLesson(context, chunks));
	validateLessonConfig(lessonConfig);
	validateLessonPedagogy(lessonConfig.slides);

	const title = lessonConfig.lessonData?.title ?? `PR #${context.prNumber}: Review Lesson`;
	const description =
		lessonConfig.lessonData?.description ??
		`Generated review lesson for ${context.repoOwner}/${context.repoName}#${context.prNumber}.`;

	if (env.PR_LESSONS_DRY_RUN === 'true') {
		console.log('--- lesson_config (dry run) ---');
		console.log(JSON.stringify(lessonConfig, null, 2));
	}

	const result = await upsertLesson({
		context,
		diffHash,
		title,
		description,
		lessonConfig,
		model: llmLesson ? env.PR_LESSONS_LLM_MODEL : 'deterministic-fallback',
	});

	const lessonUrl = buildLessonUrl(result.share_token);

	writeGithubOutput('lesson_id', result.lesson_id);
	writeGithubOutput('share_token', result.share_token);
	writeGithubOutput('lesson_url', lessonUrl);

	console.log(`Generated PR lesson ${result.lesson_id}`);
	console.log(`Lesson URL: ${lessonUrl}`);
}

function getPullRequestContext() {
	const event = env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8')) : {};
	const repository = env.GITHUB_REPOSITORY || event.repository?.full_name || '';
	const [repoOwner, repoName] = repository.split('/');
	const pullRequest = event.pull_request ?? {};
	const prNumber = Number(env.PR_NUMBER || pullRequest.number || event.number);

	if (!repoOwner || !repoName || !prNumber) {
		throw new Error(
			'Missing GitHub pull request context. Set GITHUB_REPOSITORY and PR_NUMBER, or run from a pull_request workflow.',
		);
	}

	return {
		repoOwner,
		repoName,
		prNumber,
		headSha: env.PR_HEAD_SHA || pullRequest.head?.sha || env.GITHUB_SHA || '',
		htmlUrl: pullRequest.html_url || `https://github.com/${repoOwner}/${repoName}/pull/${prNumber}`,
		trigger: env.GITHUB_EVENT_NAME || 'manual',
	};
}

function getPullRequestDiff(context) {
	if (env.PR_LESSONS_DIFF_PATH) {
		return readFileSync(env.PR_LESSONS_DIFF_PATH, 'utf8');
	}

	const repo = `${context.repoOwner}/${context.repoName}`;

	try {
		return execFileSync('gh', ['pr', 'diff', String(context.prNumber), '--repo', repo, '--patch'], {
			encoding: 'utf8',
			maxBuffer: 50 * 1024 * 1024,
			env: process.env,
		});
	} catch (error) {
		throw new Error(`Failed to fetch PR diff with gh: ${error.message}`);
	}
}

async function upsertLesson({ context, diffHash, title, description, lessonConfig, model }) {
	if (env.PR_LESSONS_DRY_RUN === 'true') {
		return {
			lesson_id: 'dry-run',
			share_token: 'dry-run',
		};
	}

	const supabaseUrl = env.PR_LESSONS_SUPABASE_URL;
	const serviceRoleKey = env.PR_LESSONS_SUPABASE_SERVICE_ROLE_KEY;

	if (!supabaseUrl || !serviceRoleKey) {
		throw new Error('PR_LESSONS_SUPABASE_URL and PR_LESSONS_SUPABASE_SERVICE_ROLE_KEY are required.');
	}

	const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/upsert_pr_lesson`, {
		method: 'POST',
		headers: {
			apikey: serviceRoleKey,
			Authorization: `Bearer ${serviceRoleKey}`,
			'Content-Type': 'application/json',
		},
		body: JSON.stringify({
			p_provider: 'github',
			p_repo_owner: context.repoOwner,
			p_repo_name: context.repoName,
			p_pr_number: context.prNumber,
			p_head_sha: context.headSha,
			p_diff_hash: diffHash,
			p_html_url: context.htmlUrl,
			p_title: title,
			p_description: description,
			p_lesson_config: lessonConfig,
			p_trigger: context.trigger,
			p_model: model,
		}),
	});

	if (!response.ok) {
		throw new Error(`Supabase upsert failed with ${response.status}: ${await response.text()}`);
	}

	const rows = await response.json();
	const row = Array.isArray(rows) ? rows[0] : rows;
	if (!row?.lesson_id || !row?.share_token) {
		throw new Error('Supabase upsert response did not include lesson_id and share_token.');
	}

	return row;
}

function buildLessonUrl(shareToken) {
	const publicAppUrl = env.PR_LESSONS_PUBLIC_APP_URL?.replace(/\/$/, '');

	if (!publicAppUrl) {
		return `share-token:${shareToken}`;
	}

	return `${publicAppUrl}/lessons/${shareToken}`;
}

function writeGithubOutput(name, value) {
	if (!env.GITHUB_OUTPUT) {
		return;
	}

	appendFileSync(env.GITHUB_OUTPUT, `${name}=${value}\n`);
}
