# Licença do conteúdo de Shadowlords

Isto registra as práticas do projeto. Não é parecer jurídico.

## Obra de origem

Shadowlords Mini System 3ª Edição, criado por Horos e Rossi (Horoscope Zine, youtube.com/@HoroscopeZine). Projeto gráfico de Horos, edição e revisão de Rossi, arte de Gustav Sokol (p. 2). Licença [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.pt_BR), publicado em outubro de 2023 (pp. 2 e 79).

A licença pede crédito, link para a licença e aviso de mudanças (BY), proíbe uso comercial (NC) e exige a mesma licença no material derivado (SA). O RPG-Atlas não fala em nome dos autores e não afirma ter o apoio deles.

## O que vem do manual

Nomes e números de atributos, habilidades, nomes de personagem, Ocupações, Origens, armas, armaduras, equipamento, feitiços, Maldições, criaturas, custos de XP e fórmulas. Os efeitos aparecem resumidos em palavras próprias, com a página.

Mudanças feitas: a ficha foi reorganizada em campos e fórmulas; Dádiva (+1) e Perdição (-1) são regra da casa; linhas com `source: "casa"` (equipamento expandido e Bênçãos) não são do manual.

O projeto não copia texto corrido, ilustrações, diagramação nem os PDFs do livro.

## Arquivos sob CC BY-NC-SA 4.0

| Arquivo | Conteúdo do manual |
| --- | --- |
| `shared/rules/shadowlords-creation-data.ts` | tabelas de criação e texto do crédito |
| `shared/rules/shadowlords-catalog.ts` | equipamento, feitiços e Maldições |
| `shared/rules/shadowlords-bestiary.ts` | criaturas |
| `backend/app/domain/shadowlords.py` | rolagens e tabela de Maldições |
| `backend/app/domain/combat_blocks.py` | nome, Defesa, Pontos de Vida, ataque, dano e página de criaturas do bestiário |

O documento `docs/REGRAS_BLOCOS_COMBATE_CONFERENCIA_20261229.md` repete a tabela de criaturas sob a mesma licença.

Trechos derivados, sob a mesma licença: as fórmulas de `shared/rules/shadowlords-derived.ts`, o bloco Shadowlords de `shared/rules/system-starters.ts`, as linhas de Shadowlords em `shared/rules/inventory-presets.ts`, a migração `supabase/migrations/20261228120000_shadowlords_experience.sql`, e a amostra `backend/tests/fixtures/shadowlords_starter.json`. O restante do código do RPG-Atlas não passa a ter essa licença por causa deles.

## Condições de uso no aplicativo

- A ficha de Shadowlords mostra autores, licença e link (`shared/rules/system-credits.ts`).
- Nenhum link de afiliado para o sistema (`frontend/lib/affiliate-links.ts`, coberto por `frontend/tests/monetization.test.mjs`).
- Nenhum anúncio em tela do sistema: fichas e rolagens ficam em `/app`, onde anúncios não são exibidos (`docs/MONETIZACAO.md`).
- Ponto aberto: `/marketplace` tem anúncio e lista modelos publicados por usuários. Um modelo de Shadowlords publicado ali apareceria na página. Bloquear a publicação ou retirar o anúncio antes de ativar o AdSense.
- O sistema não entra em plano pago nem em recurso cobrado.

## Autorização

A autorização escrita dos autores está **pendente**. Peça antes de publicar: o repositório é público e o projeto prevê anúncios e afiliados. Contato impresso no manual: HoroscopeZine3000@gmail.com. Resposta, data e alcance: [falta detalhe real].

## Como remover o sistema

1. Tirar `shadowlords` de `SYSTEM_STARTERS`, `STEP_HELP_BY_SYSTEM`, `CREATION_ROLLS_BY_SYSTEM`, `SYSTEM_CREDITS` e dos painéis (`grep -ri shadowlords` lista os pontos).
2. Apagar os arquivos da tabela acima, `shared/dice3d/shadowlords.ts`, as rotas, os testes e a amostra.
3. Criar uma migração nova que exclua as linhas `system_key = 'shadowlords'` de `experience_cost_rules` e `experience_trait_categories`. Não editar migração antiga.
4. Tratar modelos, fichas e publicações já salvos no banco: exportar para os donos e decidir a exclusão.
5. O histórico do Git continua com os dados. Removê-los exige reescrever o histórico, decisão do dono do repositório.
