# Checklist: MÖRK BORG no RPG-Atlas

Sistema `mork-borg`. Regras e decisões: `docs/superpowers/specs/2026-12-28-mork-borg-design.md`. Só nomes, números e página; nenhum texto ou arte do livro.

Marque `[x]` só depois de verificado (teste passando ou conferência no app).

## 0. Licença
- [ ] Licença para terceiros lida em morkborg.com/license (a rede das sessões bloqueou o site). **Trava a publicação, não o desenvolvimento**

## 1. Regras e modelo
- [x] `shared/rules/mork-borg`: regras puras, com vetores conferidos em TypeScript e Python
- [x] `sheet.ts`: a ficha salva vira personagem e volta igual nas sete opções de classe
- [x] `system-starters.ts`: campos, limites e habilidades iniciais de −3 a +3; sem XP, porque o livro não tem
- [x] Fixture `backend/tests/fixtures/mork_borg_starter.json` igual ao modelo da web (`mork-borg-play.test.mjs`)

## 2. Criação guiada
- [x] Botões de rolar por etapa, na web e no celular, respeitando a classe e a escolha de 4d6
- [x] A API aceita as sete opções de classe (`backend/tests/test_mork_borg_play.py`)

## 3. Sessão
- [x] Testes, ataque, defesa, escudo, Poderes, presságios, Caído, descanso, fome, infecção, melhoria e loja
- [x] A ação grava a ficha. Sem gravação, a rolagem não vale
- [x] Reações depois da rolagem (presságio, escudo) partem da ficha de antes dela
- [x] Selos de Estado: morto, Caído, Infeccionado, Zonzo e faminto
- [x] Dados 3D com a conta e o veredito
- [x] `/dev/mork-borg`, `/dev/sheet-wizard` (1280 e 390 px) e o app do celular (390 px, modo local) abertos no navegador, sem erro no console
- [x] Rolagem e gravação conferidas com login real na web e no celular, contra o Supabase local (`npm run test:atl-c:ui`)
- [ ] Rolagem no aparelho Android

## 4. Limites conhecidos
- O servidor sorteia as faces (`POST /api/v1/system-rolls/mork-borg`), mas quem aplica a regra é o aplicativo. Quem pode editar a ficha já podia gravar qualquer valor nela; o caminho não acrescenta permissão, e também não impede trapaça.
- O celular rola no próprio aparelho, com ou sem conexão, e a gravação entra na fila de sincronização.
- O calendário das Misérias fica no navegador de quem o abriu, por campanha. O celular não tem calendário.
- Efeitos dos 20 Poderes e das catástrofes ficam com a mesa: o app mostra nome e página.
- Sem bestiário. O dano do inimigo é informado na defesa.
- O pacote no motor agnóstico (caminho A do desenho) continua pendente. A conversão deve cumprir os mesmos vetores.
