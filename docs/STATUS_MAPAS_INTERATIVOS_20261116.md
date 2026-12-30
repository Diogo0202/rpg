# Estado dos mapas interativos em 16/11/2026

Registro da primeira implementação (objetos interativos, pedidos com aprovação, edição de salas e a migration `20261115100000_interactive_map_objects.sql`). Em 30/12/2026 as pendências da revisão viraram a lista fechada abaixo.

## Pendências fechadas

| Pendência | Situação | Prova |
| --- | --- | --- |
| Corredores abriam portas na parede errada e deixavam o caminho bloqueado | Resolvida | `frontend/tests/map-corridor.test.mjs` (busca de caminho em 500 sorteios), `npm run test:atl-c:maps` |
| Duplicação de seleção não levava os pins | Resolvida, com copiar e colar entre mapas e campanhas | `frontend/tests/map-clipboard.test.mjs`, `npm run test:atl-c:maps` |
| Deslocamento, limites do mapa e redimensionamento de salas | Resolvida | `frontend/tests/map-editor.test.mjs` |
| Duas cópias do React nos componentes de interação do mobile | Resolvida antes desta rodada | `npm run test:mobile:ui` (`MapInteractions.test.tsx`) |
| Fila persistente dos pedidos e edição offline de mapas sincronizados | Resolvida no celular | `frontend/tests/map-request-queue.test.mjs`, `npm run test:atl-c:maps` |
| Permissões, névoa por solicitante, portas em todos os segmentos, repetição e estoque concorrente | Resolvida pela migration `20270112100000_map_interaction_rules.sql` | `supabase/tests/rpg_map_interactions.test.sql`, `npm run test:atl-c:map-requests` |
| Passagem entre mapas apagava pins sem ficha | Resolvida pela mesma migration | os dois testes da linha anterior |
| Revisão integrada, testes completos e builds | Resolvida no ambiente local | suítes web, API, banco, mobile e `next build` |
| Aplicar a migration no ambiente hospedado | Depende do Diogo | [falta detalhe real] |
| Validar staging autenticado | Depende do Diogo | [falta detalhe real] |
| Validar em Android físico | Depende do Diogo | [falta detalhe real] |

## Limites conhecidos

- A fila sem conexão vale para pedidos de jogador no celular. O jogador precisa ter carregado o mapa e os objetos antes de perder a rede.
- Sem conexão, o mapa grava nome e desenho. Mudar o compartilhamento ou o sistema exige rede, e a tela avisa. Se o app for reaberto sem rede, a caixa de compartilhamento aparece desmarcada porque a sincronização não traz esse dado; o servidor mantém o valor.
- A cópia de trecho de mapa vive na aba aberta do navegador e some quando a aba fecha.

O plano aprovado continua em `docs/PLANO_MAPAS_INTERATIVOS_20261115.md`.
