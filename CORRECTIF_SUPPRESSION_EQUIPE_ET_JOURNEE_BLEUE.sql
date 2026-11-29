-- FAB PLANNING : validation manuelle d'une journée + suppression des chantiers par toute l'équipe
-- À exécuter une seule fois dans Supabase SQL Editor.

-- Autorise le statut 'validated' dans availability pour colorer directement une journée en bleu.
ALTER TABLE public.availability DROP CONSTRAINT IF EXISTS availability_status_check;
ALTER TABLE public.availability
  ADD CONSTRAINT availability_status_check
  CHECK (status IN ('available','limited','unavailable','validated'));

-- Tous les membres actifs de l'équipe peuvent supprimer n'importe quel chantier.
DROP POLICY IF EXISTS "jobs delete team" ON public.jobs;
CREATE POLICY "jobs delete team"
ON public.jobs
FOR DELETE
TO authenticated
USING (public.current_user_is_team_member());

GRANT DELETE ON public.jobs TO authenticated;

NOTIFY pgrst, 'reload schema';
