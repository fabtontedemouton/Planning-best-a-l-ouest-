-- LES BEST À L'OUEST — ADMIN FABIEN PAR NOM + CODE, SUR N'IMPORTE QUEL TÉLÉPHONE
-- À exécuter UNE SEULE FOIS dans Supabase > SQL Editor.
-- Ne recrée aucune table métier et ne supprime aucune donnée.
-- Le code n'est pas stocké dans le JavaScript : il est vérifié côté serveur.

create schema if not exists private;

revoke all on schema private from public, anon, authenticated;

create table if not exists private.planning_admin_users (
  user_id uuid primary key,
  granted_at timestamptz not null default now()
);

create table if not exists private.planning_admin_config (
  singleton boolean primary key default true check (singleton),
  code_sha256 text not null
);

revoke all on private.planning_admin_users from public, anon, authenticated;
revoke all on private.planning_admin_config from public, anon, authenticated;

-- Empreinte SHA-256 du code 1707. Le code en clair n'est pas conservé.
insert into private.planning_admin_config(singleton, code_sha256)
values (true, encode(extensions.digest('1707', 'sha256'), 'hex'))
on conflict (singleton) do update
set code_sha256 = excluded.code_sha256;

create or replace function public.claim_fabien_planning_admin(p_name text, p_code text)
returns boolean
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  expected_hash text;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise.';
  end if;

  if lower(trim(coalesce(p_name, ''))) <> 'fabien' then
    return false;
  end if;

  select code_sha256 into expected_hash
  from private.planning_admin_config
  where singleton = true;

  if expected_hash is null
     or encode(extensions.digest(coalesce(p_code, ''), 'sha256'), 'hex') <> expected_hash then
    return false;
  end if;

  insert into private.planning_admin_users(user_id)
  values (auth.uid())
  on conflict (user_id) do nothing;

  return true;
end;
$$;

revoke all on function public.claim_fabien_planning_admin(text, text) from public;
grant execute on function public.claim_fabien_planning_admin(text, text) to authenticated;

create or replace function public.is_fabien_planning_admin()
returns boolean
language sql
stable
security definer
set search_path = public, private
as $$
  select exists (
    select 1 from private.planning_admin_users a
    where a.user_id = auth.uid()
  );
$$;

revoke all on function public.is_fabien_planning_admin() from public;
grant execute on function public.is_fabien_planning_admin() to authenticated;

-- Conserver les anciens alias utilisés par les politiques déjà installées.
create or replace function public.current_user_is_fabien()
returns boolean
language sql
stable
security definer
set search_path = public, private
as $$ select public.is_fabien_planning_admin(); $$;

create or replace function public.is_fabien()
returns boolean
language sql
stable
security definer
set search_path = public, private
as $$ select public.is_fabien_planning_admin(); $$;

revoke all on function public.current_user_is_fabien() from public;
revoke all on function public.is_fabien() from public;
grant execute on function public.current_user_is_fabien() to authenticated;
grant execute on function public.is_fabien() to authenticated;

notify pgrst, 'reload schema';
