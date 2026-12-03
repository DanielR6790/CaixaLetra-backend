-- Links de compartilhamento público e somente leitura para quadros.
alter table public.projects add column if not exists share_token uuid unique;

create or replace function public.get_shared_board(p_token text)
returns jsonb
language sql
security definer
set search_path = pg_catalog, public
stable
as $$
  select jsonb_build_object(
    'project', jsonb_build_object(
      'id', p.id,
      'name', p.name,
      'description', p.description,
      'boardTheme', p.board_theme,
      'viewport', p.viewport
    ),
    'elements', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'type', e.type, 'x', e.x, 'y', e.y,
        'width', e.width, 'height', e.height, 'zIndex', e.z_index, 'data', e.data
      ) order by e.z_index, e.created_at, e.id)
      from public.board_elements e where e.project_id = p.id
    ), '[]'::jsonb),
    'connections', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'sourceId', c.source_element_id, 'targetId', c.target_element_id
      ) order by c.created_at, c.id)
      from public.board_connections c where c.project_id = p.id
    ), '[]'::jsonb)
  )
  from public.projects p
  where p.share_token::text = p_token
  limit 1;
$$;

revoke all on function public.get_shared_board(text) from public, authenticated;
grant execute on function public.get_shared_board(text) to anon;
