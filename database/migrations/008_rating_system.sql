-- Preferência individual para a forma de exibir notas no catálogo.
-- O valor "metacritic" fica reservado para um sistema futuro, sem opção visual ainda.
alter table public.profiles
  add column if not exists rating_system text not null default 'numeric';

alter table public.profiles
  drop constraint if exists profiles_rating_system_check;

alter table public.profiles
  add constraint profiles_rating_system_check
  check (rating_system in ('numeric', 'stars', 'metacritic'));
