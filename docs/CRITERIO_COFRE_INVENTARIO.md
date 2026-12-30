# Critério de pronto: cofre, inventário e experiência (COF, INV e EXP)

Escrito em 30/12/2026, sobre a branch do PR #26 (`8b728fd`). Antes de qualquer mudança passavam 1.003 testes web, 2.498 da API e a suíte SQL no PGlite, com 25 casos de importação.

## Regras comuns

- "Pronto" segue a escala de `STATUS_FUNCIONALIDADES.md`: entrega presente e validada localmente. Nenhum item certifica o Supabase de destino.
- O banco local é o Supabase em Docker, com Auth, PostgREST, Storage e Postgres 17. PGlite cobre SQL e não substitui login nem concorrência.
- Teste de tela entra por e-mail (Mailpit) com conta criada pelo Auth local. O dado gravado é relido por outra requisição.
- Uma recusa só conta quando o teste relê o registro com conta autorizada e confirma que nada mudou.
- Todo teste novo precisa falhar quando a regra coberta é removida. O relatório informa como isso foi conferido.
- Nada de `skip`, asserção afrouxada ou teste apagado. As suítes existentes continuam verdes.
- Nenhuma gravação vai para o Supabase remoto.
- As migrations novas vêm depois de `20261230120000`, já ocupada pela branch de geração. Faixas: frente A `20261230130000` a `20261230135959`, frente B `20261230140000` a `20261230165959`, frente C `20261230170000` a `20261230205959`.

## O que o PR #26 já cobre

| Item | Coberto | Falta |
| --- | --- | --- |
| COF-03 | Restauração pela tela com login real, nos formatos Nexus e universal, com valores, efeitos e inventário relidos do banco | Prova de rollback no Postgres 17 e envio da foto ao Storage real, que era simulado |
| COF-05 | Adaptador dos três formatos do Atlas, com relatório antes de gravar, testes de domínio, de banco e de componente | Percurso com login real até a ficha restaurada e guarda do que não teve destino |
| INV-03 | O Um Anel equipa armadura, elmo e escudo juntos | Disputa entre conexões simultâneas |

## Frente A: cofre e impressão

| Item | Pronto quando |
| --- | --- |
| COF-01 | Com login real: copiar, buscar por nome e modelo, ordenar, renomear, duplicar e excluir. A ficha remota fica idêntica depois da exclusão local. Recarregar a página mantém as cópias. Outra conta no mesmo navegador não as vê. |
| COF-02 | As validações atuais continuam passando. Só confirmação. |
| COF-03 | No Postgres 17, um item inválido no meio do inventário desfaz a ficha inteira: nenhuma ficha e nenhum item permanecem. O mesmo vale para efeito inválido e valor fora do limite. A foto vai ao Storage real, a ficha aponta para ela e o arquivo é legível por membro da mesa. Se o banco recusa, o arquivo enviado é apagado. |
| COF-04 | Cada sistema dos modelos base tem tema próprio de impressão, legível em preto e branco. Campos derivados são recalculados a partir dos valores da cópia e coincidem com a API nos mesmos dados. Fórmula sem cálculo possível aparece como pendente, sem número inventado. Escaping e CSP atuais permanecem. Um PDF A4 gerado pelo Chromium é conferido visualmente. |
| COF-06 | Com login real: nível, conceito e tags persistem; filtros por nível e tag, as quatro ordenações, filtro nomeado salvo, aplicado e excluído; limite de 20. Outra conta não vê filtros nem metadados. |

A frente A também cria o apoio comum `scripts/lib/web-local.mjs` (subir o Next, entrar por e-mail), usado pelas outras duas.

## Frente B: importação, retrato e compartilhamento

| Item | Pronto quando |
| --- | --- |
| COF-05 | Com login real, uma ficha e um cofre do Atlas passam pelo relatório, entram no cofre e são restaurados na campanha, com releitura no banco. O relatório pode ser baixado em JSON com o valor completo de cada dado sem destino. |
| COF-07 | Quem envia escolhe enquadramento e zoom com mouse, toque e teclado, com prévia do resultado. O envio gera variantes de 128, 512 e 1024 px em WebP, sem ampliar além da resolução original. Listas e pins usam a menor, com retorno à de 512 px para fotos antigas. Trocar ou descartar a foto apaga as três. O celular mantém o recorte central nesta entrega. |
| COF-08 | Dono da ficha e quem mestra criam um link de leitura com validade de 1 hora a 30 dias, revogam e veem os ativos. O banco guarda só o hash do token. Quem abre o link sem conta vê a ficha sem campos privados, sem retrato e sem dados de conta ou campanha. Token inválido, vencido e revogado recebem a mesma resposta. O token fica no fragmento da URL. A tela mostra QR code, lido de volta por um decodificador no teste. O cofre exporta e importa `.json.gz`, com limite aplicado durante a descompressão. |

## Frente C: inventário e experiência

| Item | Pronto quando |
| --- | --- |
| INV-01 | Com login real: criar, editar, buscar, filtrar e excluir. Arrastar reordena, com alternativa por botões e teclado. A nova ordem é gravada numa transação e recusada inteira quando um item mudou. |
| INV-02 | Aquisição pendente e concluída conferidas na tela. Nos sistemas com dinheiro contado (`moedas` em Shadowlords, `prata` em MÖRK BORG e `tesouro` em O Um Anel) dá para pagar ao adquirir: item e saldo mudam juntos ou nada muda, e saldo insuficiente é recusado. Recursos do Mundo das Trevas é nível, não saldo, e nunca é descontado. As listas do INV-07 servem de lista independente e enviam itens ao inventário como pendentes. |
| INV-03 | Conexões simultâneas no Postgres 17 deixam uma só arma equipada, com um vencedor por versão e sem erro de deadlock. Item pendente, de outra ficha ou de versão velha é recusado. |
| INV-04 | Com login real: busca, categoria, era, Recursos e dano filtram os 65 registros; a comparação para em dois; a aquisição preparada chega ao banco com os números do catálogo. |
| INV-05 | Animal, montaria e veículo têm perfil tipado (atributos, vitalidade, dano sofrido, deslocamento, ataque e traços) em coluna própria, validada no banco. O painel edita vitalidade e perfil. Perfis antigos guardados em notas podem ser convertidos sem perder texto. O companheiro tem página de impressão própria. Cópia, backup, restauração, formato universal e celular preservam o perfil. |
| INV-06 | Com contas reais locais: a arma equipada entra no dano do ataque V5 e a armadura do alvo reduz só o dano superficial, com a ficha do alvo relida. |
| INV-07 | Com contas reais locais: favoritos por conta, listas com totais, e o narrador lê apenas as compartilhadas, sem escrever. Jogador alheio e convidado não leem. |
| EXP-01 | Os custos continuam passando. Só confirmação. |
| EXP-02 | Com contas reais locais, em V5, V3 e Caçador: o jogador pede, o narrador aprova ou recusa, o XP e o traço mudam no banco e o histórico registra. Custo enviado pelo cliente é ignorado. Pedidos simultâneos não gastam o mesmo XP duas vezes. |

## Decisões tomadas no plano

- A impressão continua no navegador, sem biblioteca de PDF.
- O link de leitura mostra a ficha no estado atual, não uma cópia da data de criação.
- A validação em contas reais usa só o Supabase local. A do banco de destino depende de autorização do Diogo.

## Revisão

O Opus lê o diff, executa os testes e devolve as correções a quem escreveu. Três reprovações no mesmo item interrompem o item e a decisão vai ao Diogo.
