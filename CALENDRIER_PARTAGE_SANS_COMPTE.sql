-- LES BEST À L'OUEST — CALENDRIER COMMUN SANS COMPTE CENTRAL
-- À exécuter une seule fois dans Supabase > SQL Editor.
-- Une seule ligne par date : tous les membres connectés lisent et modifient
-- exactement le même statut. Aucun UUID Fabien ni propriétaire n'est requis.

create table if not exists public.shared_calendar_days (
  day date primary key,
  status text not null default 'available'
    check (status in ('available','limited','unavailable','busy','validated')),
  note text not null default '',
  updated_by uuid null,
  updated_at timestamptz not null default now()
);

alter table public.shared_calendar_days enable row level security;

drop policy if exists "shared calendar all authenticated" on public.shared_calendar_days;
create policy "shared calendar all authenticated"
on public.shared_calendar_days
for all to authenticated
using (true)
with check (true);

grant select, insert, update, delete on public.shared_calendar_days to authenticated;

-- Active Realtime sans erreur si la table est déjà publiée.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'shared_calendar_days'
     ) then
    alter publication supabase_realtime add table public.shared_calendar_days;
  end if;
end $$;

notify pgrst, 'reload schema';
select table_name
from information_schema.tables
where table_schema='public' and table_name='shared_calendar_days';
