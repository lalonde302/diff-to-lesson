# diff-to-lesson

GitHub PR integration that turns unified diffs into validated interactive lesson JSON and persists them via Supabase RPC.

On every pull request, a GitHub Action fetches the unified diff via `gh`, redacts secrets, chunks it, generates a validated lesson config (LLM or deterministic fallback), upserts to Postgres through a Supabase RPC, and can comment a shareable lesson URL on the PR.

## Architecture

```mermaid
sequenceDiagram
  participant Dev as Developer
  participant GH as GitHub
  participant CI as GitHubActions
  participant Gen as generatePrLesson
  participant SB as SupabaseRPC

  Dev->>GH: Open/update PR
  GH->>CI: pull_request event
  CI->>Gen: npm run generate
  Gen->>GH: gh pr diff
  Gen->>Gen: redactSecrets + chunkUnifiedDiff
  Gen->>Gen: LLM or fallback lesson
  Gen->>Gen: validate + normalize
  Gen->>SB: upsert_pr_lesson RPC
  Gen->>CI: lesson_url output
  CI->>GH: Bot comment with lesson URL
```

## Integration points

| Step | Implementation |
|------|----------------|
| Event trigger | `.github/workflows/pr-lesson-generation.yml` on `pull_request` |
| Diff fetch | `gh pr diff` via GitHub CLI in CI |
| Secret redaction | `lesson-generation/redact-secrets.js` |
| Diff chunking | `lesson-generation/chunk-unified-diff.js` |
| Lesson generation | OpenAI-compatible LLM or deterministic fallback in `lesson-generation/prompts/pr.js` |
| Validation | Schema + teach-before-assess pedagogy in `lesson-generation/validate.js` |
| Persistence | `fetch()` to Supabase REST `rpc/upsert_pr_lesson` |
| PR feedback | `actions/github-script` posts/updates a bot comment |

## Local verification (no secrets)

```sh
npm install

PR_LESSONS_DRY_RUN=true \
  GITHUB_REPOSITORY=you/diff-to-lesson \
  PR_NUMBER=1 \
  PR_LESSONS_DIFF_PATH=fixtures/sample.pr.diff \
  GITHUB_EVENT_PATH=fixtures/sample.pr.event.json \
  npm run generate
```

This prints a full `lesson_config` JSON to stdout. No Supabase, LLM, or GitHub credentials required.

## Production wiring

Set these GitHub Actions secrets to enable Supabase persistence and PR comments:

| Secret | Purpose |
|--------|---------|
| `PR_LESSONS_SUPABASE_URL` | Supabase project URL |
| `PR_LESSONS_SUPABASE_SERVICE_ROLE_KEY` | Service role key for `upsert_pr_lesson` RPC |
| `PR_LESSONS_PUBLIC_APP_URL` | Base URL for shareable lesson links |
| `PR_LESSONS_LLM_API_KEY` | Optional — OpenAI-compatible API key |
| `PR_LESSONS_LLM_MODEL` | Optional — model name (e.g. `gpt-4o-mini`) |

Without LLM secrets, the generator produces a deterministic fallback lesson (overview slide + one slide per diff chunk + comprehension quiz).

To enable Supabase writes and PR comments in CI, set `PR_LESSONS_DRY_RUN` to `false` in the workflow env and remove `if: false` from the comment step.

### Database setup

Apply the migration against your own Supabase project:

```sh
supabase db push
```

Schema lives in `supabase/migrations/001_init_pr_lessons.sql` — tables for lessons, pull-request linkage, and generation audit runs, plus `upsert_pr_lesson` and `get_lesson_by_share_token` RPCs.

## Repository layout

```
automation/generate-pr-lesson.mjs   # CI entry point
lesson-generation/                  # Shared generation library
.github/workflows/                    # GitHub Actions integration
supabase/migrations/                  # Postgres schema + RPCs
fixtures/                             # Sample diff + event for local runs
```

## What this repo intentionally omits

- Full lesson viewer web app
- In-app content creator or revision flows
- Proprietary domain-specific prompts or seed content
- Hosted infrastructure credentials

## 30-second walkthrough (for applications)

> On every PR, a GitHub Action fetches the unified diff via `gh`, redacts secrets, chunks it, generates a validated lesson config (LLM or deterministic fallback), upserts to Postgres through a Supabase RPC, and comments a shareable lesson URL on the PR.

## License

MIT
