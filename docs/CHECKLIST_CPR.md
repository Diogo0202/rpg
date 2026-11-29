# Checklist: Cyberpunk RED

Marcado só o que foi verificado em 2026-11-20.

## Dados e modelos
- [x] `frontend/lib/cpr-creation-data.ts` e cópia em `mobile/src/lib/` (teste de igualdade em `frontend/tests/cpr-creation.test.mjs`)
- [x] `frontend/lib/system-starters.ts` e `mobile/src/lib/system-starters.ts`: `cyberpunk-red` e `cyberpunk-red-streetrat` (templates iguais no teste; os arquivos diferem só no caminho do import V20 de outra sessão)
- [x] `step-help.ts` web e mobile
- [x] `scripts/package-mobile-source.mjs`
- [x] `sheet-creation-wizard-fixture.tsx`
- [x] Criação conferida no livro v1.22 (pontos, perícias, derivados, tabelas e pacotes do Streetrat)
- [x] Catálogo de implantes e veículos conferidos pelos manuais da mesa (21/11/2026)
- [ ] Dinheiro inicial, implantes e equipamento por papel, implantes fora dos manuais e tabela da Moto (o conector do Drive para na p. 96 do PDF)

## Regras novas (`weighted_budget`, `cyberware_picks`)
- [x] `frontend/lib/sheet-template.ts` + `frontend/lib/cyberware.ts` (mobile igual)
- [x] `backend/app/services/creation_rules.py` e referências em `backend/app/models.py`
- [x] `supabase/migrations/20261120120000_cyberware_picks.sql` + `supabase/tests/rpg_cpr_cyberware.test.sql`
- [x] Checagem offline do mobile em `mobile/src/lib/creation-grants.ts`

## Telas
- [x] Seletor de implantes na web (`cyberware-picker.tsx`) e no mobile (`CyberwarePicker.tsx`); Humanidade calculada
- [x] Contadores de soma e de orçamento ponderado no wizard web e mobile
- [x] Veículos: painel web (`cpr-vehicles-panel.tsx`) e editor de inventário mobile
- [x] Envio de implante e veículo ao compêndio (só web; o mobile não tem compêndio)
- [x] Moto do Nômade colocada no inventário ao concluir a ficha (`cprStartingInventory`, web em `sheet-builder.tsx`, mobile em `fichas.nova.tsx`)
- [x] Testes de tela do mobile: `CyberwarePicker.test.tsx` e caso de veículo em `InventoryEditor.test.tsx`
- [ ] Wizard conferido no navegador em `/dev/sheet-wizard` (desktop e 390 px)

## Loja (modelo v2)
- [x] Lógica comum `cpr-shop-data.ts` (web e mobile iguais) e testes em `frontend/tests/cpr-shop.test.mjs`
- [x] Rolagem de Humanidade no servidor (`/cyberpunk-red/humanity-loss`) e Salvamento contra a Morte até COR 14
- [x] Loja no mobile conferida no navegador (instalar Ciberbraço, opções liberadas, Humanidade rolada)
- [ ] Loja da web conferida no navegador com uma campanha real (precisa de login no Supabase)
- [x] Bônus de implantes na aba de dados do mobile: a aba Cyberpunk RED lista fichas CPR conectadas, preenche STAT, perícia e COR (com implantes) e soma os efeitos ativos ao modificador (`cprSheetEffects`, teste em `DicePanel.test.tsx`)
- [ ] Números das armaduras conferidos no livro

## Rolagem
- [x] 1d10 + atributo + perícia com 10 explosivo e 1 implosivo; Salvamento contra a Morte (backend, web, 3D e mobile; rotas na lista 401 de `test_api.py`)

## Registros
- [x] Estante (`shared/grimoire-shelf.ts`, capa de couro sem ilustração), mapas (`saved-maps-panel.tsx`, `map-editor.tsx`, kit moderno), `affiliate-links.ts`
- [x] Fixtures `backend/tests/fixtures/cpr_starter.json` e `cpr_streetrat_starter.json`, `backend/tests/test_cpr_creation.py`
- [x] Ilustração `/covers/cyberpunk-red.webp` (480×720, web e mobile; Streetrat usa a mesma)
- [ ] Modelo aprovado numa campanha
