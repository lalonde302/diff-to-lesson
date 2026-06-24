create extension if not exists "pgcrypto" with schema "extensions";

create table if not exists public.lessons (
	id uuid primary key default gen_random_uuid(),
	title text not null,
	description text not null default '',
	status text not null default 'draft' check (status in ('draft', 'private', 'published', 'failed')),
	lesson_config jsonb not null,
	share_token text not null default encode(gen_random_bytes(24), 'hex'),
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

create table if not exists public.pull_request_lessons (
	id uuid primary key default gen_random_uuid(),
	lesson_id uuid not null references public.lessons(id) on delete cascade,
	provider text not null default 'github',
	repo_owner text not null,
	repo_name text not null,
	pr_number integer not null,
	head_sha text not null,
	diff_hash text not null,
	html_url text not null,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now(),
	unique (provider, repo_owner, repo_name, pr_number)
);

create table if not exists public.generation_runs (
	id uuid primary key default gen_random_uuid(),
	pull_request_lesson_id uuid references public.pull_request_lessons(id) on delete set null,
	status text not null check (status in ('started', 'completed', 'failed', 'skipped')),
	trigger text not null,
	model text,
	error text,
	started_at timestamptz not null default now(),
	finished_at timestamptz
);

create index if not exists lessons_share_token_idx on public.lessons(share_token);
create index if not exists pull_request_lessons_repo_pr_idx on public.pull_request_lessons(repo_owner, repo_name, pr_number);
create index if not exists pull_request_lessons_diff_hash_idx on public.pull_request_lessons(diff_hash);
create index if not exists generation_runs_pull_request_lesson_id_idx on public.generation_runs(pull_request_lesson_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
	new.updated_at = now();
	return new;
end;
$$;

drop trigger if exists lessons_set_updated_at on public.lessons;
create trigger lessons_set_updated_at
before update on public.lessons
for each row execute function public.set_updated_at();

drop trigger if exists pull_request_lessons_set_updated_at on public.pull_request_lessons;
create trigger pull_request_lessons_set_updated_at
before update on public.pull_request_lessons
for each row execute function public.set_updated_at();

alter table public.lessons enable row level security;
alter table public.pull_request_lessons enable row level security;
alter table public.generation_runs enable row level security;

create policy "public can read published lessons"
on public.lessons
for select
using (status = 'published');

create policy "service role owns lesson writes"
on public.lessons
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

create policy "service role owns pull request lesson writes"
on public.pull_request_lessons
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

create policy "service role owns generation run writes"
on public.generation_runs
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

create or replace function public.get_lesson_by_share_token(p_share_token text)
returns table (
	id uuid,
	title text,
	description text,
	status text,
	lesson_config jsonb,
	created_at timestamptz,
	updated_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
	select
		l.id,
		l.title,
		l.description,
		l.status,
		l.lesson_config,
		l.created_at,
		l.updated_at
	from public.lessons l
	where l.share_token = p_share_token
		and l.status in ('draft', 'private', 'published')
	limit 1;
$$;

grant execute on function public.get_lesson_by_share_token(text) to anon, authenticated, service_role;

create or replace function public.upsert_pr_lesson(
	p_provider text,
	p_repo_owner text,
	p_repo_name text,
	p_pr_number integer,
	p_head_sha text,
	p_diff_hash text,
	p_html_url text,
	p_title text,
	p_description text,
	p_lesson_config jsonb,
	p_trigger text,
	p_model text
)
returns table (
	lesson_id uuid,
	share_token text,
	pull_request_lesson_id uuid,
	generation_run_id uuid
)
language plpgsql
security definer
set search_path = public
as $$
declare
	existing_pr_lesson public.pull_request_lessons%rowtype;
	target_lesson_id uuid;
	target_share_token text;
	target_pr_lesson_id uuid;
	target_generation_run_id uuid;
begin
	if auth.role() is distinct from 'service_role' then
		raise exception 'upsert_pr_lesson requires service_role';
	end if;

	select *
	into existing_pr_lesson
	from public.pull_request_lessons prl
	where prl.provider = p_provider
		and prl.repo_owner = p_repo_owner
		and prl.repo_name = p_repo_name
		and prl.pr_number = p_pr_number
	limit 1;

	if existing_pr_lesson.id is null then
		insert into public.lessons (title, description, status, lesson_config)
		values (p_title, p_description, 'private', p_lesson_config)
		returning lessons.id, lessons.share_token
		into target_lesson_id, target_share_token;

		insert into public.pull_request_lessons (
			lesson_id,
			provider,
			repo_owner,
			repo_name,
			pr_number,
			head_sha,
			diff_hash,
			html_url
		)
		values (
			target_lesson_id,
			p_provider,
			p_repo_owner,
			p_repo_name,
			p_pr_number,
			p_head_sha,
			p_diff_hash,
			p_html_url
		)
		returning pull_request_lessons.id
		into target_pr_lesson_id;
	else
		target_lesson_id := existing_pr_lesson.lesson_id;
		target_pr_lesson_id := existing_pr_lesson.id;

		update public.lessons
		set
			title = p_title,
			description = p_description,
			status = 'private',
			lesson_config = p_lesson_config
		where lessons.id = target_lesson_id
		returning lessons.share_token
		into target_share_token;

		update public.pull_request_lessons
		set
			head_sha = p_head_sha,
			diff_hash = p_diff_hash,
			html_url = p_html_url
		where pull_request_lessons.id = target_pr_lesson_id;
	end if;

	insert into public.generation_runs (
		pull_request_lesson_id,
		status,
		trigger,
		model,
		finished_at
	)
	values (
		target_pr_lesson_id,
		'completed',
		p_trigger,
		p_model,
		now()
	)
	returning generation_runs.id
	into target_generation_run_id;

	return query
	select
		target_lesson_id,
		target_share_token,
		target_pr_lesson_id,
		target_generation_run_id;
end;
$$;

grant execute on function public.upsert_pr_lesson(
	text,
	text,
	text,
	integer,
	text,
	text,
	text,
	text,
	text,
	jsonb,
	text,
	text
) to service_role;
