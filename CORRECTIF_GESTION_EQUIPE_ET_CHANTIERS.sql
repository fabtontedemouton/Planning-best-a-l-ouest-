-- FAB PLANNING : suppression des chantiers et retrait des membres par tout membre actif.
-- À exécuter dans Supabase SQL Editor avant de publier l'application.

-- Suppression d'un chantier : seul son créateur peut le supprimer.
DROP POLICY IF EXISTS "jobs creator delete" ON public.jobs;
CREATE POLICY "jobs creator delete"
ON public.jobs FOR DELETE TO authenticated
USING (created_by = auth.uid() AND public.current_user_is_team_member());
GRANT DELETE ON public.jobs TO authenticated;

-- Retrait d'un membre : tous les membres actifs ont le même droit.
ALTER TABLE public.team_members
  ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.remove_team_member(target_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.current_user_is_team_member() THEN
    RAISE EXCEPTION 'Accès réservé aux membres actifs de l’équipe.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.team_members
    WHERE user_id = target_user_id AND coalesce(active,true) = true
  ) THEN
    RAISE EXCEPTION 'Ce membre est introuvable ou déjà retiré.';
  END IF;
  UPDATE public.team_members SET active = false WHERE user_id = target_user_id;
END;
$$;
REVOKE ALL ON FUNCTION public.remove_team_member(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.remove_team_member(uuid) TO authenticated;

-- Un membre retiré ne peut plus accéder aux données partagées.
DROP POLICY IF EXISTS "team members read" ON public.team_members;
CREATE POLICY "team members read" ON public.team_members
FOR SELECT TO authenticated
USING (coalesce(active,true) = true AND public.current_user_is_team_member());

NOTIFY pgrst, 'reload schema';
