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
Execute no SQL Editor, nesta ordem: `database/schema.sql`, `database/policies.sql`,
`database/storage.sql`, `database/hardening.sql`, `database/migrations/007_shared_boards.sql`
e `database/migrations/008_rating_system.sql`. A migration 007 habilita links públicos de
visualização dos quadros; a 008 adiciona a preferência de formato das avaliações. Execute-as também
em bancos já configurados para ativar o recurso.

## Variáveis de ambiente
Veja `.env.example`: `FRONTEND_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET` e `NODE_ENV`.

## Testes de segurança
`npm run check:security` usa duas contas de teste (variáveis `TEST_A_*` e `TEST_B_*`) e
confere que uma conta não acessa os dados da outra.

## Publicação (Render)
Build: `npm install` · Start: `npm start` · Health check: `/api/health`.
