-- Preferência individual para a forma de exibir notas no catálogo.
-- Valores futuros ficam reservados; a interface atual oferece numeric e stars.
alter table public.profiles
  add column if not exists rating_system text not null default 'numeric';

alter table public.profiles
  drop constraint if exists profiles_rating_system_check;

alter table public.profiles
  add constraint profiles_rating_system_check
  check (rating_system in ('numeric', 'stars', 'score_100', 'metacritic'));
