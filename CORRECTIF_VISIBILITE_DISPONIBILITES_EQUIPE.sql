-- LES BEST À L'OUEST — visibilité des disponibilités de Fabien pour toute l'équipe
-- À exécuter une seule fois dans Supabase > SQL Editor si la lecture partagée ne fonctionne pas.
-- Ne recrée aucune table et ne supprime aucune donnée.

alter table public.availability enable row level security;

grant select on public.availability to authenticated;
grant insert, update, delete on public.availability to authenticated;

-- Tous les membres actifs de l'équipe peuvent lire les disponibilités.
drop policy if exists "availability read team" on public.availability;
create policy "availability read team"
on public.availability
for select
to authenticated
using (
  exists (
    select 1 from public.team_members tm
    where tm.user_id = auth.uid()
      and coalesce(tm.active, true) = true
  )
);

-- Seul Fabien peut créer/modifier/supprimer les disponibilités de référence.
create or replace function public.is_fabien_planning_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() = 'bf1668e5-9738-4092-827e-2dd0f731daaf'::uuid;
$$;
revoke all on function public.is_fabien_planning_admin() from public;
grant execute on function public.is_fabien_planning_admin() to authenticated;

drop policy if exists "availability own write" on public.availability;
drop policy if exists "availability fabien manage" on public.availability;
drop policy if exists "availability fabien only" on public.availability;
drop policy if exists "availability fabien manage all" on public.availability;
create policy "availability fabien manage all"
on public.availability
for all
to authenticated
using (public.is_fabien_planning_admin())
with check (public.is_fabien_planning_admin());

-- Activer le flux temps réel si la table n'est pas encore dans la publication.
do $$
begin
  alter publication supabase_realtime add table public.availability;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;
