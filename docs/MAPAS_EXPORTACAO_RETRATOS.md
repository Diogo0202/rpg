# MAP-10 e MAP-11: critério de pronto

Os dois itens saem de 75% somente quando cada linha abaixo tiver teste local. O percentual final depende da conferência com Supabase real, registrada no fim deste arquivo.

## MAP-10: exportação

- O editor oferece PNG, WebP, PDF e Universal VTT, com o mesmo desenho e o mesmo tamanho em pixels (lado maior até 8192 px).
- O arquivo WebP contém bytes WebP de verdade. Se o navegador devolver outro formato, a exportação falha com mensagem e nada é baixado.
- O PDF abre em leitores comuns, tem uma página A4 orientada pelo mapa, preserva a proporção e centraliza a imagem dentro da margem.
- PNG e Universal VTT continuam com o comportamento anterior.
- A prévia de jogador vale para a imagem de todos os formatos: conteúdo oculto na tela não aparece nela. O Universal VTT ainda leva muros e portas completos nos dados de linha de visão, como já fazia.
- Nenhuma dependência nova.

## MAP-11: retratos

- **Fichas antigas (web):** o editor avisa quando a ficha está sem retrato e só salva depois do envio da foto. Rolagens, efeitos e sincronização seguem livres.
- **Restauração (web):** a cópia do cofre só vai para a campanha com uma foto escolhida. Se a ficha for criada e o vínculo da foto falhar, a tela diz isso e a ficha cai na regra de fichas antigas.
- **App, criação e importação:** a foto é obrigatória, com ou sem rede. Sem rede ela fica guardada no aparelho e sobe depois que o servidor confirma a ficha.
- **App, fichas antigas:** o editor exige a foto ao salvar. Quando o aparelho não consegue saber se já existe retrato no servidor, ele não bloqueia.
- **App, mapas:** pins de personagem mostram o retrato no editor do narrador e na visão do jogador. Iniciais aparecem apenas quando não há foto ou a leitura falha.
- Fotos guardadas no aparelho são separadas por conta e campanha e somem ao sair da conta ou limpar os dados.
- O Um Anel v3 continua com retrato opcional, como já é na API e no assistente.
- Nenhuma migration e nenhuma mudança no bucket.
