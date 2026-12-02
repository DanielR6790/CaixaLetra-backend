import assert from 'node:assert/strict';
import test from 'node:test';
import { reorderQueue } from '../services/contentService.js';
import { reorderListItems, toContentDto } from '../services/listService.js';
import { limitArrays } from '../middleware/limitArrays.js';
import { AppError } from '../utils/AppError.js';
import { exportAccountData } from '../services/accountService.js';

const IDS = [
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
];

test('reorderQueue chama a RPC com categoria e ordem completas', async () => {
  const calls = [];
  const supabase = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      return { error: null };
    },
  };

  await reorderQueue(supabase, 'filmes', IDS);
  assert.deepEqual(calls, [
    { name: 'reorder_queue', args: { p_category_slug: 'filmes', p_content_ids: IDS } },
  ]);
});

test('reorderListItems chama a RPC com a lista e a ordem completas', async () => {
  const calls = [];
  const supabase = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      return { error: null };
    },
  };

  await reorderListItems(supabase, IDS[0], [IDS[1]]);
  assert.deepEqual(calls, [
    {
      name: 'reorder_list_items',
      args: { p_list_id: IDS[0], p_content_ids: [IDS[1]] },
    },
  ]);
});

test('erros de RPC seguem o tratamento padrão do banco', async () => {
  const supabase = { rpc: async () => ({ error: { code: '42501', message: 'blocked' } }) };
  await assert.rejects(
    () => reorderQueue(supabase, 'filmes', IDS),
    (error) => error instanceof AppError && error.code === 'DB_ERROR' && error.status === 500
  );
});

test('toContentDto converte item aninhado de lista para o contrato da API', () => {
  assert.deepEqual(
    toContentDto({
      content: {
        id: IDS[0],
        category: { slug: 'jogos' },
        title: 'Jogo',
        release_year: 2026,
        genre: null,
        description: null,
        cover_url: null,
        content_type: 'Jogo',
        source: 'manual',
        external_id: null,
        status: 'para_consumir',
        is_favorite: true,
        consumed_at: null,
        added_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-02T00:00:00Z',
        queue_position: 3,
        review: [],
      },
    }),
    {
      id: IDS[0],
      categorySlug: 'jogos',
      title: 'Jogo',
      releaseYear: 2026,
      genre: null,
      description: null,
      coverUrl: null,
      contentType: 'Jogo',
      source: 'manual',
      externalId: null,
      status: 'para_consumir',
      isFavorite: true,
      consumedAt: null,
      addedAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-02T00:00:00Z',
      queuePosition: 3,
      review: null,
    }
  );
});

test('limitArrays bloqueia a lista antes da validação profunda do Zod', () => {
  let received;
  const middleware = limitArrays({ contentIds: 2 });
  middleware({ body: { contentIds: [1, 2, 3] } }, {}, (error) => {
    received = error;
  });

  assert.ok(received instanceof AppError);
  assert.equal(received.status, 400);
  assert.equal(received.code, 'VALIDATION_ERROR');
});

test('a exportação JSON inclui listas e seus itens ordenados', async () => {
  const listId = IDS[0];
  const contentId = IDS[1];
  const rows = {
    profiles: { data: { username: 'ana', avatar_url: null, timezone: 'America/Fortaleza', created_at: 'x' }, error: null },
    contents: { data: [], error: null },
    projects: { data: [], error: null },
    board_elements: { data: [], error: null },
    board_connections: { data: [], error: null },
    lists: { data: [{ id: listId, name: 'Favoritos', created_at: 'a', updated_at: 'b' }], error: null },
    list_items: {
      data: [{ list_id: listId, content_id: contentId, sort_order: 0, created_at: 'c' }],
      error: null,
    },
  };
  const supabase = {
    from(table) {
      const response = rows[table];
      const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        range: async () => response,
        maybeSingle: async () => response,
      };
      return query;
    },
  };

  const exported = await exportAccountData(supabase, { id: IDS[0], email: 'ana@example.test' });
  assert.equal(exported.version, 2);
  assert.deepEqual(exported.lists, [
    {
      id: listId,
      name: 'Favoritos',
      createdAt: 'a',
      updatedAt: 'b',
      items: [{ contentId, sortOrder: 0, addedAt: 'c' }],
    },
  ]);
});
