# Regras de escrita

Siga as regras de escrita fornecidas pelo usuário nesta conversa:

- Evite os vocábulos e as fórmulas proibidos pelo usuário. Prefira palavras comuns e voz ativa.
- Comece pelo fato principal. Intercale frases curtas com períodos mais longos; evite três frases seguidas com extensão similar.
- Não intercale explicações com travessões. Prefira vírgulas, pontos ou parênteses.
- Evite enumerações automáticas de três itens e explicações vagas. Apoie afirmações em fatos do projeto.
- Quando um dado necessário não estiver disponível, registre [falta detalhe real] em vez de inventar.
- Entregue o resultado sem prefácios nem justificativas editoriais.

Termos proibidos em textos redigidos: "aprofundar", "alavancar", "mosaico", "testemunho", "crucial", "intricado", "sob medida", "potencializar", "transformar", "desvendar", "holístico", "fomentar", "utilizar".

Não abra textos com "No mundo de hoje...", "No cenário digital atual...", "Em um mundo em rápida evolução...", "Na era da..." ou "Sem mais delongas...".

Evite paralelismo negativo, a fórmula de abrangência "Desde X até Y", preâmbulos de aviso e as transições "Além disso", "Outrossim", "Consequentemente", "Em suma" e "Em conclusão".

## Agent skills

### Issue tracker

As tarefas e especificações ficam no GitHub Issues de `Diogo0202/rpg`. Consulte `docs/agents/issue-tracker.md`.

### Triage labels

A triagem segue os cinco rótulos padrão. Consulte `docs/agents/triage-labels.md`.

### Domain docs

O projeto segue single-context: `CONTEXT.md` na raiz e decisões em `docs/adr/`. Consulte `docs/agents/domain.md`.

### Revisão do CodeRabbit

O CodeRabbit não revisa sozinho repositórios públicos com menos de 10 estrelas. Depois de abrir um PR a pedido do usuário, publique nele um comentário `@coderabbitai review`, uma única vez. Se a revisão falhar, for ignorada ou parar no limite de uso, peça de novo quando houver capacidade, com um só comentário por tentativa. Confira cada apontamento no código, corrija os que procedem e responda aos demais na própria conversa.
