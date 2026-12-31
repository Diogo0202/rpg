# Criação guiada de Mutantes & Malfeitores 3ª edição

Revisão de 28/12/2026. Sistema `mutantes-malfeitores`, rótulo `Mutantes & Malfeitores` em `values.sistema`.

## Fonte conferida

Módulo Básico (3ª edição, 2018). As páginas citadas são as do PDF, uma acima do número impresso. Os livros da 2ª edição ficam fora, porque as estatísticas são incompatíveis. O repositório guarda nomes curtos e números, sem frases do livro, arte ou personagens. O contrato completo está no [spec](superpowers/specs/2026-12-28-mutantes-malfeitores-design.md).

## Custos

O Nível de Poder (NP) inicial define o orçamento: `15 × np_inicial` pontos de poder (PP), 150 no NP 10 (p. 25).

| Característica | Custo | Página |
| --- | --- | --- |
| Habilidade | 2 PP por graduação | 25 |
| Defesa | 1 PP por graduação comprada | 25 |
| Perícia | 1 PP por 2 graduações | 25 |
| Vantagem | 1 PP, ou 1 PP por graduação | 25 e 78 |
| Poder | (custo do efeito + extras − falhas) × graduações, mais valores fixos | 25 e 90 |

Na criação, a soma precisa ser exatamente igual ao orçamento. A ficha exige pelo menos duas complicações (p. 25), e a primeira é o campo `motivacao`.

## Limites do NP (p. 26)

| Limite | Conta |
| --- | --- |
| Perícia | habilidade + aumento + graduação + outros ≤ NP + 10 |
| Esquiva e Resistência | soma ≤ 2 × NP |
| Aparar e Resistência | soma ≤ 2 × NP |
| Fortitude e Vontade | soma ≤ 2 × NP |
| Ataque com teste | bônus + efeito ≤ 2 × NP |
| Efeito sem teste de ataque | graduação ≤ NP |

## Poderes, vantagens e condições

Cada item de `vantagens` e `poderes` termina com o custo entre parênteses, como `Ataque Poderoso (1)` ou `Voo: Voo 5 (10)`. O texto tem até 300 caracteres e o custo vai de 1 a 99.

A calculadora de poderes (`shared/rules/mm-powers.ts`) trata custo fracionado abaixo de 1 PP por graduação, mínimo de 1 PP, Efeito Alternativo (1 PP estático ou 2 PP dinâmico) e Removível (1 ou 2 PP a menos a cada 5 PP). Perícia aumentada por poder custa 1 PP por 2 graduações.

O catálogo de vantagens (`shared/rules/mm-advantages-data.ts`) tem 74 entradas, das tabelas das páginas 79 e 80: 33 de Combate, 20 de Perícia, 6 de Sorte e 15 Gerais. Quatro têm graduação máxima fixa: Ataque Preciso (4), Atraente (2), Evasão (2) e Tontear (2).

O catálogo de condições (`shared/rules/mm-conditions.ts`) tem 15 básicas e 13 combinadas (p. 18 a 20). Cada uma tem animação em `shared/state-fx/catalog.ts`: Atordoado usa `reeling`, Cego usa `cego` e Paralisado usa `paralisado`; nas outras o id é o da condição. As condições marcadas em `condicoes` aparecem animadas na ficha, na web e no celular. O painel do grupo só mostra os campos que publica, então elas não aparecem ali. Galeria em `/dev/state-fx`.

## O que o servidor confere

Na criação, pela regra `linear_limits` (TypeScript, Python e SQL):

- `pp_orcamento`: gasto igual a `30 × np_inicial` em meios pontos, e `nivel_poder` igual a `np_inicial`.
- `np_pericias`, `np_defesas` e `np_ataques`: os limites da tabela acima.
- Item de coleção sem custo é recusado.

No avanço (`backend/app/domain/mm_progression.py`):

- gasto ≤ `15 × np_inicial + experiencia`, e `np_inicial` não muda;
- `15 × (nivel_poder − np_inicial)` ≤ `experiencia` (p. 205);
- os limites de NP são reavaliados quando muda um campo de compra ou de limite. Marcar dano ou condição não trava a ficha.

`experiencia` guarda o total de PP ganhos e nunca é descontada.

A mesma conferência existe em três lugares, com os casos de `shared/rules/mm-advance-cases.json`: a API (`mm_progression.py`), os editores (`mm-advance.ts`) e o banco (`20270112090000_mm_advance_guard.sql`). O gatilho alcança o PostgREST, o sync do celular e o ajuste de um campo, e devolve a mensagem da regra.

### Quem corrige fora da regra

Ninguém grava uma compra sem saldo, um nível sem os 15 pontos ou um valor acima do limite: dono, mestre e jogador passam pela mesma conferência. Uma ficha que já está fora da regra continua jogável e pode ser corrigida, porque só a piora é recusada.

- O mestre abre espaço somando pontos ganhos em `experiencia`. O jogador não aumenta esse campo.
- O nível de poder inicial não muda. Para trocá-lo, o mestre cria outra ficha.
- A ficha de M&M não troca de modelo, nem pelo mestre.
- Restaurar uma versão anterior não conta como avanço.
- A criação e a restauração de backup seguem as regras de criação, não estas. Só quem administra a campanha restaura um backup já avançado.

## Rolagens

`POST /api/v1/system-rolls/mutantes-malfeitores/check`, `/attack` e `/resistance`. Os campos de cada pedido estão no spec, e as respostas em `shared/rules/mm-types.ts`. O celular calcula com `shared/rules/mm-rolls.ts`, sem conexão, e os 56 casos de `mm-roll-vectors.json` comparam as duas versões.

- Acerto crítico soma 5 à CD do salvamento para qualquer efeito. O livro (p. 183) dá outras opções ao jogador, que o app não oferece.
- Capanga que falha sofre o pior grau, e contra crítico não tem salvamento.
- `staggered` marca o alvo já abatido: uma nova falha de 3 graus vale 4.
- Aflição devolve só o grau, porque as condições dependem do poder comprado.

## O que fica com o mestre

- O custo interno de cada poder: o servidor soma os valores gravados e não refaz a conta. A aprovação da ficha cobre esse ponto.
- O teto de Sorte, metade do NP arredondada para baixo (p. 87), que o catálogo não fixa como número.
- O total de ameaça de crítico por ataque de Crítico Aprimorado (p. 83).
- O crédito de pontos heroicos.

## Limites conhecidos

- A calculadora recusa item acima de 99 PP.
- `mm_progression.py` roda na API, e os editores da web e do celular repetem a conferência antes de salvar. Uma escrita direta no Supabase não passa por ela, como no SotDL.
- Fora desta versão: blocos de combate, regras de veículos e bases, kit de mapas, arquétipos prontos e conteúdo da 2ª edição.

## Licença

A página 2 do livro reserva "pontos heroicos" e "pontos de poder" como Identidade de Produto. O repositório é público e há anúncios previstos. O dono do projeto optou pelos termos do livro, com os rótulos concentrados em `shared/rules/mm-creation-data.ts` para facilitar uma troca. Confiança média; não é parecer jurídico.

## Verificação

Veja [a checklist](CHECKLIST_MM.md).
