import type { JsonValue } from "../mobile-sync/index.ts";
import type { SheetBackup } from "../sheet-backup.ts";
import type { SheetTemplate } from "../../../../shared/rules/sheet-template.ts";
import { backupMatchesFields, prepareSheetValues, sheetFromBackup } from "./sheets";

type CampaignTemplate = { id: string; data: Record<string, JsonValue> };

/** `canRestore`: o servidor anunciou a marca "restore" para esta conta, o que ele faz para quem administra a campanha. */
export function importedSheetInput(doc: SheetBackup, mode: "local" | "connected", templates: CampaignTemplate[], canRestore = false): Record<string, JsonValue> {
  if (mode === "local") return JSON.parse(JSON.stringify(sheetFromBackup(doc))) as Record<string, JsonValue>;
  const matches = templates.filter(({ data }) => {
    const schema = data.schema;
    return data.status === "approved" && data.name === doc.template.name && data.version === doc.template.version
      && schema !== null && typeof schema === "object" && !Array.isArray(schema)
      && (schema.rules_profile_version == null || isOneRingV3(schema, data.version)) && Array.isArray(schema.fields)
      && backupMatchesFields(doc, schema.fields as unknown as SheetTemplate["fields"]);
  });
  if (matches.length !== 1) throw new Error("O backup precisa corresponder a um único modelo aprovado desta campanha, com a mesma versão e os mesmos campos.");
  if (doc.effects.length) throw new Error("Este backup contém condições. Restaure-o pelo cofre da versão web; a fila móvel ainda não sincroniza condições.");
  const selected = matches[0]!;
  const schema = selected.data.schema as unknown as SheetTemplate;
  const oneRing = isOneRingV3(selected.data.schema, selected.data.version);
  // Sem a marca, o banco aplicaria as regras de criação e somaria o inventário inicial ao do arquivo.
  if (oneRing && !canRestore) throw new Error("Em O Um Anel v3, quem mestra a campanha faz a importação. Se você mestra esta campanha, sincronize e tente de novo.");
  const input = { ...doc.values };
  const nameField = schema.fields.find((field) => field.character_name === true) ?? schema.fields.find((field) => field.id === "nome" && field.kind === "text");
  if (nameField) input[nameField.id] = doc.name;
  const prepared = prepareSheetValues(schema, input, doc.name);
  if (Object.keys(prepared.errors).length) throw new Error(Object.values(prepared.errors)[0]);
  // A restauração pula as regras de criação, então os limites do modelo são conferidos antes da fila.
  if (oneRing) for (const field of schema.fields) {
    const value = prepared.values[field.id];
    if (field.kind === "number" && typeof value === "number" && typeof field.min === "number" && typeof field.max === "number"
      && (value < field.min || value > field.max)) throw new Error(`${field.label}: use um número de ${field.min} a ${field.max}.`);
  }
  return { template_id: selected.id, name: prepared.name, values: prepared.values };
}

/** O único perfil de regras que a importação conectada aceita. */
function isOneRingV3(schema: JsonValue | undefined, version: JsonValue | undefined): boolean {
  return schema !== null && typeof schema === "object" && !Array.isArray(schema)
    && schema.system_key === "one-ring" && schema.rules_profile_version === 3 && version === 3;
}
