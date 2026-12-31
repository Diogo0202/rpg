# Checklist: Shadowlords no RPG-Atlas

Sistema `shadowlords`. Contrato: `docs/superpowers/plans/2026-12-28-shadowlords.md`. Só nomes, números e efeitos curtos; nada de texto do livro.

Marque `[x]` só depois de verificado (teste passando ou conferência no app).

## 0. Preparação e licença
- [x] `npm run test:db` sobe (`scripts/test-db.mjs` com `owner_id text`)
- [ ] Autorização escrita dos autores (Horos e Rossi) antes de publicar
- [ ] `docs/LICENCA_SHADOWLORDS.md` conferido; nenhum PDF ou arte do livro no repositório

## 1. Dados e modelo
- [x] `shared/rules/shadowlords-creation-data.ts`: 6 atributos, 36 habilidades, 36 nomes, 18 Ocupações, 18 Origens
- [x] `shared/rules/system-starters.ts`: campos, limites, `creation_rules`, recurso PV
- [x] `shared/rules/step-help.ts` e `scripts/package-mobile-source.mjs`
- [x] Números conferidos em 29/12/2026 contra o texto do manual no Drive (pp. 20-23, 36-39, 45-49, 57-61, 63 e também pp. 53-56), pela numeração impressa. O arquivo passa do limite de download, então a diagramação das tabelas não foi vista
- [ ] Regras sem frase expressa no manual, para a mesa confirmar: empate vence (deduzido do exemplo da p. 39), morte com 0 PV, Origem sem repetir a Ocupação (regra da casa)

## 2. Criação guiada
- [x] `shared/rules/creation-rolls.ts` e botões "Rolar" na web e no mobile
- [x] Assistente dos outros sistemas sem botões nem mudança de comportamento
- [x] Wizard em `/dev/sheet-wizard` no desktop e em 390 px, sem erros no console

## 3. Rolagens, PV e dados 3D
- [x] Rotas `/system-rolls/shadowlords`, `/spell` e `/oracle`, com 401 em `test_api.py`
- [x] Painel web e aba mobile; gasto de PV após falha e Maldição só na falha aceita
- [x] `shared/dice3d/shadowlords.ts` e resultado na bandeja
- [x] Teste, ataque, feitiço (Maldição e compra com PV) e oráculo em "Outros roladores" com login real no Supabase local, com PV, eventos e crônica relidos (29/12/2026)
- [x] Ficha sem o campo `sistema` (caso do assistente de criação) reconhecida pelo painel web

## 4. Experiência
- [x] Migração `20261228120000_shadowlords_experience.sql` e espelho em `experience-math.ts`
- [ ] Painéis de XP web e mobile com as cinco melhorias (web: as cinco compras feitas pela API local e a lista vista na tela; mobile não visto)
- [x] Migração aplicada ao banco de destino (informado pelo revisor, não conferido nesta frente)

## 5. Mesa e conteúdo
- [x] Catálogo de armas, armaduras, equipamento, feitiços e Maldições com página e origem (`manual` ou `casa`)
- [x] Bestiário, blocos de combate e kit medieval de mapas
- [x] Crédito e licença na ficha (web e mobile)
- [ ] Sistema fora dos links de afiliado e das páginas com anúncio, inclusive modelos publicados no marketplace

## 6. Testes
- [x] Fixture `backend/tests/fixtures/shadowlords_starter.json` + teste de igualdade web
- [x] `frontend/tests/shadowlords-creation.test.mjs` registrado em `test:domain`
- [x] `backend/tests/test_shadowlords_creation.py` e `test_shadowlords_rolls.py`
- [x] `supabase/tests/rpg_shadowlords_*.test.sql`
- [ ] `test:web`, `test:api`, `test:db` e `tsc` passam. `test:mobile` (1 falha) e `test:mobile:ui` (5 falhas) têm só falhas anteriores ao sistema
- [ ] HawkScan após as mudanças de rotas e gravação (sem `HAWK_API_KEY` no ambiente)

## 7. Conclusão
- [x] Gestor carregou o starter no editor de modelos e salvou como aprovado na campanha (Supabase local)
- [ ] Criação completa pelo assistente até gravar: o retrato é obrigatório e o Storage local estava parado, a ficha foi gravada pela API
- [ ] Commit final
