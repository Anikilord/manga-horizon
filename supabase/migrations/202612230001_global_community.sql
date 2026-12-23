-- Manga Horizon community: persistent global chat with role-aware moderation.
-- Profiles remain the single source of truth for reader/creator/admin roles.

create table if not exists public.global_chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 1 and 500),
  created_at timestamptz not null default now()
);

create index if not exists global_chat_messages_created_at_idx
  on public.global_chat_messages (created_at desc);

alter table public.global_chat_messages enable row level security;

drop policy if exists "Authenticated members can read global chat" on public.global_chat_messages;
create policy "Authenticated members can read global chat"
  on public.global_chat_messages for select to authenticated
  using (true);

drop policy if exists "Members can send their own chat messages" on public.global_chat_messages;
create policy "Members can send their own chat messages"
  on public.global_chat_messages for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('reader', 'creator', 'admin')
    )
  );

drop policy if exists "Admins can moderate global chat" on public.global_chat_messages;
create policy "Admins can moderate global chat"
  on public.global_chat_messages for delete to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

-- Enable INSERT/DELETE events for the chat's live updates. Safe to re-run.
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'global_chat_messages'
  ) then
    alter publication supabase_realtime add table public.global_chat_messages;
  end if;
end;
$$;
