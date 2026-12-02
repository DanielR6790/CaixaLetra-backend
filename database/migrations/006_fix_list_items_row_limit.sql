-- A tabela list_items usa chave composta (list_id, content_id), sem coluna id.
-- A trigger genérica enforce_row_limit() consulta NEW.id e falha com SQLSTATE 42703.
-- Esta função mantém o limite de 500 itens sem depender de uma coluna id.
create or replace function public.enforce_list_item_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_count bigint;
begin
  -- Serializa inclusões por lista para que duas inserções simultâneas não
  -- ultrapassem o limite e evita que uma duplicata falhe pelo limite primeiro.
  perform 1
    from public.lists l
   where l.id = new.list_id
   for update;

  if exists (
    select 1
      from public.list_items li
     where li.list_id = new.list_id
       and li.content_id = new.content_id
  ) then
    return new;
  end if;

  select count(*)
    into v_count
    from public.list_items li
   where li.list_id = new.list_id;

  if v_count >= 500 then
    raise exception 'Limite de obras nesta lista atingido (máximo de 500).'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

revoke execute on function public.enforce_list_item_limit() from public, anon, authenticated;

drop trigger if exists list_items_row_limit on public.list_items;
create trigger list_items_row_limit
  before insert on public.list_items
  for each row execute function public.enforce_list_item_limit();
