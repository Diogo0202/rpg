# Checklist: Mutantes & Malfeitores 3ª edição no RPG-Atlas

Sistema `mutantes-malfeitores`. Fonte: Módulo Básico (3ª edição). Contrato em `docs/superpowers/specs/2026-12-28-mutantes-malfeitores-design.md`.

Marque `[x]` só depois de verificado (teste passando ou conferência no app).

## 0. Base
- [x] Spec gravado
- [x] Estado inicial das suítes registrado
- [x] `test:db` corrigido (`scripts/test-db.mjs`)

## 1. Regra `linear_limits`
- [x] TypeScript, Python e SQL comparados em 2.000 fichas geradas (1.405 com recusa), sem divergência; comparação avulsa, fora das suítes
- [x] pgTAP

## 2. Dados e starter
- [x] `shared/rules/mm-creation-data.ts` e starter
- [x] Ajuda por etapa, fixture e testes de criação
- [ ] Totais dos 15 exemplos do livro (p. 36 a 50): 5 são casos de teste (p. 36, 37, 38, 40 e 42)

## 3. Catálogos e calculadora
- [x] `shared/rules/mm-advantages-data.ts`: 74 vantagens conferidas nas tabelas e descrições
- [x] `shared/rules/mm-conditions.ts`: 28 condições (p. 18 a 20)
- [x] `frontend/tests/mm-catalogs.test.mjs` passando (6 testes)
- [x] `mm-catalogs.test.mjs` registrado em `test:domain`
- [x] Calculadora e editores na web e no mobile
- [x] Animação para cada uma das 28 condições, conferida em `/dev/state-fx`
- [x] Condição animada na tela da ficha, na web e no celular (`npm run test:atl-c:ui`)
- [ ] Animação na mesa: o painel do grupo só mostra selo de campo que o cartão publica, e `condicoes` fica fora. Decisão de produto pendente

## 4. Rolagens
- [x] Rotas `check`, `attack` e `resistance`, com as rotas na lista de 401 de `test_api.py`
- [x] Painéis na web e no mobile, com dados 3D

## 5. Avanço e conclusão
- [x] `backend/app/domain/mm_progression.py` e testes
- [x] `docs/MM_CRIACAO_GUIADA.md`, `README.md` e `STATUS_FUNCIONALIDADES.md`
- [x] `test:web`, `test:api`, `test:db`, `tsc` e build da web sem falhas
- [ ] `test:mobile` (1 falha), `test:mobile:ui` (5 falhas) e `build:mobile` (falta `_shell.html`): defeitos anteriores a este sistema
- [x] Rolagem de ponta a ponta com campanha e login reais, contra o Supabase local (`npm run test:atl-c:mm` e `test:atl-c:ui`)
- [x] Herói NP 10 criado em `/dev/sheet-wizard`, no desktop e em 390 px
- [ ] HawkScan (depende de `HAWK_API_KEY`)
