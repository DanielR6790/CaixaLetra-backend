// Listas pessoais e seus itens. Todas as chamadas usam o cliente associado
// ao token do usuário, portanto o RLS continua sendo a barreira de autorização.
import { AppError } from '../utils/AppError.js';
import { assertNoError } from '../utils/db.js';

const LIST_COLUMNS = 'id, name, created_at, updated_at';
const CONTENT_COLUMNS = `
  id, title, release_year, genre, description, cover_url, content_type,
  source, external_id, status, is_favorite, consumed_at, added_at, updated_at,
  queue_position, category:categories ( slug ),
  review:reviews ( id, rating, review_text, created_at, updated_at )
`;

const one = (value) => (Array.isArray(value) ? value[0] : value) ?? null;

function toContentDto(row) {
  const content = one(row.content) ?? row;
  const review = one(content.review ?? row.review);
  return {
    id: content.id,
    categorySlug: one(content.category)?.slug ?? null,
    title: content.title,
    releaseYear: content.release_year,
    genre: content.genre,
    description: content.description,
    coverUrl: content.cover_url,
    contentType: content.content_type,
    source: content.source,
    externalId: content.external_id,
    status: content.status,
    isFavorite: Boolean(content.is_favorite),
    consumedAt: content.consumed_at,
    addedAt: content.added_at,
    updatedAt: content.updated_at,
    queuePosition: content.queue_position,
    review: review
      ? {
          id: review.id,
          rating: review.rating,
          reviewText: review.review_text,
          createdAt: review.created_at,
          updatedAt: review.updated_at,
        }
      : null,
  };
}

function toListDto(row, items) {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(items === undefined ? {} : { items }),
  };
}

function throwUniqueListError(error) {
  if (error?.code === '23505') {
    throw new AppError('Você já tem uma lista com este nome.', 409, 'DUPLICATE');
  }
}

async function touchList(supabase, id) {
  const { error } = await supabase
    .from('lists')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', id);
  assertNoError(error, 'Não foi possível atualizar a lista.');
}

export async function listOverview(supabase) {
  const { data, error } = await supabase.rpc('lists_overview');
  assertNoError(error, 'Não foi possível carregar as listas.');
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    itemCount: Number(row.item_count),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export async function getList(supabase, id) {
  const { data: list, error: listError } = await supabase
    .from('lists')
    .select(LIST_COLUMNS)
    .eq('id', id)
    .maybeSingle();
  assertNoError(listError, 'Não foi possível carregar a lista.');
  if (!list) throw new AppError('Lista não encontrada.', 404, 'NOT_FOUND');

  const { data: rows, error: itemsError } = await supabase
    .from('list_items')
    .select(`sort_order, created_at, content:contents (${CONTENT_COLUMNS})`)
    .eq('list_id', id)
    .order('sort_order', { ascending: true })
    .order('content_id', { ascending: true });
  assertNoError(itemsError, 'Não foi possível carregar os itens da lista.');

  const items = (rows ?? []).map((row) => ({
    sortOrder: row.sort_order,
    addedAt: row.created_at,
    content: toContentDto(row),
  }));
  return toListDto(list, items);
}

export async function createList(supabase, userId, { name }) {
  const { data, error } = await supabase
    .from('lists')
    .insert({ user_id: userId, name })
    .select(LIST_COLUMNS)
    .single();
  throwUniqueListError(error);
  assertNoError(error, 'Não foi possível criar a lista.');
  return toListDto(data, []);
}

export async function updateList(supabase, id, { name }) {
  const { data, error } = await supabase
    .from('lists')
    .update({ name })
    .eq('id', id)
    .select(LIST_COLUMNS)
    .maybeSingle();
  throwUniqueListError(error);
  assertNoError(error, 'Não foi possível atualizar a lista.');
  if (!data) throw new AppError('Lista não encontrada.', 404, 'NOT_FOUND');
  return toListDto(data);
}

export async function deleteList(supabase, id) {
  const { data, error } = await supabase.from('lists').delete().eq('id', id).select('id');
  assertNoError(error, 'Não foi possível remover a lista.');
  if (!data || data.length === 0) throw new AppError('Lista não encontrada.', 404, 'NOT_FOUND');
}

export async function addListItem(supabase, userId, listId, contentId) {
  await getList(supabase, listId);

  const { data: content, error: contentError } = await supabase
    .from('contents')
    .select('id')
    .eq('id', contentId)
    .maybeSingle();
  assertNoError(contentError, 'Não foi possível carregar a obra.');
  if (!content) throw new AppError('Obra não encontrada.', 404, 'NOT_FOUND');

  const { data: lastItem, error: lastItemError } = await supabase
    .from('list_items')
    .select('sort_order')
    .eq('list_id', listId)
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle();
  assertNoError(lastItemError, 'Não foi possível carregar a lista.');

  const { error } = await supabase.from('list_items').insert({
    list_id: listId,
    content_id: contentId,
    user_id: userId,
    sort_order: (lastItem?.sort_order ?? -1) + 1,
  });
  if (error?.code === '23505') {
    throw new AppError('Esta obra já está na lista.', 409, 'DUPLICATE');
  }
  assertNoError(error, 'Não foi possível adicionar a obra à lista.');
  await touchList(supabase, listId);
  return getList(supabase, listId);
}

export async function removeListItem(supabase, listId, contentId) {
  const { data, error } = await supabase
    .from('list_items')
    .delete()
    .eq('list_id', listId)
    .eq('content_id', contentId)
    .select('content_id');
  assertNoError(error, 'Não foi possível remover a obra da lista.');
  if (!data || data.length === 0) throw new AppError('Item da lista não encontrado.', 404, 'NOT_FOUND');
  await touchList(supabase, listId);
}

export async function reorderListItems(supabase, listId, contentIds) {
  const { error } = await supabase.rpc('reorder_list_items', {
    p_list_id: listId,
    p_content_ids: contentIds,
  });
  assertNoError(error, 'Não foi possível reordenar a lista.');
}

export { toContentDto, toListDto };
