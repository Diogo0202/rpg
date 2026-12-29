# Conferência de regras V5

Data: 2026-11-13

## Fonte consultada

Livro Básico de Vampiro: A Máscara, PDF local `v5.pdf`, texto extraído em `v5.txt` no diretório temporário `rpg-sources-20261112`. A paginação abaixo indica primeiro a página impressa, depois a posição física no PDF. As páginas foram cotejadas visualmente no PDF local.

## Regras confirmadas

- **Disciplinas iniciais, p. 136 (PDF 138):** vampiros de clã escolhem duas Disciplinas do clã, com dois pontos em uma e um na outra. Caitiff escolhem duas quaisquer com a mesma divisão. Sangues-Ralos não recebem Disciplina intrínseca.
- **Potência de Sangue e geração, p. 137 (PDF 139):** o resumo de criação informa Potência 0 para Sangues-Ralos de 14ª a 16ª geração e Potência 1 para as gerações 12ª e 13ª. Isso confirma as faixas usadas para Sangues-Ralos e neófitos. A faixa padrão dos demais clãs, 10ª a 13ª, permanece uma configuração do starter e pede revisão de mesa.
- **Vantagens e Defeitos, p. 136 (PDF 138):** criação distribui sete pontos em Vantagens e adquire dois pontos em Defeitos, além do que venha do tipo de Predador. Sangues-Ralos têm a exigência adicional de uma a três Qualidades e a mesma quantidade de Defeitos próprios.
- **Bônus de Predador, p. 136 (PDF 138):** o resumo manda escolher uma especialização listada, adicionar um ponto a uma Disciplina listada e incluir as Vantagens e Defeitos listados.

## Relação com o código

O starter V5 v2 oferece pares distintos em opções combinadas, com os pontos 2+1 aplicados à opção selecionada. Caitiff recebe opções de todas as Disciplinas exceto Alquimia do Sangue-Ralo. Sangue-Ralo não recebe escolha intrínseca. O ponto do Predador segue como concessão separada e pode se somar à Disciplina inicial.

As fichas e os modelos legados não são reescritos automaticamente. O fixture V1 e o teste da regra anterior preservam a concessão de um ponto em cada uma das três Disciplinas do clã para conferência de compatibilidade.

## Itens ainda pendentes

- O catálogo completo de Vantagens e Defeitos, nomes, custos e limites não foi cotejado item por item com o livro. O catálogo atual segue em revisão.
- Os nomes, pontos, especializações e defeitos de cada tipo de Predador ainda pedem conferência individual. A página 136 confirma a estrutura do bônus, não todos os valores cadastrados.
- A lista completa das três Disciplinas de cada clã e as opções de clãs adicionais não foram auditadas integralmente nesta conferência.
- A faixa inicial padrão de geração para os demais clãs depende da decisão da mesa. A fonte consultada nesta rodada confirma as faixas de Sangue-Ralo e neófitos acima, não uma restrição universal para todas as crônicas.

Não foi copiada prosa de regra para o repositório. As descrições acima resumem escolhas e números mecânicos para registrar a base da implementação.

## Benefícios de criação: lista fechada (FIC-15, 29/12/2026)

A criação passou a tirar 1 de Humanidade das fichas de 10ª e 11ª geração (ancillae). O modelo base V5 foi para a versão 3; modelos já salvos mantêm as regras antigas.

Fonte lida nesta data: Vampiro: A Máscara, Guia Suplementar (Companion), tradução Galápagos, 1ª impressão de julho de 2021, PDF de 68 páginas no Drive do dono do projeto. A página 66, "Sumário da Criação de Personagem", foi lida no texto e na imagem. O livro básico V5 não foi localizado no Drive, então as páginas dele citadas acima valem como registro da conferência anterior e não foram relidas.

### Feito

| Benefício | Página (Companion) |
| --- | --- |
| Atributos 4/3/3/3/2/2/2/2/1, Vitalidade Vigor + 3, Força de Vontade Autocontrole + Determinação | 66 |
| Três distribuições de Habilidades e especializações gratuitas | 66 |
| Duas Disciplinas do clã com 2 e 1 pontos; Caitiff escolhe duas quaisquer; Sangue-Ralo não recebe | 66 |
| Predador: uma especialização, um ponto de Disciplina e as Vantagens e Defeitos do tipo (estrutura) | 66 |
| 7 pontos de Vantagens e 2 de Defeitos, fora os do Predador | 66 |
| Humanidade 7, com 1 a menos para ancillae | 66 |
| Potência de Sangue 0, 1 ou 2 pela geração | 66 |
| Disciplinas de Ravnos (pp. 8-9), Salubri (p. 14) e Tzimisce (p. 18, "Proteanismo" é a Metamorfose do modelo) | 8, 9, 14, 18 |

O banco recusa salvar o modelo base V5 (versões 2 e 3): o par Caitiff tem 110 opções e `private.validate_sheet_template_dependencies` aceita 100. A API aceita 128. Enquanto a migration não subir o limite, esses benefícios não chegam a um modelo aprovado.

### Falta

| Benefício | Página | Motivo |
| --- | --- | --- |
| Ancillae: +2 pontos de Vantagens e +2 de Defeitos | 66 | `collection_points` não varia por geração; pede SQL |
| Sangue-Ralo: de uma a três Qualidades e o mesmo número de Defeitos | 66 | não há regra de contagem; pede SQL |
| 15 pontos de experiência para neófitos e 35 para ancillae | 66 | a 12ª e a 13ª geração servem a criança e a neófito, e a geração não decide; o narrador concede |
| Pelo menos uma Convicção com Pilar | 66 | a ficha aceita zero pares |

### Pendente por falta de página lida

- Especializações, Disciplinas, Humanidade, Potência de Sangue, Vantagens e Defeitos de cada tipo de Predador (o Companion remete à p. 175 do livro básico).
- Disciplinas dos demais clãs.
- Nomes e custos do catálogo de Vantagens e Defeitos.
- Nomes e níveis de poderes e rituais, checagens de Rouse, paradas e durações.
- Recusa do Predador Sanguessuga para Sangue-Ralo.

### Fora do escopo

- Criação de mortais e carniçais.
- Errata opcional do Companion (Surto de Sangue e Gravidade da Perdição).
- Gasto de experiência depois da criação, tratado na progressão.
