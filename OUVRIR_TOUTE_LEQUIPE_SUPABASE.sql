-- LES BEST À L'OUEST — MODE ÉQUIPE OUVERTE
-- À exécuter UNE SEULE FOIS dans Supabase > SQL Editor.
-- Tous les utilisateurs connectés dans l'application peuvent voir et gérer les données.
-- IMPORTANT : ce script n'ouvre PAS l'accès au rôle anon / visiteurs non connectés.
-- Les connexions anonymes Supabase de l'application utilisent le rôle authenticated.

do $$
declare t text;
begin
  foreach t in array array['team_members','availability','jobs','job_participants','day_notes']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "best open all authenticated" on public.%I', t);
    execute format(
      'create policy "best open all authenticated" on public.%I for all to authenticated using (true) with check (true)',
      t
    );
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Les identifiants générés par gen_random_uuid() restent utilisables.
grant usage, select on all sequences in schema public to authenticated;

notify pgrst, 'reload schema';
