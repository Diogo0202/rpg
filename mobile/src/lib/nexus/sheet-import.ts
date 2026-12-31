import type { JsonValue } from "../mobile-sync/index.ts";
import type { SheetBackup } from "../sheet-backup.ts";
import type { SheetTemplate } from "../../../../shared/rules/sheet-template.ts";
import { assertEffectsFit } from "./conditions";
import { backupMatchesFields, prepareSheetValues, sheetFromBackup } from "./sheets";

type CampaignTemplate = { id: string; data: Record<string, JsonValue> };

export function importedSheetInput(doc: SheetBackup, mode: "local" | "connected", templates: CampaignTemplate[], syncsEffects = false): Record<string, JsonValue> {
  if (mode === "local") return JSON.parse(JSON.stringify(sheetFromBackup(doc))) as Record<string, JsonValue>;
  const matches = templates.filter(({ data }) => {
    const schema = data.schema;
    return data.status === "approved" && data.name === doc.template.name && data.version === doc.template.version
      && schema !== null && typeof schema === "object" && !Array.isArray(schema)
      && schema.rules_profile_version == null && Array.isArray(schema.fields)
      && backupMatchesFields(doc, schema.fields as unknown as SheetTemplate["fields"]);
  });
  if (matches.length !== 1) throw new Error("O backup precisa corresponder a um único modelo aprovado desta campanha, com a mesma versão e os mesmos campos.");
  if (doc.effects.length && !syncsEffects) throw new Error("Este backup contém condições e o servidor desta campanha ainda não as recebe pelo aplicativo. Restaure-o pelo cofre da versão web.");
  if (doc.effects.length) assertEffectsFit(doc.effects);
  const selected = matches[0]!;
  const schema = selected.data.schema as unknown as SheetTemplate;
  const input = { ...doc.values };
  const nameField = schema.fields.find((field) => field.character_name === true) ?? schema.fields.find((field) => field.id === "nome" && field.kind === "text");
  if (nameField) input[nameField.id] = doc.name;
  const prepared = prepareSheetValues(schema, input, doc.name);
  if (Object.keys(prepared.errors).length) throw new Error(Object.values(prepared.errors)[0]);
  return { template_id: selected.id, name: prepared.name, values: prepared.values,
    ...(doc.effects.length ? { effects: JSON.parse(JSON.stringify(doc.effects)) as JsonValue } : {}) };
}
