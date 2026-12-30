# Criação guiada de Shadowlords

Revisão de 28/12/2026. Sistema `shadowlords`, Shadowlords Mini System 3ª Edição. Estado: em processo (ver `docs/CHECKLIST_SHADOWLORDS.md`).

## Fonte e licença

Manual de regras de Horos e Rossi (Horoscope Zine, outubro de 2023), CC BY-NC-SA 4.0. As páginas citadas são as do PDF. O repositório guarda nomes, números e efeitos curtos em palavras próprias; nenhum texto ou arte do livro foi copiado. Detalhes em `docs/LICENCA_SHADOWLORDS.md`.

## Núcleo

| Regra | Valor | Página |
| --- | --- | --- |
| Atributos | Força, Agilidade, Saúde, Inteligência, Sabedoria e Personalidade: 3d6 cada; 8 ou menos vira 9 | 20–21 |
| Modificador | até 12: 0; 13 a 15: +1; 16 a 18: +2 | 20–21 |
| Pontos de Vida | 1d6 + 6 + soma dos modificadores | 22 |
| Defesa | 10 + modificador de Agilidade + proteção | 23 |
| Teste | 3d6 + modificador contra 13 (dificuldades de 13 a 18) | 36–37 |
| Habilidade apropriada | +1 | 48 |
| Gasto de PV após a rolagem | 1 PV por +1 | 39 |
| Feitiço | paga PV antes; 3d6 + modificador contra 13; falha gera Maldição (d66) | 57–61 |

## Ficha

| Etapa | Campos |
| --- | --- |
| Identidade | `nome`, `conceito` |
| Atributos | seis atributos de 9 a 18 na criação; `mod_X = X // 13 + X // 16 + mod_xp_X + maldicao_X` |
| Habilidades | `ocupacao`, `origem`, `origem_hab_1` a `origem_hab_3`, `habilidades` |
| Características | `armas`, `armadura_bonus`, `escudo_bonus`, `equipamento`, `feiticos`, `bencaos` (até 3), `moedas` |
| Recursos | `pv_dado`, `pv_xp`, `pv_max`, `pv_perdidos`, `pv_atual`, `defesa_xp`, `defesa`, `mod_xp_X`, `maldicao_X`, `experiencia` |
| História | `historia`, `notas` |

- `pv_max = pv_dado + pv_xp + soma dos modificadores`
- `pv_atual = pv_max - pv_perdidos`
- `defesa = 10 + mod_agilidade + armadura_bonus + escudo_bonus + defesa_xp`

PV é um recurso `track` sobre `pv_perdidos`: valor positivo é dano ou gasto, negativo é cura. `pv_atual` igual ou menor que 0 é morte.

## Assistente

- A Ocupação (18 opções, p. 46) concede a arma e duas habilidades.
- A Origem (18 opções, p. 47) concede 1 habilidade, mais o modificador de Sabedoria, sem repetir as da Ocupação (regra da casa). "Nenhuma" preenche as vagas que sobram.
- Os botões "Rolar" cobrem nome, atributos, Ocupação, Origem, moedas e PV (`shared/rules/creation-rolls.ts`). A digitação manual continua.
- O servidor valida limites, sem comprovar que o valor salvo saiu do dado.

## Rolagens

| Rota em `/api/v1/system-rolls` | Função |
| --- | --- |
| `/shadowlords` | Teste ou ataque, com dano opcional (mínimo 1) |
| `/shadowlords/spell` | Teste de Feitiçaria; em falha, devolve a Maldição |
| `/shadowlords/oracle` | Oráculo solo (`yes_no`) e Regra de Ouro (`golden`) |

Após uma falha, a tela informa quantos PV faltam para virar o teste. No feitiço, gastar PV anula a Maldição.

## Experiência (p. 63)

| Melhoria | XP |
| --- | --- |
| +1 PV | 1 |
| +1 habilidade | 2 |
| +1 Defesa | 3 |
| +1 atributo | 4 |
| +1 modificador | 5 |

Os custos estão na migração `20261228120000_shadowlords_experience.sql`. Com atributo 12 ou 15, o +1 de atributo (4 XP) já sobe o modificador e sai mais barato que a compra direta.

## Decisões da casa

- Dádiva vale +1 e Perdição -1, somadas. O manual não define os termos.
- O PV máximo acompanha o modificador, inclusive após XP ou Maldição.
- A Origem não repete as habilidades da Ocupação. O manual (pp. 46-48) não diz isso.
- A personagem morre com PV 0 ou menor. O trecho conferido não traz o limiar em frase expressa.

## Material complementar

Itens com `source: "casa"` no catálogo (equipamento expandido e Bênçãos) não são do manual. Os eventos aleatórios derivados de Trench Crusade ficaram fora do repositório. O Guia de Aventuras citado nos documentos da casa não foi enviado.

## Aplicação por campanha

O gestor carrega "Shadowlords" no editor de modelos, salva e aprova. Mudanças futuras no starter não alteram modelos já aprovados no Supabase; publique uma nova versão. A migração de XP consta como aplicada no banco de destino.

## Verificação

Veja `docs/CHECKLIST_SHADOWLORDS.md`.
