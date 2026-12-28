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
- [ ] Números conferidos contra o manual (pp. 20-23, 36-39, 45-49, 57-61, 63)

## 2. Criação guiada
- [x] `shared/rules/creation-rolls.ts` e botões "Rolar" na web e no mobile
- [x] Assistente dos outros sistemas sem botões nem mudança de comportamento
- [x] Wizard em `/dev/sheet-wizard` no desktop e em 390 px, sem erros no console

## 3. Rolagens, PV e dados 3D
- [x] Rotas `/system-rolls/shadowlords`, `/spell` e `/oracle`, com 401 em `test_api.py`
- [x] Painel web e aba mobile; gasto de PV após falha e Maldição só na falha aceita
- [x] `shared/dice3d/shadowlords.ts` e resultado na bandeja
- [ ] Rolagem pelo painel da sessão conferida com login real

## 4. Experiência
- [x] Migração `20261228120000_shadowlords_experience.sql` e espelho em `experience-math.ts`
- [ ] Painéis de XP web e mobile com as cinco melhorias
- [ ] Migração aplicada ao banco de destino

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
- [ ] Gestor carregou o starter no editor de modelos e aprovou na campanha
- [ ] Commit final
