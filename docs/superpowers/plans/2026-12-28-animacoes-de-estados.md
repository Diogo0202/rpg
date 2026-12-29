# Animações de estados: contrato

Hoje o projeto só anima dados e transições de tela. Nenhum estado de personagem tem animação. Este pacote cria todas em `shared/state-fx/`, para web e celular.

## Abordagem

| Opção | Avaliação |
|---|---|
| **Motor próprio em Canvas 2D, com o modelo de nós do Effekseer** | Escolhida. Sem dependência nova, efeitos em dados, testável no Node, e aceita dezenas de selos na mesma tela |
| Runtime WebAssembly do Effekseer | Fiel, mas exige binário, contexto WebGL e arquivos gerados num editor de desktop |
| Efeitos dentro do three.js dos dados | Carrega o three.js em toda tela de ficha |

O Effekseer (licença MIT) serve de guia: nó com vida, intervalo e máximo de geração; posição de nascimento; movimento fixo, por posição, velocidade e aceleração, ou por suavização; escala, rotação e cor ao longo da vida; desenho como sprite, anel, faixa ou rastro; nós filhos. Nenhum código, textura ou efeito de exemplo é copiado.

## Tipos (`shared/state-fx/types.ts`)

Espaço: origem no centro, 1 = metade do menor lado, `y` cresce para baixo. Tempo em segundos, ângulo em radianos.

```ts
type Range = number | readonly [min: number, max: number];
type Curve = readonly (readonly [at: number, value: number])[];   // at de 0 a 1 da vida, linear entre chaves
type ColorCurve = readonly (readonly [at: number, color: string])[]; // #rrggbb
type SpriteShape = "dot" | "glow" | "spark" | "drop" | "smoke" | "star" | "shard" | "bubble" | "bolt" | "rune" | "petal" | "skull" | "eye" | "link" | "feather" | "zzz" | "cross" | "arrow";
type Spawn =
  | { shape: "point"; x?: number; y?: number }
  | { shape: "circle"; radius: Range; x?: number; y?: number; arc?: readonly [from: number, to: number]; ordered?: boolean }
  | { shape: "line"; from: readonly [number, number]; to: readonly [number, number] };
type Motion = {
  velocity?: { x?: Range; y?: Range }; radial?: Range; acceleration?: { x?: number; y?: number }; drag?: number;
  orbit?: Range;        // rad/s em torno do centro do efeito
  turbulence?: { amount: number; scale: number; speed: number };
};
type Draw =
  | { as: "sprite"; shape: SpriteShape; size: Range; stretch?: number }
  | { as: "ring"; radius: Range; width: number; sweep?: number }
  | { as: "trail"; length: number; width: number };
type FxNode = {
  life: Range; every: Range; max: number;   // max = instâncias vivas ao mesmo tempo
  burst?: number; delay?: number; spawn: Spawn; motion?: Motion; draw: Draw;
  scale?: Curve; alpha?: Curve; color: ColorCurve; rotation?: Range; spin?: Range; faceMotion?: boolean;
  blend?: "normal" | "add"; layer?: "back" | "front";   // back desenha atrás do retrato
  children?: readonly FxNode[];              // nascem na posição do pai enquanto ele vive
};
type StateFx = { id: StateFxId; label: string; group: FxGroup; tone: string; icon: SpriteShape; loop: boolean; duration: number; nodes: readonly FxNode[] };
type FxGroup = "corpo" | "mente" | "elemento" | "magia" | "sistema";
```

## Módulos

```ts
// engine.ts, puro: createFx(fx, seed): FxInstance; stepFx(instance, dt); fxParticles(instance, layer): iterável de partículas prontas
// draw.ts: drawFx(ctx, instance, layer, { size, pixelRatio }); drawIcon(ctx, shape, color, size)
// catalog.ts: STATE_FX: Record<StateFxId, StateFx>; STATE_FX_LIST
// match.ts: stateFxForLabel(label): StateFxId | null;
//           statesOf(systemKey, values, effects): { id: StateFxId; label: string; source: "effect" | "sheet" }[]
```

Orçamento: até 60 partículas vivas por efeito e 400 por tela. `dt` limitado a 0,05 s. Um único `requestAnimationFrame` serve todos os selos. Fora da tela ou com a aba oculta, o efeito para. Com movimento reduzido, desenha um quadro fixo e representativo. O nome do estado sempre aparece em texto.

## Estados

| Grupo | Ids |
|---|---|
| corpo | `sangrando`, `envenenado`, `doente`, `ferido`, `debilitado`, `cansado`, `lento`, `caido`, `morrendo`, `morto`, `curado` |
| mente | `atordoado`, `assustado`, `confuso`, `enfeiticado`, `enfurecido`, `insano`, `adormecido`, `cego`, `silenciado`, `desesperado` |
| elemento | `em_chamas`, `congelado`, `eletrizado`, `enredado`, `paralisado`, `petrificado` |
| magia | `amaldicoado`, `abencoado`, `protegido`, `invisivel`, `fortalecido`, `metamorfoseado`, `corrompido`, `apodrecendo` |
| sistema | `faminto`, `frenesi`, `rotschreck`, `torpor`, `atormentado`, `sombrio`, `ultimo_alento` |

## Integração (segunda leva)

```ts
// loop.ts, sem React: um único requestAnimationFrame para a página inteira
mountFx(target: { back?: HTMLCanvasElement | null; front: HTMLCanvasElement }, id: StateFxId, options: { size: number; seed?: number }): () => void
```

`mountFx` ajusta o canvas a `size * devicePixelRatio` (teto 2), aquece o efeito, desenha, pausa fora da tela (IntersectionObserver) e com a aba oculta, respeita `prefersReducedMotion` (inclusive se a preferência mudar) com um quadro parado, e limita a tela a 400 partículas: quem passar do teto fica no quadro parado. Efeito sem repetição volta ao começo depois de uma pausa de 1,5 s. A função devolvida desmonta tudo; o laço para quando não há efeito ativo. Sem canvas 2D (jsdom), não faz nada.

Componentes finos, um por aplicativo, com a mesma forma: `StateFxBadge({ id, label?, size = 28 })` (canvas decorativo com `aria-hidden` ao lado do nome em texto) e `StateFxPortrait({ states, size, children })` (camadas atrás e na frente do retrato; no máximo dois efeitos por vez, os primeiros da lista). `statesOf` devolve a lista já ordenada por gravidade: morto, morrendo e torpor primeiro.
