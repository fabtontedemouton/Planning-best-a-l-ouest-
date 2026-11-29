-- LES BEST À L'OUEST — ACTIVER LA SYNCHRONISATION EN DIRECT
-- À exécuter une seule fois dans Supabase > SQL Editor.
-- N'efface aucune donnée et ne modifie pas les droits RLS.

do $$
declare t text;
begin
  foreach t in array array['team_members','availability','jobs','job_participants','day_notes']
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname='supabase_realtime'
        and schemaname='public'
        and tablename=t
    ) then
      execute format('alter publication supabase_realtime add table public.%I',t);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
