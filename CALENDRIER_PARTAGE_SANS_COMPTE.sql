-- LES BEST À L'OUEST — CALENDRIER PARTAGÉ SANS PROPRIÉTAIRE
-- À exécuter une seule fois dans Supabase > SQL Editor.
-- Aucun compte Fabien/Sacha/Laurent n'est requis.
-- Les anciennes disponibilités de la table availability sont conservées.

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

do $$
begin
  alter publication supabase_realtime add table public.shared_calendar_days;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

notify pgrst, 'reload schema';

-- Contrôle : la table doit apparaître, sans aucune ligne obligatoire à créer.
select table_name
from information_schema.tables
where table_schema='public' and table_name='shared_calendar_days';
