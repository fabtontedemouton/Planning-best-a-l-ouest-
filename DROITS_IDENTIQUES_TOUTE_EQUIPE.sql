-- LES BEST À L'OUEST — DROITS IDENTIQUES POUR TOUS LES MEMBRES
-- À exécuter une seule fois dans Supabase > SQL Editor.
-- Tous les utilisateurs authentifiés par l'application peuvent lire, créer,
-- modifier et supprimer les données de l'équipe. Ne supprime aucune donnée.
do $$
declare t text;
begin
  foreach t in array array['team_members','availability','jobs','job_participants','day_notes']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "best open all authenticated" on public.%I', t);
    execute format('create policy "best open all authenticated" on public.%I for all to authenticated using (true) with check (true)', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
grant usage, select on all sequences in schema public to authenticated;
notify pgrst, 'reload schema';
