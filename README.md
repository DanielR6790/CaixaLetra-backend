# Backend: CaixaLetra e quadro infinito

[![Backend CI](https://github.com/DanielR6790/Caixaletra-backend/actions/workflows/ci.yml/badge.svg)](https://github.com/DanielR6790/Caixaletra-backend/actions/workflows/ci.yml)

API REST (Node.js + Express) de uma plataforma com duas partes: um catálogo pessoal de
filmes, séries, animes e jogos (notas, reviews e listas) e um espaço de organização de
ideias com quadros infinitos.

- **Frontend:** https://github.com/DanielR6790/Caixaletra-frontend
- **Site publicado:** https://caixaletra.vercel.app/
- **API publicada:**https://caixaletra-backend.onrender.com/ (teste: `/api/health`)

> A API roda no plano gratuito do Render: depois de 15 minutos sem uso ela "dorme", e a
> primeira requisição leva cerca de 1 minuto.

## Tecnologias
Node.js 20+, Express, Supabase (PostgreSQL, Auth e Storage), Zod (validação), Helmet,
CORS e limite de requisições. Busca em APIs externas: Cinemeta (filmes e séries),
AniList (animes) e IGDB (jogos).

## Como funciona a segurança
- O login é feito no frontend com o Supabase Auth. Esta API valida o token em cada rota
  privada e acessa o banco **em nome do usuário**, então o RLS do banco protege os dados
  de cada pessoa.
- As chaves privadas (IGDB) ficam só nas variáveis de ambiente deste serviço.
- `database/hardening.sql` limita tamanhos e quantidades diretamente no banco.

## Rodar localmente
```bash
npm install
cp .env.example .env     # Windows: copy .env.example .env  (depois preencha)
npm run dev              # http://localhost:3001
```

## Banco de dados (Supabase)
Para uma instalação nova, execute no SQL Editor, nesta ordem: `database/schema.sql`,
`database/policies.sql`, `database/storage.sql`, `database/hardening.sql` e as migrations
`004_profile_settings.sql`, `005_lists_and_queue.sql`, `006_fix_list_items_row_limit.sql`,
`007_shared_boards.sql` e `008_rating_system.sql`. Os caminhos das migrations abaixo são relativos
a `backend/`.

O schema base já contém as alterações das migrations `001_lock_release_year.sql` e
`003_favorites.sql`; elas são necessárias apenas para atualizar instalações antigas que ainda não
tenham essas alterações.

`005_lists_and_queue.sql` foi reconstruída a partir do banco CaixaLetra conectado, onde consta como
aplicada. Ela cria as listas, a fila e as RPCs correspondentes. O arquivo `006` aplica o limite de
500 itens por lista. A `004` depende de `hardening.sql` para validar a cota do bucket de avatares.

Em um banco já existente, não rode `schema.sql` sobre o banco nem aplique migrations às cegas.
Confira primeiro o histórico e a estrutura atuais; aplique somente o que estiver faltando. Em
particular, o banco CaixaLetra conectado já registra `005_lists_and_queue` e
`fix_list_items_row_limit` como aplicadas.

## Variáveis de ambiente
Veja `.env.example`: `FRONTEND_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET` e `NODE_ENV`.

## Testes de segurança
`npm run check:security` usa duas contas de teste (variáveis `TEST_A_*` e `TEST_B_*`) e
confere que uma conta não acessa os dados da outra.

## Publicação (Render)
Build: `npm install` · Start: `npm start` · Health check: `/api/health`.
