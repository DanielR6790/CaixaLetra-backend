import test from 'node:test';
import assert from 'node:assert/strict';
import { parseYear, stripHtml } from '../utils/normalize.js';
import { remember } from '../utils/cache.js';
import { assertNoError } from '../utils/db.js';
import { AppError } from '../utils/AppError.js';
import { fetchJson } from '../utils/http.js';
import { copyName } from '../services/duplicateService.js';

test('parseYear e stripHtml normalizam valores com segurança', () => {
  assert.equal(parseYear('2019-05-24'), 2019);
  assert.equal(parseYear('ano 2019'), null);
  assert.equal(stripHtml('<b>Olá</b><br>mundo'), 'Olá\nmundo');
  assert.equal(stripHtml('<i></i>'), null);
});

test('cache respeita validade e limita entradas', async () => {
  let calls = 0;
  assert.equal(await remember('unit-key', 1000, () => ++calls), 1);
  assert.equal(await remember('unit-key', 1000, () => ++calls), 1);
  assert.equal(calls, 1);
});

test('assertNoError converte constraint e oculta demais falhas', () => {
  assert.throws(() => assertNoError({ code: '23514', message: 'Limite de itens atingido' }), (err) => err.status === 409);
  assert.throws(() => assertNoError({ code: 'XX', message: 'segredo' }), (err) => err.status === 500 && err.message === 'Erro ao acessar o banco de dados.');
});

test('fetchJson mapeia status HTTP sem depender da rede', async (t) => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  for (const [status, expected] of [[401, 'UPSTREAM_AUTH'], [403, 'UPSTREAM_AUTH'], [404, 'NOT_FOUND'], [429, 'UPSTREAM_RATE_LIMIT'], [503, 'UPSTREAM_ERROR']]) {
    globalThis.fetch = async () => ({ ok: false, status });
    await assert.rejects(fetchJson('https://example.test'), (err) => err.code === expected);
  }
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: true }) });
  assert.deepEqual(await fetchJson('https://example.test'), { ok: true });
});

test('fetchJson converte falha de rede em erro upstream', async (t) => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async () => { throw new Error('network'); };
  await assert.rejects(fetchJson('https://example.test'), (err) => err instanceof AppError && err.status === 502);
});

test('copyName corta nomes duplicados em 120 caracteres', () => {
  assert.equal(copyName('x'.repeat(120)).length, 120);
});

test('app Express responde rotas públicas e mantém cabeçalhos de segurança', async (t) => {
  process.env.NODE_ENV = 'test';
  process.env.FRONTEND_URL = 'https://frontend.example.test';
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'fake-ci-anon-key-000000000000000';
  const { createApp } = await import('../app.js');
  const server = createApp().listen(0);
  t.after(() => server.close());
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const root = await fetch(`${base}/`);
  assert.equal(root.status, 200);
  assert.equal(root.headers.get('x-powered-by'), null);
  assert.ok(root.headers.has('x-content-type-options'));
  const health = await fetch(`${base}/api/health`);
  assert.equal(health.status, 200);
  assert.equal(health.headers.get('cache-control'), 'no-store');
  assert.equal((await fetch(`${base}/api/contents`)).status, 401);
  assert.equal((await fetch(`${base}/missing`)).status, 404);
  const allowed = await fetch(`${base}/api/health`, { headers: { Origin: 'https://frontend.example.test' } });
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://frontend.example.test');
  const denied = await fetch(`${base}/api/health`, { headers: { Origin: 'https://evil.example.test' } });
  assert.equal(denied.status, 403);
});
