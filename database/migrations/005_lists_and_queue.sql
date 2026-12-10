-- =====================================================================
-- 005_lists_and_queue.sql
-- Reconstitui a migration aplicada no Supabase CaixaLetra em 2026-12-02.
-- Adiciona a posição da fila, listas pessoais e as RPCs usadas pela API.
-- Depende de schema.sql, policies.sql e hardening.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) FILA DO CATÁLOGO
-- ---------------------------------------------------------------------
-- A API atual só grava estas origens. Interrompe com erro claro se um banco
-- antigo ainda tiver obras com origens removidas, em vez de descartar dados.
do $$
begin
  if exists (
    select 1
      from public.contents
     where source not in ('manual', 'cinemeta', 'igdb', 'anilist')
  ) then
    raise exception 'Há obras com origem antiga; revise os dados antes de atualizar contents.source.';
  end if;
end;
$$;

alter table public.contents
  add column if not exists queue_position bigint;

alter table public.contents
  drop constraint if exists contents_source_check;
alter table public.contents
  add constraint contents_source_check
  check (source in ('manual', 'cinemeta', 'igdb', 'anilist'));

create index if not exists contents_user_category_queue_idx
  on public.contents (user_id, category_id, queue_position);

-- Preenche apenas posições ausentes, mantendo a ordem já salva.
with missing_positions as (
  select id,
         row_number() over (
           partition by user_id, category_id
           order by added_at, id
         ) - 1 as position
    from public.contents
   where queue_position is null
)
update public.contents c
   set queue_position = missing_positions.position
  from missing_positions
 where c.id = missing_positions.id;

create or replace function public.contents_assign_queue_position()
returns trigger
language plpgsql
set search_path = public, pg_catalog
as $$
begin
  if new.queue_position is null then
    select coalesce(min(c.queue_position), 0) - 1
      into new.queue_position
      from public.contents c
     where c.user_id = new.user_id
       and c.category_id = new.category_id;
  end if;
  return new;
end;
$$;

revoke all on function public.contents_assign_queue_position() from public, anon, authenticated;
drop trigger if exists contents_assign_queue_position_trigger on public.contents;
create trigger contents_assign_queue_position_trigger
  before insert on public.contents
  for each row execute function public.contents_assign_queue_position();

-- ---------------------------------------------------------------------
-- 2) LISTAS PESSOAIS
-- ---------------------------------------------------------------------
create table if not exists public.lists (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 120),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint lists_id_user_unique unique (id, user_id)
);

create unique index if not exists lists_user_name_unique
  on public.lists (user_id, lower(name));
create index if not exists lists_user_updated_at_idx
  on public.lists (user_id, updated_at desc);

create table if not exists public.list_items (
  list_id     uuid not null,
  content_id  uuid not null,
  user_id     uuid not null references auth.users(id) on delete cascade,
  sort_order  integer not null check (sort_order >= 0),
  created_at  timestamptz not null default now(),

  constraint list_items_pkey primary key (list_id, content_id),
  constraint list_items_list_owner_fk
    foreign key (list_id, user_id)
    references public.lists (id, user_id) on delete cascade,
  constraint list_items_content_owner_fk
    foreign key (content_id, user_id)
    references public.contents (id, user_id) on delete cascade
);

create index if not exists list_items_list_sort_idx
  on public.list_items (list_id, sort_order);
create index if not exists list_items_user_content_idx
  on public.list_items (user_id, content_id);

drop trigger if exists lists_set_updated_at on public.lists;
create trigger lists_set_updated_at
  before update on public.lists
  for each row execute function public.set_updated_at();

-- Mantém o limite por usuário criado em hardening.sql.
drop trigger if exists lists_row_limit on public.lists;
create trigger lists_row_limit
  before insert on public.lists
  for each row execute function public.enforce_row_limit('user_id', '50', 'listas');

-- As listas e os itens têm as mesmas regras de propriedade do restante do app.
alter table public.lists enable row level security;
alter table public.list_items enable row level security;
revoke all on table public.lists, public.list_items from anon;

drop policy if exists "lists_owner_all" on public.lists;
create policy "lists_owner_all" on public.lists
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "list_items_owner_all" on public.list_items;
create policy "list_items_owner_all" on public.list_items
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- 3) FUNÇÕES DE ORDENAÇÃO E RESUMO
-- ---------------------------------------------------------------------
create or replace function public.reorder_queue(p_category_slug text, p_content_ids uuid[])
returns void
language plpgsql
set search_path = public, pg_catalog
as $$
declare
  v_category_id uuid;
  v_expected_count integer;
  v_received_count integer;
  v_distinct_count integer;
  v_matched_count integer;
begin
  if auth.uid() is null then
    raise exception 'Não autenticado.' using errcode = '28000';
  end if;
  if p_category_slug is null or p_category_slug !~ '^[a-z0-9_-]{2,40}$' then
    raise exception 'Categoria inválida.' using errcode = '22023';
  end if;

  v_received_count := coalesce(cardinality(p_content_ids), 0);
  if v_received_count > 1000 then
    raise exception 'A fila não pode ter mais de 1000 obras.' using errcode = '22023';
  end if;

  select c.id into v_category_id
    from public.categories c
   where c.slug = p_category_slug and c.user_id is null;
  if v_category_id is null then
    raise exception 'Categoria não encontrada.' using errcode = '22023';
  end if;

  select count(*) into v_expected_count
    from public.contents c
   where c.user_id = auth.uid()
     and c.category_id = v_category_id
     and c.status = 'para_consumir';
  if v_expected_count <> v_received_count then
    raise exception 'A nova ordem precisa conter toda a fila da categoria.'
      using errcode = '22023';
  end if;

  select count(distinct item_id) into v_distinct_count
    from unnest(p_content_ids) as item_id;
  if v_distinct_count <> v_received_count then
    raise exception 'A fila contém obras repetidas.' using errcode = '22023';
  end if;

  select count(*) into v_matched_count
    from public.contents c
    join unnest(p_content_ids) as input(id) on input.id = c.id
   where c.user_id = auth.uid()
     and c.category_id = v_category_id
     and c.status = 'para_consumir';
  if v_matched_count <> v_received_count then
    raise exception 'A fila contém obra inválida ou sem acesso.' using errcode = '42501';
  end if;

  update public.contents c
     set queue_position = ordered.position
    from (
      select item_id as id, ordinality - 1 as position
        from unnest(p_content_ids) with ordinality as input(item_id, ordinality)
    ) ordered
   where c.id = ordered.id
     and c.user_id = auth.uid()
     and c.category_id = v_category_id
     and c.status = 'para_consumir';
end;
$$;

create or replace function public.lists_overview()
returns table (
  id uuid,
  name text,
  item_count bigint,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
stable
set search_path = public, pg_catalog
as $$
  select l.id, l.name, count(li.content_id) as item_count, l.created_at, l.updated_at
    from public.lists l
    left join public.list_items li on li.list_id = l.id
   where l.user_id = auth.uid()
   group by l.id, l.name, l.created_at, l.updated_at
   order by l.updated_at desc, l.created_at desc;
$$;

create or replace function public.reorder_list_items(p_list_id uuid, p_content_ids uuid[])
returns void
language plpgsql
set search_path = public, pg_catalog
as $$
declare
  v_expected_count integer;
  v_received_count integer;
  v_distinct_count integer;
  v_matched_count integer;
begin
  if auth.uid() is null then
    raise exception 'Não autenticado.' using errcode = '28000';
  end if;
  if p_list_id is null then
    raise exception 'Lista inválida.' using errcode = '22023';
  end if;

  v_received_count := coalesce(cardinality(p_content_ids), 0);
  if v_received_count > 500 then
    raise exception 'A lista não pode ter mais de 500 obras.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.lists l
     where l.id = p_list_id and l.user_id = auth.uid()
  ) then
    raise exception 'Lista não encontrada.' using errcode = '42501';
  end if;

  select count(*) into v_expected_count
    from public.list_items li
   where li.list_id = p_list_id and li.user_id = auth.uid();
  if v_expected_count <> v_received_count then
    raise exception 'A nova ordem precisa conter todos os itens da lista.'
      using errcode = '22023';
  end if;

  select count(distinct item_id) into v_distinct_count
    from unnest(p_content_ids) as item_id;
  if v_distinct_count <> v_received_count then
    raise exception 'A lista contém obras repetidas.' using errcode = '22023';
  end if;

  select count(*) into v_matched_count
    from public.list_items li
    join unnest(p_content_ids) as input(id) on input.id = li.content_id
   where li.list_id = p_list_id and li.user_id = auth.uid();
  if v_matched_count <> v_received_count then
    raise exception 'A lista contém obra inválida ou sem acesso.' using errcode = '42501';
  end if;

  update public.list_items li
     set sort_order = ordered.position
    from (
      select item_id as id, ordinality - 1 as position
        from unnest(p_content_ids) with ordinality as input(item_id, ordinality)
    ) ordered
   where li.list_id = p_list_id
     and li.content_id = ordered.id
     and li.user_id = auth.uid();

  update public.lists
     set updated_at = now()
   where id = p_list_id and user_id = auth.uid();
end;
$$;

revoke all on function public.reorder_queue(text, uuid[]) from public, anon;
grant execute on function public.reorder_queue(text, uuid[]) to authenticated;
revoke all on function public.lists_overview() from public, anon;
grant execute on function public.lists_overview() to authenticated;
revoke all on function public.reorder_list_items(uuid, uuid[]) from public, anon;
grant execute on function public.reorder_list_items(uuid, uuid[]) to authenticated;

notify pgrst, 'reload schema';
