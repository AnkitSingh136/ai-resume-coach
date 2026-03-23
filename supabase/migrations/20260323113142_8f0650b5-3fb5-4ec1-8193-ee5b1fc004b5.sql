-- Roles
create type public.app_role as enum ('admin', 'moderator', 'user');

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  );
$$;

-- Timestamp helper
create or replace function public.update_updated_at_column()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Profiles
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  full_name text,
  avatar_url text,
  headline text,
  target_role text,
  bio text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create table if not exists public.resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  file_name text not null,
  file_path text not null,
  extracted_text text,
  uploaded_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.resumes enable row level security;

create table if not exists public.resume_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  resume_id uuid not null references public.resumes(id) on delete cascade,
  resume_score int,
  ats_score int,
  strengths jsonb not null default '[]'::jsonb,
  weaknesses jsonb not null default '[]'::jsonb,
  missing_skills jsonb not null default '[]'::jsonb,
  improvement_suggestions jsonb not null default '[]'::jsonb,
  best_suited_roles jsonb not null default '[]'::jsonb,
  interview_questions jsonb not null default '[]'::jsonb,
  full_analysis jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (resume_id)
);

alter table public.resume_analyses enable row level security;

create table if not exists public.job_matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  resume_id uuid not null references public.resumes(id) on delete cascade,
  job_description text not null,
  match_percentage int,
  missing_skills jsonb not null default '[]'::jsonb,
  improvement_suggestions jsonb not null default '[]'::jsonb,
  full_match jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.job_matches enable row level security;

create table if not exists public.interview_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  resume_id uuid references public.resumes(id) on delete set null,
  title text not null default 'Interview Practice Session',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.interview_sessions enable row level security;

create table if not exists public.interview_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.interview_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  created_at timestamptz not null default now()
);

alter table public.interview_messages enable row level security;

create table if not exists public.recent_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_type text not null,
  description text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.recent_activities enable row level security;

-- Helper ownership checks
create or replace function public.user_owns_resume(_resume_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.resumes r
    where r.id = _resume_id and r.user_id = auth.uid()
  );
$$;

create or replace function public.user_owns_session(_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.interview_sessions s
    where s.id = _session_id and s.user_id = auth.uid()
  );
$$;

-- RLS policies
create policy "Users can select own roles"
on public.user_roles for select
using (auth.uid() = user_id);

create policy "Only admins manage roles"
on public.user_roles for all
using (public.has_role(auth.uid(), 'admin'))
with check (public.has_role(auth.uid(), 'admin'));

create policy "Users can view own profile"
on public.profiles for select
using (auth.uid() = user_id);

create policy "Users can insert own profile"
on public.profiles for insert
with check (auth.uid() = user_id);

create policy "Users can update own profile"
on public.profiles for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can delete own profile"
on public.profiles for delete
using (auth.uid() = user_id);

create policy "Users can manage own resumes"
on public.resumes for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can manage own analyses"
on public.resume_analyses for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id and public.user_owns_resume(resume_id));

create policy "Users can manage own job matches"
on public.job_matches for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id and public.user_owns_resume(resume_id));

create policy "Users can manage own sessions"
on public.interview_sessions for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id and (resume_id is null or public.user_owns_resume(resume_id)));

create policy "Users can manage messages in own sessions"
on public.interview_messages for all
using (auth.uid() = user_id and public.user_owns_session(session_id))
with check (auth.uid() = user_id and public.user_owns_session(session_id));

create policy "Users can manage own activities"
on public.recent_activities for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- Triggers
create trigger update_profiles_updated_at
before update on public.profiles
for each row execute function public.update_updated_at_column();

create trigger update_resumes_updated_at
before update on public.resumes
for each row execute function public.update_updated_at_column();

create trigger update_resume_analyses_updated_at
before update on public.resume_analyses
for each row execute function public.update_updated_at_column();

create trigger update_job_matches_updated_at
before update on public.job_matches
for each row execute function public.update_updated_at_column();

create trigger update_interview_sessions_updated_at
before update on public.interview_sessions
for each row execute function public.update_updated_at_column();

-- Auto profile + default role
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (user_id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'user')
  on conflict (user_id, role) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Storage bucket for private resumes
insert into storage.buckets (id, name, public)
values ('resumes', 'resumes', false)
on conflict (id) do nothing;

create policy "Users can read own resume files"
on storage.objects
for select
to authenticated
using (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users can upload own resume files"
on storage.objects
for insert
to authenticated
with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users can update own resume files"
on storage.objects
for update
to authenticated
using (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users can delete own resume files"
on storage.objects
for delete
to authenticated
using (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);

-- Helpful indexes
create index if not exists idx_resumes_user_id on public.resumes(user_id);
create index if not exists idx_analyses_user_id on public.resume_analyses(user_id);
create index if not exists idx_job_matches_user_id on public.job_matches(user_id);
create index if not exists idx_interview_sessions_user_id on public.interview_sessions(user_id);
create index if not exists idx_interview_messages_session_id on public.interview_messages(session_id);
create index if not exists idx_recent_activities_user_id on public.recent_activities(user_id);