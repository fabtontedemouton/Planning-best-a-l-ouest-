-- FAB PLANNING — REMISE A ZERO DES DONNEES DE TEST
-- Conserve le compte Fabien confirme par le proprietaire :
-- 1cdccd72-80b9-4a5f-af03-412cc361609e
-- Efface les chantiers, invitations, disponibilites, commentaires et profils equipe de test.
-- Ne supprime PAS les utilisateurs de auth.users (a faire ensuite dans Authentication > Users).
-- A executer une seule fois dans Supabase > SQL Editor.

begin;

do $$
begin
  if not exists (
    select 1
    from public.team_members
    where user_id = '1cdccd72-80b9-4a5f-af03-412cc361609e'::uuid
  ) then
    raise exception 'ANNULATION : le profil Fabien confirme est introuvable dans public.team_members. Aucune donnee effacee.';
  end if;
end $$;

-- Supprimer d'abord les donnees dependantes, sans toucher au compte conserve.
delete from public.job_participants;
delete from public.jobs;
delete from public.availability;
delete from public.day_notes;

-- Garder uniquement le profil Fabien confirme dans l'equipe.
delete from public.team_members
where user_id <> '1cdccd72-80b9-4a5f-af03-412cc361609e'::uuid;

-- Repartir avec un profil Fabien propre.
update public.team_members
set display_name = 'Fabien', active = true
where user_id = '1cdccd72-80b9-4a5f-af03-412cc361609e'::uuid;

commit;

-- Controle apres nettoyage : doit retourner exactement une ligne, Fabien.
select user_id, display_name, active
from public.team_members;

-- Les tables suivantes doivent etre vides :
select 'availability' as table_name, count(*) as rows_remaining from public.availability
union all select 'jobs', count(*) from public.jobs
union all select 'job_participants', count(*) from public.job_participants
union all select 'day_notes', count(*) from public.day_notes;
