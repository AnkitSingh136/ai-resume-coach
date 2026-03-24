-- AI Job Finder: cache fetched jobs and allow users to save jobs
create table if not exists public.jobs_cache (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  source text not null,
  external_job_id text not null,
  job_title text not null,
  company_name text not null,
  company_logo text,
  location text,
  salary text,
  experience text,
  is_remote boolean not null default false,
  job_description text,
  job_link text not null,
  required_skills jsonb not null default '[]'::jsonb,
  match_percentage integer,
  match_reason text,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, source, external_job_id)
);

create index if not exists idx_jobs_cache_user_created_at on public.jobs_cache(user_id, created_at desc);
create index if not exists idx_jobs_cache_user_role_location on public.jobs_cache(user_id, job_title, location);
create index if not exists idx_jobs_cache_user_match on public.jobs_cache(user_id, match_percentage desc);

alter table public.jobs_cache enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'jobs_cache' and policyname = 'Users can manage own jobs cache'
  ) then
    create policy "Users can manage own jobs cache"
    on public.jobs_cache
    for all
    to public
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);
  end if;
end $$;

create table if not exists public.saved_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  job_cache_id uuid not null references public.jobs_cache(id) on delete cascade,
  notes text,
  created_at timestamptz not null default now(),
  unique (user_id, job_cache_id)
);

create index if not exists idx_saved_jobs_user_created_at on public.saved_jobs(user_id, created_at desc);

alter table public.saved_jobs enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'saved_jobs' and policyname = 'Users can manage own saved jobs'
  ) then
    create policy "Users can manage own saved jobs"
    on public.saved_jobs
    for all
    to public
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);
  end if;
end $$;

create or replace function public.sync_jobs_cache_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_jobs_cache_updated_at on public.jobs_cache;
create trigger trg_jobs_cache_updated_at
before update on public.jobs_cache
for each row
execute function public.sync_jobs_cache_updated_at();