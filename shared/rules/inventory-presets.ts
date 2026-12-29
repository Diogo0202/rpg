// Ready items for the "Adicionar do catálogo" picker, keyed by system_key.
import type { FieldValue, SheetField } from "./sheet-template.ts";
import { SHADOWLORDS_ARMOR, SHADOWLORDS_EQUIPMENT, SHADOWLORDS_WEAPONS } from "./shadowlords-catalog.ts";

export type InventoryPreset = {
  name: string;
  category: "weapon" | "armor" | "equipment" | "mount";
  protection: number;
  notes: string;
  custom_values: Record<string, FieldValue>;
};

type Source = { name: string; cost: number; page: number; source: string };
const preset = (row: Source, category: InventoryPreset["category"], extra: Record<string, string>, protection = 0, notes = ""): InventoryPreset => ({
  name: row.name, category, protection, notes,
  custom_values: { ...extra, custo: row.cost, fonte: row.source, pagina: row.page },
});

export const INVENTORY_PRESETS_BY_SYSTEM: Record<string, InventoryPreset[]> = {
  shadowlords: [
    ...SHADOWLORDS_WEAPONS.map((row) => preset(row, "weapon", {
      dano: `${row.dice}d6`, habilidade: row.skills.join(" ou "),
      propriedades: [...row.types, ...(row.properties ?? [])].join(", "),
    })),
    ...SHADOWLORDS_ARMOR.map((row) => preset(row, "armor", row.protection ? { propriedades: row.protection } : {}, row.defense)),
    ...SHADOWLORDS_EQUIPMENT.map((row) => preset(row, row.mount ? "mount" : "equipment", {}, 0, row.note ?? "")),
  ],
};

export const inventoryPresets = (systemKey: unknown): InventoryPreset[] =>
  typeof systemKey === "string" && Object.hasOwn(INVENTORY_PRESETS_BY_SYSTEM, systemKey) ? INVENTORY_PRESETS_BY_SYSTEM[systemKey] : [];

/** Form values for a preset. Keeps only attributes the template declares, or the database refuses the item. */
export const presetDraft = ({ custom_values, ...item }: InventoryPreset, fields: SheetField[]) => ({
  ...item,
  custom_values: Object.fromEntries(Object.entries(custom_values).filter(([id]) => fields.some((field) => field.id === id))),
});

export const PRESET_GROUPS: Array<[InventoryPreset["category"], string]> = [["weapon", "Armas"], ["armor", "Armaduras"], ["equipment", "Equipamento"], ["mount", "Montarias"]];
