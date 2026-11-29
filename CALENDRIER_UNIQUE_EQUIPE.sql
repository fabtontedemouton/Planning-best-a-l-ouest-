-- LES BEST À L'OUEST — CALENDRIER UNIQUE POUR TOUTE L'ÉQUIPE
-- À exécuter une seule fois dans Supabase > SQL Editor.
-- N'efface aucune donnée.
-- Le calendrier de référence appartient au compte Fabien canonique déjà
-- utilisé dans CORRECTIF_COMPTE_FABIEN_UNIQUE.sql.

do $$
begin
  if not exists (
    select 1 from public.team_members
    where user_id = 'bf1668e5-9738-4092-827e-2dd0f731daaf'::uuid
      and coalesce(active,true)=true
  ) then
    raise exception 'Le compte Fabien central est absent/inactif. Arrêt sans modification. Vérifie team_members avant de continuer.';
  end if;
end $$;

alter table public.availability enable row level security;
grant select, insert, update, delete on public.availability to authenticated;

drop policy if exists "best shared calendar all members" on public.availability;
create policy "best shared calendar all members"
on public.availability
for all to authenticated
using (true)
with check (true);

do $$
begin
  alter publication supabase_realtime add table public.availability;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

notify pgrst, 'reload schema';

-- Contrôle : cette requête doit afficher exactement une ligne Fabien active.
select user_id, display_name, active
from public.team_members
where user_id = 'bf1668e5-9738-4092-827e-2dd0f731daaf'::uuid;
