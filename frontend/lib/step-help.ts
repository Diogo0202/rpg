import { HUNTER_STEP_HELP } from "./hunter-creation-data.ts";
import { SOTDL_STEP_HELP } from "./sotdl-creation-data.ts";
import { DEMON_STEP_HELP } from "./demon-fallen-creation-data.ts";
import { CPR_STEP_HELP } from "./cpr-creation-data.ts";

/** Per-system help shown above a creation step; systems without an entry show none. */
export const STEP_HELP_BY_SYSTEM: Record<string, Record<string, string>> = {
  hunter: HUNTER_STEP_HELP,
  "shadow-demon-lord": SOTDL_STEP_HELP,
  "demon-the-fallen": DEMON_STEP_HELP,
  "cyberpunk-red": CPR_STEP_HELP,
  "cyberpunk-red-streetrat": CPR_STEP_HELP,
};

export function stepHelp(systemKey: string | null | undefined, step: string): string | undefined {
  if (systemKey === "vampire-v20" && step === "identity") {
    return "Confirme linhagens raras e Panders com o narrador. Filhos de Osíris mantêm o clã original e ganham acesso a Bardo.";
  }
  return systemKey ? STEP_HELP_BY_SYSTEM[systemKey]?.[step] : undefined;
}
