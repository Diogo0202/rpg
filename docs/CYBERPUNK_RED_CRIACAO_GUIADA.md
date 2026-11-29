# Cyberpunk RED: criação guiada

Modelos `cyberpunk-red` (Pacote Completo) e `cyberpunk-red-streetrat` (Streetrat), versão 1. Os dados ficam em `frontend/lib/cpr-creation-data.ts`, com cópia byte a byte em `mobile/src/lib/`.

**Fonte.** Livro básico v1.22 da pasta do Drive do usuário. O conector do Drive só entrega o texto até a página 96 do PDF, então a conferência cobre a criação de personagem e para antes de equipamento, implantes (pp. 357-367) e veículos.

**Conferido no livro (v1.22):** 62 pontos de atributo (2 a 8), 86 de perícia (nível até 6, básicas a partir de 2), as 13 perícias básicas, as 7 perícias ×2, o atributo de cada perícia, o idioma da origem cultural em 4 de graça, as fórmulas de PV, Ferido Gravemente, Salvamento contra a Morte e Humanidade, papéis e habilidades no posto 4, as 10 linhas de atributos de cada papel no Streetrat (pp. 74-78) e os pacotes de perícias (pp. 87-88).

**Conferido pelos manuais da mesa** (Manual de Implantes e Manual de Veículos Customizados, revisados em 21/11/2026, que citam o livro): implantes das pp. 358-367 e chassis e upgrades de veículos das pp. 163-165 e 189-192.

**Ainda a conferir no livro:** dinheiro inicial (2.550eb), implantes e equipamento iniciais de cada papel, os implantes que os manuais não cobrem (moda, Gravador de Braindance, Reforço Olfativo, parte do áudio e do corpo) e a tabela da Moto do Nômade (pp. 161-162). Corrigir um número pede nova versão do modelo.

## Métodos

| Método | Atributos | Perícias | Implantes | Eurodólares |
|---|---|---|---|---|
| Pacote Completo | 62 pontos, cada um de 2 a 8 (`group_sum`) | 86 pontos, nível 0 a 6, básicas a partir de 2, perícias ×2 custam 2 por nível (`weighted_budget`) | Livres dentro de 2.550eb (`cyberware_picks`) | 2.550 |
| Streetrat | Linha rolada em 1d10 na tabela do papel (escolha `linha_atributos` do `select_grants`) | Pacote do livro: 13 básicas + 7 da profissão, 86 pontos ponderados | Os do papel, sem custo; orçamento próprio 0 | [falta detalhe real] |

Perícias ×2: Tiro Automático, Armas Pesadas, Artes Marciais, Pilotar Veículo Aéreo, Demolição, Eletrônica/Segurança, Paramédico. O idioma da origem cultural (`idioma_extra`) começa em 4, de graça, e fica fora dos 86 pontos. Ciência e Tocar Instrumento pedem especialidade; anote em Notas.

## Derivados

- PV = 10 + 5 × teto((COR + VON) / 2). Fórmula `10 + 5 * ((cor + von + 1) // 2)`.
- Ferido Gravemente na metade dos PV, arredondada para cima.
- Salvamento contra a Morte usa COR.
- Humanidade máxima = EMP × 10. A Humanidade da ficha é EMP × 10 menos a perda dos implantes; o wizard calcula e a regra `cyberware_picks` confere.
- EMP atual = Humanidade ÷ 10, arredondada para baixo.
- Pontos de Sorte: recurso `sorte` em modo trilha sobre `sorte_gasta`, até SOR.

## Papéis

Roqueiro (Impacto Carismático), Solo (Percepção de Combate), Netrunner (Interface), Tec (Criador), Medtec (Medicina), Mídia (Credibilidade), Executivo (Trabalho em Equipe), Policial (Reforço), Fixer (Operador), Nômade (Moto). Posto inicial 4.

## Implantes

O catálogo `CPR_CYBERWARE` tem nome, categoria, local de instalação (shopping, clínica, hospital), perda de Humanidade na criação (média do dado), dado, preço e, para opções, a fundação exigida. Fundações e espaços: Conector Neural 5, Soquete de Chipware 3, Ciberolho 3, Kit de Ciberaudição 3, Ciberbraço 4, Ciberperna 3, Suporte MultiÓptico 5, Matriz de Sensores 5. Visão Noturna/IV/UV, Lança-Granadas Retrátil e Escudo Retrátil ocupam 2 espaços. Conferir no livro: preços, perdas, locais e espaços de cada item.

Médias usadas: 1d6/2 = 2 (arredondado para baixo, como no Black Chrome), 1d6 = 3, 2d6 = 7, 4d6 = 14, 8d6 = 28.

Correções aplicadas pelo Manual de Implantes: Soquete de Chipware passa a PH 7 e não ocupa espaço do Conector Neural; os chips exigem o soquete e não ocupam espaço (`slot_cost: 0`); Chip de Perícia ×2 custa 1.000eb; Kerenzikov PH 14; Agente Interno PH 3 no shopping; Ciberperna 500eb e PH 7; Ciberdeck no Braço ocupa 3 espaços; Armas Retráteis ocupam 2; Escudo Retrátil 500eb e 3 espaços; Rasgadores PH 3; Escâner Técnico 500eb e PH 7; Estrutura Linear Beta PH 14; entrou a Blindagem Reforçada (1.000eb, PH 3). Locais de instalação corrigidos: Antiofuscamento, Chyron, Aprimoramento de Imagem, Virtualidade, Agente Interno, Anticorpos Aprimorados e Arranhadores no shopping; Radar/Sonar na clínica; Trama Cutânea no hospital.

A Humanidade máxima cai 2 por implante e 4 por borgware (os de PH 0 não contam). Isso só limita a terapia; o modelo mostra EMP × 10.

Confirmado pelo Guia de Implantes do Drive (páginas do livro): Lançador de Dardos ocupa os 3 espaços do olho (p. 360); Escâner Técnico ocupa 2 espaços do braço (p. 366); Aderência Subdérmica exige Conector Neural (p. 366); Estrutura Linear Sigma exige 1 Músculo Enxertado e Beta exige 2 (p. 367); Agente Interno exige Kit de Ciberaudição (p. 362). Antiofuscamento e Virtualidade exigem os dois olhos; o modelo ainda não confere pares.

**Implantes do papel** (`CPR_ROLE_CYBERWARE`): no Streetrat entram travados na ficha; no Pacote Completo aparecem como sugestão com botão de adicionar. Conferir no livro.

| Papel | Implantes |
|---|---|
| Roqueiro | Kit de Ciberaudição, Gravador de Áudio, Cabelo Tecnológico, Pele Química |
| Solo | Conector Neural, Sandevistan, Biomonitor |
| Netrunner | Conector Neural, Plugues de Interface, Tatuagem de Luz |
| Tec | Ciberolho, MicroÓptica, Ciberbraço, Mão-Ferramenta |
| Medtec | Biomonitor, Filtros Nasais, Ciberolho, MicroÓptica |
| Mídia | Kit de Ciberaudição, Gravador de Áudio, Ciberolho, MicroVídeo |
| Executivo | Biomonitor, Kit de Ciberaudição, Analisador de Estresse Vocal |
| Policial | Kit de Ciberaudição, Comunicador de Rádio, Ciberolho, Mira Telescópica |
| Fixer | Kit de Ciberaudição, Analisador de Estresse Vocal, Bolso Subdérmico |
| Nômade | Conector Neural, Plugues de Interface, Filtros Nasais |

**Implante criado na mesa.** O formulário "Criar implante" gera o item `Nome (PH 7, 500eb, categoria)` ou `Nome (PH 7, 500eb, categoria, requer Fundação)`. Categorias: moda, neural, optico, audio, interno, externo, membros, borgware. Na web, "Enviar ao compêndio" grava um verbete `item` com a etiqueta `implante` e a linha acima no campo custo; depois que o Mestre aprova, o implante aparece no catálogo do seletor para toda a campanha. Exemplo da campanha Vértice: `Remendo-19 (PH 7, 500eb, membros, requer Ciberbraço)`, com PH ainda [falta detalhe real].

## Veículos

O inventário já tem a categoria `vehicle`. O `inventory_schema` dos dois modelos acrescenta `cp_sdp`, `cp_sdp_max`, `cp_assentos`, `cp_vel_combate`, `cp_vel_narrativa`, `cp_custo_eb` e `cp_melhorias`; os campos só aparecem em itens de veículo. O preço vai em `cp_custo_eb` porque o custo em Recursos do inventário vai só até 10.

Na web, o painel "Veículos" lista o catálogo `CPR_VEHICLES`, os aprovados no compêndio (etiqueta `veiculo`, linha `Nome (tipo, SDP 50, 2 assentos, MOV 20, 160 km/h, 20000eb)`) e o formulário "Criar veículo" com melhorias. No mobile, o editor de inventário oferece partir de um veículo do livro ou preencher do zero.

O catálogo tem os 14 chassis do livro: Moto, Supermoto, Carro compacto, Carro de alto desempenho, Supercarro, Jet ski, Lancha, Iate cabinado, Iate, Girocóptero, Helicóptero, Aerodino AV-4, Superaerodino AV-9 e Aerozep. Iate cabinado, Iate e Aerozep cobram e acomodam por quarto; o catálogo mostra um quarto. As melhorias trazem o posto mínimo de Moto. O livro só dá a categoria de preço delas (Muito Caro no posto 1, Luxo nos outros); os eurodólares são a regra da casa do Manual de Veículos. O veículo da Moto do Nômade no posto 4 (`CPR_NOMAD_VEHICLE`, hoje o Carro compacto) segue a conferir.

## Regras novas

- `weighted_budget`: soma de valor × peso igual ao orçamento (`exact`) ou até ele.
- `cyberware_picks`: catálogo ou formato de criado, fundação e espaços, orçamento dos itens comprados (itens de pacote saem de graça uma vez) e Humanidade = `humanity_from` × `humanity_per_point` − perda. `suggested_field`/`suggested` são só dica do wizard.

As duas regras existem em `frontend/lib/sheet-template.ts`, `frontend/lib/cyberware.ts` (mobile igual), `backend/app/services/creation_rules.py` e `supabase/migrations/20261120120000_cyberware_picks.sql`.

## Loja de implantes, armas e armaduras (modelo versão 2)

A aba **Loja** da campanha (web) e a loja na ficha (mobile) servem o personagem já criado. A lógica fica em `frontend/lib/cpr-shop-data.ts`, com cópia byte a byte em `mobile/src/lib/`.

**Mapa do corpo.** Doze regiões: sistema neural, olho esquerdo e direito, audição, moda, braços, pernas, corpo interno, pele e corpo externo, borgware. Ao tocar numa região aparecem só os implantes que cabem nela (`availableForRegion`): a fundação primeiro (Ciberbraço, Ciberolho, Conector Neural, Kit de Ciberaudição, Ciberperna) e depois as opções, dentro dos espaços. Corpo interno e externo têm 7 espaços, como na ficha do RED. O local fica gravado no próprio item da lista `implantes` com o sufixo ` @ regiao` (por exemplo `Ciberbraço @ braco_esq`); a validação de criação ignora o sufixo.

**Humanidade no jogo.** Instalar pela loja rola o dado do implante no servidor (`POST /api/v1/system-rolls/cyberpunk-red/humanity-loss`; no mobile offline, rolagem local). Na criação continua o valor fixo. Remover não devolve Humanidade; a recuperação é por terapia.

**Bônus que somam sozinhos** (`CPR_IMPLANT_BONUSES`, `sheetBonuses`):
- COR: Músculo Enxertado soma 2 até 10; Estrutura Linear Sigma e Beta levam a 12 e 14. O campo `cor_implantes` guarda o ajuste, `cor_total = cor + cor_implantes` entra nos PV e no Salvamento contra a Morte.
- SP sob a pele: Trama Cutânea 7, Armadura Subdérmica 11 (vale o maior), em `sp_cabeca` e `sp_corpo`.
- Rolagens: efeitos com id `implante:` somados pela rolagem do Cyberpunk RED quando a perícia, o atributo ou a etiqueta marcada bate (Kerenzikov +2 Iniciativa, Sandevistan +3 Iniciativa ligado à mão, Aprimoramento de Imagem +2 em Percepção, Leitura Labial e Ocultar/Revelar, Mira Telescópica +1 em Tiro Mirado, TeleÓptica +1 a 51 m ou mais, Fixadores de Toxinas +2 em Resistir a Tortura/Drogas, Escâner Técnico +2 nas perícias técnicas). A mesma peça instalada duas vezes não acumula.
- Os demais implantes mostram uma nota de efeito (armas embutidas, sentidos, chips).

**Armas, munição e armaduras.** As armas, a tabela de qualidade (ruim, padrão, excelente), a munição e as armas exóticas vêm do Arsenal da pasta (livro pp. 340-349). As armaduras não estão no Arsenal nem nos manuais: Couro SP 4, Kevlar SP 7, Armorjack leve SP 11, Traje corporal SP 11, Armorjack médio SP 12 (−2), Armorjack pesado SP 13 (−2), Flak SP 15 (−4), Metalgear SP 18 (−4), com preços a conferir no livro. A compra entra no inventário com dano, ROF, pente, perícia e qualidade (ou SP e penalidade) em campos próprios, e desconta os eurodólares da ficha.

**Versão 2 do modelo.** Os dois modelos passam à versão 2 por causa dos campos `cor_implantes`, `cor_total`, `sp_cabeca`, `sp_corpo` e dos campos de armas e armaduras do inventário. Modelos v1 já aprovados não mudam; o Mestre aprova a v2 para usar a loja completa.
