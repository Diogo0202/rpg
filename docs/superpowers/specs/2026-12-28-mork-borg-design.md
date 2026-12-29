# MÖRK BORG no RPG-Atlas: desenho

Data: 28/12/2026. Situação: jogável na `main` pelo caminho B, escolhido em 29/12/2026. O pacote no motor agnóstico (A) fica para quando o motor chegar ao repositório.

Páginas citadas são as impressas no livro (no PDF, some 4). Decisões marcadas com **[nossa]** interpretam o livro ou preenchem um silêncio dele.

## 1. Objetivo

Um grupo cria personagens de MÖRK BORG, joga um combate completo e evolui a ficha dentro do RPG-Atlas, na web e no celular. O sistema entra como pacote de regras (Rules Package v1), sem tabela, RPC ou tela própria.

Há um segundo ganho: este é o primeiro sistema que nasce no formato novo, sem código legado para copiar. O que o contrato v1 não souber expressar aparece aqui.

**Fora da primeira versão:** bestiário, geradores de aventura e masmorra, tabelas de traços e corpos, efeitos automáticos dos 20 poderes e das catástrofes arcanas.

**Seria fracasso:** abrir exceção para MÖRK BORG dentro do motor, publicar texto ou arte do livro, ou obrigar a mesa a seguir a automação quando o mestre decidir outra coisa.

## 2. Caminhos considerados

| Caminho | A favor | Contra |
|---|---|---|
| **A. Pacote no motor (escolhido)** | Uma base só; testa o contrato v1 | Depende do envio do motor; jogável só com as telas dele |
| B. Starter na `main` | Jogável antes | Cerca de 20 arquivos por sistema e conversão posterior |
| C. Só dados e testes agora | Não depende do motor | Nada jogável |

A etapa 1 abaixo é a parte de C que serve ao caminho A.

## 3. Ficha

| Campo | Faixa | Observação |
|---|---|---|
| `agilidade`, `presenca`, `forca`, `resistencia` | −3 a +6 | Só o modificador fica na ficha (p. 26). Criação limita a +3. |
| `classe` | 6 classes ou vazio | Classe é opcional (p. 19) |
| `pv_max` | mínimo 1 | |
| `pv_atual` | aceita negativo | 0 é Caído; negativo é morte (p. 28) |
| `pressagios` | 0 ou mais | Recarrega com o dado da classe |
| `poderes_restantes` | 0 ou mais | Refeito a cada amanhecer |
| `armadura_original`, `armadura_atual` | 0 a 3 | Dois campos, ver abaixo |
| `escudo` | sim ou não | |
| `prata` | 0 ou mais | |
| `infeccionado`, `sem_comida`, `zonzo` | sim ou não | Mudam descanso e poderes |
| `pergaminhos`, `especialidades` | coleções | Nome e página, sem o texto do efeito |
| inventário | linhas | Nome, quantidade, dado de dano, mãos, tipo de ataque |

**Por que dois graus de armadura.** O dano pode baixar a proteção, mas a penalidade de CD continua (p. 29), e o reparo nunca passa do grau original (p. 25). Com um campo só, as duas regras se perdem. A redução de dano lê `armadura_atual`; a penalidade lê `armadura_original`. Em 0, a armadura está arruinada e não tem conserto. **[nossa]** Ao retirá-la, a penalidade acaba.

**Carga.** O limite é Força + 8, e o máximo absoluto é o dobro (p. 27). **[nossa]** Cada unidade no inventário conta 1. Um maço de flechas ou virotes também conta 1.

## 4. Criação

O livro sorteia tudo. O assistente segue a ordem abaixo e guarda cada rolagem no histórico. O jogador pode rolar os dados na mesa e digitar o resultado; o evento registra que o valor foi informado.

1. Escolher uma classe, sorteá-la em d6 ou ficar sem classe.
2. Rolar habilidades e converter pela tabela.
3. Rolar PV: Resistência + dado da classe, nunca abaixo de 1.
4. Rolar prata, comida e as três tabelas de equipamento (d6, d12, d12).
5. Rolar arma e armadura.
6. Rolar especialidade, origem e presságios.
7. Dar um nome, se quiser.

| 3d6 | 1 a 4 | 5 a 6 | 7 a 8 | 9 a 12 | 13 a 14 | 15 a 16 | 17 a 20 |
|---|---|---|---|---|---|---|---|
| Valor | −3 | −2 | −1 | 0 | +1 | +2 | +3 |

| Classe (página) | Ajuste na rolagem | PV | Prata | Presságios | Arma | Armadura |
|---|---|---|---|---|---|---|
| Sem classe (19, 26, 38) | 4d6 sem o menor em duas habilidades | d8 | 2d6×10 | d2 | d10 | d4 |
| Desertor Feroz (46) | Força +2; Agilidade e Presença −1 | d10 | 2d6×10 | d2 | d10 **[nossa]** | d4 **[nossa]** |
| Escória da Sarjeta (48) | Força −2 | d6 | 1d6×10 | d2 | d6 | d2 |
| Eremita Esotérico (50) | Presença +2; Força −2 | d4 | 1d6×10 | d4 | d4 | d2 |
| Realeza Arruinada (53) | nenhum | d6 | 4d6×10 | d2 | d8 | d4, rerrola pesada |
| Sacerdote Herege (55) | Presença +2; Força −2 | d8 | 3d6×10 | d4 | d8 | d4 **[nossa]** |
| Herbalista Obscuro (56) | Resistência +2; Força −2 | d6 | 2d6×10 | d2 | d6 | d2 |

Quem começa com pergaminho rola arma em d6 e armadura em d2 (p. 20 e 24). **[nossa]** Se a classe já manda um dado menor, vale o menor. O Desertor é analfabeto e rerrola o pergaminho (p. 47). A Realeza recebe duas especialidades. O Eremita ganha um pergaminho extra. O Sacerdote recebe o crucifixo além da especialidade sorteada **[nossa]**.

## 5. Testes e combate

Teste: d20 + habilidade, sucesso ao igualar ou superar a CD. A CD padrão é 12. Só o jogador rola ataque e defesa (p. 29).

| Modificador de CD | Força | Agilidade comum | Defesa | Presença |
|---|---|---|---|---|
| Acima da carga | +2 | +2 | +2 | |
| Armadura média | | +2 | +2 | |
| Armadura pesada | | +4 | +2 | |
| Desertor | | +2 | 0 | |
| Escória | | −2 | −2 | −2 |
| Presságio gasto | −4 | −4 | −4 | −4 |

Os modificadores se somam **[nossa]**. Antes de rolar, a tela mostra a CD final e de onde veio cada parcela, e o mestre pode trocar a CD base. A CD fixa de um item (Cimitarra Marrom, CD 10) entra no lugar do 12.

| Ação | Teste | 20 natural | 1 natural |
|---|---|---|---|
| Corpo a corpo | Força | Dano dobrado e armadura do alvo cai um grau | Arma quebra ou se perde |
| À distância | Presença | Igual | Igual |
| Defesa | Agilidade | Um ataque extra | Dano dobrado e a armadura do personagem cai um grau |

- **Dano recebido:** dado do inimigo, menos o dado da armadura (d2, d4 ou d6), menos 1 com escudo, nunca abaixo de 0. **[nossa]** O Vexame dobra o dano antes da redução, e a armadura perde o grau depois dela.
- **Escudo:** o jogador pode quebrá-lo e ignorar um ataque inteiro.
- **Iniciativa:** d6 do grupo ou Agilidade + d6 individual.
- **Caído:** ao chegar a 0 PV, o app oferece a tabela d4 e registra o resultado. O mestre conduz os prazos em turnos e horas.

## 6. Recursos e evolução

**Poderes (p. 34).** Presença + d4 define os usos do dia **[nossa: mínimo 0]**. O teste é Presença contra CD 12. Sucesso gasta um uso. Falha não gasta uso, mas custa d2 PV e deixa o personagem `zonzo` por uma hora; nesse período todo poder falha. O app avisa quando há arma de duas mãos ou armadura média ou pesada, que impedem pergaminhos (p. 24). O Sacerdote pode usar armadura média. O livro não lista as armas de duas mãos: **[nossa]** montante, arcos e besta vêm marcadas, e o jogador pode mudar.

**Presságios (p. 38).** Gastar um permite: dano máximo, rerrolar um dado, reduzir d6 do dano recebido, anular Crítico ou Vexame, ou baixar a CD em 4. Só recarregam quando chegam a zero, após 6 horas de descanso.

**Descanso (p. 31).** Fôlego cura d4; uma noite cura d6. Sem comida ou água, não há cura e, após dois dias, perde-se d4 por dia. Infeccionado também não se cura e perde d6 por dia.

**Ficando melhor ou pior (p. 33).** Só o mestre libera. Uma ação única executa e registra:

1. 6d10 maior ou igual ao PV máximo aumenta o máximo em d6.
2. d6 de achados: 1 a 3 nada, 4 rende 3d10 de prata, 5 um pergaminho sujo, 6 um sagrado.
3. Um d6 por habilidade. De −3 a +1, sobe 1, salvo com resultado 1, quando desce. De +2 para cima, sobe se o dado igualar ou superar o valor e desce se ficar abaixo. Limites: −3 e +6.

Na primeira melhoria, a Escória sorteia outra especialidade; depois, pode rerrolar uma ou as duas (p. 48).

**Classes.** Especialidades entram com nome, página e os números que afetam rolagens. As que dependem de julgamento ficam só como registro. O Herbalista prepara duas decocções por dia, com d4 doses no total, válidas por 24 horas (p. 56).

## 7. Misérias

O Calendário de Nechrubel (p. 16 e 17) pertence à campanha. O mestre escolhe o dado (d100, d20, d10, d6 ou d2) e rola a cada amanhecer; 1 ativa uma Miséria, sorteada em d66 e sem repetição. A sétima é sempre 7:7, e o mundo acaba. O pacote registra número e página, sem o texto do salmo.

Esta parte espera as trilhas de grupo do motor, que em 24/12 tinham regra escrita e nenhuma execução. Encerrar a campanha exige confirmação do mestre e não apaga nada.

## 8. Conteúdo e licença

Entram nomes, números e página de origem. Textos, ilustrações e identidade gráfica do livro ficam fora, como o projeto já exige.

Existe uma licença para terceiros. Fontes secundárias dizem que ela pede dois trechos legais legíveis e não libera textos nem arte oficiais. O texto oficial (morkborg.com/license) **não foi lido**: a rede desta sessão bloqueia o site. Falta saber se aplicativos estão cobertos. **Isso trava a publicação, não o desenvolvimento.**

## 9. A confirmar no motor

O contrato foi lido só pelo registro da sessão de 24/12. Antes da etapa 2, conferir no código:

| Pergunta | Se a resposta for não |
|---|---|
| A criação aceita valores vindos de rolagem registrada? | Ação "Rolar personagem" executada logo após criar a ficha |
| Uma ação rola um dado que depende da classe? | Uma ação por classe. `initial_expr` não lê catálogo, então PV inicial não pode depender dele |
| Uma ação encadeia rolagens e efeitos condicionais? | Dividir em passos com confirmação (melhoria, Caído) |
| Uma rolagem sorteia linha de catálogo? | O app mostra o número, e o jogador escolhe a linha |
| Os formatos d2, d4, d8, d12 e d66 rolam? | Falta real do contrato: levar a decisão a você, sem contorno no pacote |
| A bandeja 3D tem d4, d8 e d12? (na `main`, não) | Resultado em texto na primeira versão |

O que não couber vai para o `LACUNAS.md` do pacote, como nos outros sistemas.

## 10. Etapas

| Etapa | Entrega | Pronto quando | Depende do motor |
|---|---|---|---|
| 1. Dados e casos | Tabelas com página e casos de teste | Todo número confere com o livro | Não |
| 2. Ficha e criação | Pacote válido, 7 formas de criar | Um personagem por linha da tabela da seção 4 | Sim |
| 3. Combate | Testes, armadura, escudo, Caído | Combate completo com Crítico e Vexame | Sim |
| 4. Recursos | Poderes, presságios, descanso, melhoria | Um dia inteiro e uma melhoria registrados | Sim |
| 5. Misérias | Calendário da campanha | A sétima Miséria encerra a campanha | Sim, com trilhas de grupo |

TypeScript, Python e SQL precisam dar o mesmo resultado para os mesmos dados. Casos mínimos:

- Conversão nos limites: 1, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16, 17 e 20.
- Distribuição exata de 3d6 em 216 combinações: 4, 16, 36, 104, 36, 16 e 4, de −3 a +3.
- Resistência −3 com 2 no dado resulta em 1 PV.
- Escória com armadura média acima da carga: Defesa CD 14.
- Desertor com armadura pesada: Agilidade comum CD 18, Defesa CD 14.
- Armadura média avariada: reduz d2, mantém +2 na CD e pode voltar só ao grau 2.
- Melhoria: −3 com 1 fica em −3; +1 com 1 cai para 0; +6 com 6 fica em +6.
- Falha em poder não gasta uso; sucesso gasta um.

## 11. Conflitos do livro

| Ponto | Decisão |
|---|---|
| Corrente: 3 m (p. 19) e 5 m (p. 25) | Cada tabela guarda o próprio valor; o item da loja tem 5 m |
| Veneno: d4 doses (p. 19) e 3 doses (p. 25) | Kit inicial e loja ficam diferentes |
| Achados "0 a 3" em um d6 | Vale 1 a 3 |
| Realeza: a extração mostra "4d6+ 10p" | 4d6×10, conferido na imagem da página |

O PDF é uma tradução em português. Nomes de classes, itens e poderes seguem essa versão.

## 12. Estado da implementação

As regras estão em `shared/rules/mork-borg` como funções puras em TypeScript. Os vetores de `vectors/` passam também em uma segunda implementação, escrita à parte em Python (`backend/tests/test_mork_borg_vectors.py`). O pacote do motor deve cumprir os mesmos vetores. A mesa de conferência fica em `/dev/mork-borg`, só em desenvolvimento.

Decisões tomadas ao escrever o código, todas **[nossa]**:

- 20 natural sempre acerta e 1 natural sempre falha, mesmo que o total diga o contrário.
- Zonzo que tenta um Poder falha sem rolar o d20 e perde d2 PV.
- Com 0 PV, o descanso não cura. A rolagem de Caído decide a volta. Os presságios ainda recarregam.
- Armadura média avariada continua impedindo Poderes, porque a penalidade segue o grau original.
- O escudo pode ser sacrificado antes da defesa ou depois de ver o dano.
- A mordida do Desertor é ataque do corpo: não pesa e não quebra.
- As especialidades da Escória nunca se repetem na mesma ficha.
- "0–3 nada" na tabela de achados (p. 33) foi lido como 1 a 3.

A ficha, a criação guiada e as telas de sessão da web e do celular consomem essas mesmas funções (`actions.ts` e `sheet.ts`). O que falta e os limites estão em `docs/CHECKLIST_MORK_BORG.md`.

As animações dos 20 Estados novos saem de `scripts/condition-fx` (galeria em `/dev/state-fx`; dezesseis delas saíram depois, por repetir as de `shared/state-fx`). O Effekseer serviu de referência de comportamento: nenhum código ou textura dele entrou.
