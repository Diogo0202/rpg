# O Um Anel: conferência dos números da ficha v2 e do rolador (ATL-06)

Conferência de 30/12/2026. Os números vêm de duas fontes, ambas traduções de fã, aceitas para O Um Anel pela decisão do Diogo de 29/12/2026 (registrada em `REGRAS_BLOCOS_COMBATE_CONFERENCIA_20261229.md`). Nenhuma edição oficial foi lida.

| Sigla | Fonte | Situação |
| --- | --- | --- |
| B21 | O Um Anel, 2ª edição, edição brasileira beta 2.1 | tradução não oficial; páginas impressas (página do arquivo menos 3). A leitura do Drive parou na página impressa 99 e o arquivo de 52 MB passa do limite de download |
| ESC | Escudo do Historiador, O Um Anel 2ª edição | resumo de fã sem editora identificada; a página citada é a que o próprio escudo atribui ao livro, que não foi lida |
| Não usada | Resumo de regras (Devir) | 1ª edição, com outras culturas e outra escala |

## Ficha v2

| Item | Valor no código | Valor no livro | Página | Fonte | Veredito |
| --- | --- | --- | --- | --- | --- |
| Faixa de Corpo, Coração e Astúcia | 2 a 7 | conjuntos culturais vão de 2 a 7 | 32-42 | B21 | confere |
| Soma dos atributos | 14 (15 para Patrulheiros na criação nova) | todos os conjuntos somam 14; Patrulheiro soma 1 à escolha | 32-42 | B21 | confere |
| TN | 20 menos o atributo | igual (18 é variante para campanha curta) | 18 | B21 | confere |
| Anões: Resistência, Esperança, Bloqueio | 22, 8, 10 | 22, 8, 10 | 32 | B21 | confere |
| Bardeses | 20, 8, 12 | 20, 8, 12 | 34 | B21 | confere |
| Elfos de Lindon | 20, 8, 12 | 20, 8, 12 | 36 | B21 | confere |
| Hobbits do Condado | 18, 10, 12 | 18, 10, 12 | 38 | B21 | confere |
| Homens de Bri | 20, 10, 10 | 20, 10, 10 | 40 | B21 | confere |
| Patrulheiros do Norte | 20, 6, 14 | 20, 6, 14 | 42 | B21 | confere |
| Máximos | atributo mais base; Bloqueio soma escudo | igual | 32-42, 69 | B21 | confere |
| Perícias | 18, em três colunas de seis | igual | 60-61 | B21 | confere |
| Nível de perícia | 0 a 6 | 1 a 6, e 0 é inábil | 17, 60 | B21 | confere |
| Favorecidas | até 3 | 1 da cultura mais 2 do Chamado na criação; a Virtude Maestria soma 2 depois | 32-44, 80 | B21 | confere como limite de criação. O limite de 3 não vale para herói evoluído, e o perfil v3 já não o impõe |
| Proficiências | Machados, Arcos, Lanças, Espadas, 0 a 6 | as quatro, mesma escala | 65, 17 | B21 | confere |
| Valor e Sabedoria | 1 a 6 | 1 a 6, começando em 1 | 51 | B21 | confere |
| Virtudes, Recompensas, traços, defeitos, equipamento | 12, 12, 4, 4 e 40 itens | o livro não fixa esses limites | | | limite do projeto |

Nenhum número do starter v2 divergiu, então o starter não mudou e nenhuma ficha existente é afetada. Os nomes de perícia da v2 (Presença, Encorajar, Percepção, Intuição, Canção, Conhecimento) diferem dos nomes da B21 (Fascínio, Indução, Vigilância, Discernimento, Música, História). Trocar rótulos quebraria `pericias_favorecidas` das fichas gravadas; ficam como estão.

## Estados e rolador

| Item | Código antes | Livro | Página | Fonte | Veredito |
| --- | --- | --- | --- | --- | --- |
| Dado de Feito | d12; 11 Olho vale 0; 12 Runa é sucesso | igual | 17 | B21 | confere |
| Dados de Sucesso | d6 por nível; 6 é ícone | igual | 18 | B21 | confere |
| Favorecida e desfavorecida | dois d12, fica o melhor ou o pior | igual | 20 | B21 | confere |
| As duas ao mesmo tempo | a API recusava o pedido | anulam-se e a jogada é normal | 20 | B21 | **divergia, corrigido** |
| Cansado | Resistência atual menor ou igual à Carga total; 1 a 3 valem 0 | igual | 22, 69 | B21 | confere |
| Miserável (Arrasado) | Sombra maior ou igual à Esperança atual; Olho é falha | igual | 22 | B21 | confere |
| Sombra na Esperança máxima | só marcava o estado | toda jogada fica desfavorecida | 20 | B21 | **divergia, corrigido** |
| Ferido | marca, sem mudar dados | igual; segundo ferimento leva a zero | 22 | B21 | confere |
| Resistência zero | inconsciente | igual | 69 | B21 | confere |
| Teste de Sombra: característica | Pavor usa Valor; Ganância e Feitiçaria usam Sabedoria | igual | 17; 137-138 | B21; ESC | confere |
| Teste de Sombra: TN | informado pela mesa | NA de Coração (Valor) ou de Astúcia (Sabedoria), ajustado pela fonte | 78 | B21 | a mesa informa; o painel não preenche sozinho |
| Teste de Sombra: efeito do sucesso | evita todos os pontos | "reduz ou cancela" | 137 | ESC | **pendente**: a quantidade reduzida não está em fonte lida; não mudou |
| Evento de jornada: tipo e Fadiga | Olho 3; 1, 2-3 e 4-7: 2; 8-9, 10: 1; Runa 0 | igual | 112 | ESC | confere |
| Resultado 1 (Desespero) | +2 Sombra no alvo | +1 Sombra (Pavor) em toda a Companhia | 112 | ESC | **divergia, corrigido** |
| Resultados 2-3 | +1 Sombra | +1 Sombra (Pavor) no alvo | 112 | ESC | texto completado |
| Runa (Visão alegre) | +1 Esperança | cada membro recupera 1 | 112 | ESC | texto completado |
| Alvo do evento (d6) | 1-2 Guia, 3 Batedor, 4 Caçador, 5-6 Vigia | 1-2 Batedores, 3-4 Vigias, 5-6 Caçadores | 112 | ESC | **divergia, corrigido** |
| Região favorece o dado de Feito | Fronteira favorecido, Sombria desfavorecido | não encontrado | | | **pendente** |
| Perícia do teste de marcha do Guia | não automatizado | Viagem | 110 | ESC | fora do rolador |

## Fora do escopo

Gasto de Esperança para somar 1 dado (p. 20), Inspiração e Virtudes condicionais continuam com a mesa.
