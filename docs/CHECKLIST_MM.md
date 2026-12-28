# Checklist: Mutantes & Malfeitores 3ª edição no RPG-Atlas

Sistema `mutantes-malfeitores`. Fonte: Módulo Básico (3ª edição). Contrato em `docs/superpowers/specs/2026-12-28-mutantes-malfeitores-design.md`.

Marque `[x]` só depois de verificado (teste passando ou conferência no app).

## 0. Base
- [x] Spec gravado
- [ ] Estado inicial das suítes registrado
- [ ] `test:db` corrigido (`scripts/test-db.mjs`)

## 1. Regra `linear_limits`
- [ ] TypeScript, Python e SQL com os mesmos casos
- [ ] pgTAP

## 2. Dados e starter
- [ ] `shared/rules/mm-creation-data.ts` e starter
- [ ] Ajuda por etapa, fixture e testes de criação
- [ ] Totais dos 15 exemplos do livro (p. 36 a 50) conferidos

## 3. Catálogos e calculadora
- [x] `shared/rules/mm-advantages-data.ts`: 74 vantagens conferidas nas tabelas e descrições
- [x] `shared/rules/mm-conditions.ts`: 28 condições (p. 18 a 20)
- [x] `frontend/tests/mm-catalogs.test.mjs` passando (6 testes)
- [ ] `mm-catalogs.test.mjs` registrado em `test:domain`
- [ ] Calculadora e editores na web e no mobile
- [ ] Animações dos ids em `MM_FX_PENDING`

## 4. Rolagens
- [ ] Rotas `check`, `attack` e `resistance`, com as rotas na lista de 401 de `test_api.py`
- [ ] Painéis na web e no mobile, com dados 3D

## 5. Avanço e conclusão
- [ ] `backend/app/domain/mm_progression.py` e testes
- [x] `docs/MM_CRIACAO_GUIADA.md`, `README.md` e `STATUS_FUNCIONALIDADES.md`
- [ ] `test:web`, `test:api`, `test:db`, `test:mobile`, `test:mobile:ui` e `tsc` web e mobile
- [ ] Herói NP 10 criado em `/dev/sheet-wizard`, no desktop e em 390 px
- [ ] HawkScan (depende de `HAWK_API_KEY`)
