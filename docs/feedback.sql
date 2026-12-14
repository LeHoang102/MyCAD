-- MyCAD 1.0: Help → Send feedback stores messages here (Supabase SQL editor → run once).
-- Anyone using MyCAD may add a message; nobody can read them through the app – read them in the Supabase dashboard
-- (Table editor → mycad_feedback). Without this table MyCAD opens a prefilled GitHub issue instead.
create table if not exists public.mycad_feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  body jsonb not null check (pg_column_size(body) < 3000000)
);
alter table public.mycad_feedback enable row level security;
drop policy if exists "anyone can send feedback" on public.mycad_feedback;
create policy "anyone can send feedback" on public.mycad_feedback for insert to anon, authenticated with check (true);
-- no select / update / delete policies: messages are private to the project owner
