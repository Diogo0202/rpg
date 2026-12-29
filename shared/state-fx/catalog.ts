import { CORPO_FX } from "./effects/corpo.ts";
import { CORPO_ESTADO_FX } from "./effects/corpo-estado.ts";
import { CORPO_LESOES_FX } from "./effects/corpo-lesoes.ts";
import { ELEMENTO_FX } from "./effects/elemento.ts";
import { MAGIA_FX } from "./effects/magia.ts";
import { MENTE_FX } from "./effects/mente.ts";
import { MENTE_SENTIDOS_FX } from "./effects/mente-sentidos.ts";
import { SISTEMA_FX } from "./effects/sistema.ts";
import { SOMBRA_FX } from "./effects/sombra.ts";
import { SHEET_FX } from "./sheets.ts";
import type { StateFx, StateFxId } from "./types.ts";

export const STATE_FX_LIST: readonly StateFx[] = [
  ...CORPO_FX, ...CORPO_ESTADO_FX, ...CORPO_LESOES_FX, ...MENTE_FX, ...MENTE_SENTIDOS_FX, ...ELEMENTO_FX, ...MAGIA_FX, ...SOMBRA_FX, ...SISTEMA_FX, ...SHEET_FX,
];
export const STATE_FX = Object.fromEntries(STATE_FX_LIST.map((fx) => [fx.id, fx])) as Record<StateFxId, StateFx>;
