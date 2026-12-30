import { describe, expect, it } from "vitest";
import { SYSTEM_STARTERS } from "../../../../shared/rules/system-starters.ts";
import { exportSheet } from "./sheets";
import { importedSheetInput } from "./sheet-import";

describe("campaign backup import", () => {
  const starter = SYSTEM_STARTERS[0]!;
  const document = exportSheet({ name: "Lia", system_key: starter.id, template_name: starter.template.name, template_version: starter.template.version, values: { ...starter.values, nome: "Lia" }, effects: [] }, []);
  const id = "00000000-0000-4000-8000-000000000001";
  const template = { id, data: JSON.parse(JSON.stringify({ name: starter.template.name, version: starter.template.version, status: "approved", schema: starter.template })) };
  it("sends only the approved campaign template ID and base inputs, with no imported ownership", () => {
    const result = importedSheetInput(document, "connected", [template]);
    expect(Object.keys(result).sort()).toEqual(["name", "template_id", "values"]);
    expect(result.template_id).toBe(id);
    expect(result.name).toBe("Lia");
  });
  it("rejects incompatible or ambiguous models before writing any document", () => {
    expect(() => importedSheetInput(document, "connected", [])).toThrow(/modelo aprovado/);
    expect(() => importedSheetInput(document, "connected", [template, { ...template, id: "00000000-0000-4000-8000-000000000002" }])).toThrow(/único modelo/);
    const incompatible = structuredClone(template);
    incompatible.data.schema.fields[0].required = !incompatible.data.schema.fields[0].required;
    expect(() => importedSheetInput(document, "connected", [incompatible])).toThrow(/modelo aprovado/);
  });
});

// FIC-17: herói de O Um Anel v3 que já evoluiu em jogo, importado pelo celular conectado.
describe("importação conectada de O Um Anel v3 evoluído", () => {
  const ring = SYSTEM_STARTERS.find((starter) => starter.id === "one-ring")!;
  const model = { id: "00000000-0000-4000-8000-000000000003", data: JSON.parse(JSON.stringify({ name: ring.template.name, version: ring.template.version, status: "approved", schema: ring.template })) };
  const values = {
    nome: "Frár", linhagem: "Anões do Povo de Durin", corpo: 7, coracao: 3, astucia: 5,
    awe: 6, travel: 5, scan: 4, machados: 5, arcos: 2, valor: 5, sabedoria: 5,
    sombra: 4, cicatrizes: 2, pontos_aventura: 14, pontos_habilidade: 9, experiencia: 6,
    vigor_marcha: 20, esperanca: 3, tesouro: 120,
    pericias_favorecidas: ["Fascínio", "Viagem", "Busca", "Caçada", "Enigma"],
    virtudes: ["Resiliência", "Maestria", "Confiança"], recompensas: ["Afiada", "Atroz", "Justa"],
  };
  const hero = (changes: Record<string, number> = {}) => exportSheet({
    name: "Frár", system_key: "one-ring", template_name: ring.template.name, template_version: ring.template.version,
    values: { ...values, ...changes }, effects: [],
  }, []);

  it("aceita o modelo para quem recebe a marca e mantém os valores do arquivo", () => {
    const file = hero();
    const result = importedSheetInput(file, "connected", [model], true);
    expect(result).toEqual({ template_id: model.id, name: "Frár", values: file.values });
    expect(result.values).toEqual(values);
  });
  it.each([
    ["awe", "Fascínio"], ["machados", "Machados"], ["valor", "Valor"], ["sabedoria", "Sabedoria"],
  ])("recusa %s acima de 6 com o nome do campo", (id, label) => {
    expect(() => importedSheetInput(hero({ [id]: 7 }), "connected", [model], true)).toThrow(`${label}: use um número de 0 a 6.`);
  });
  it("recusa quem não recebe a marca de restauração", () => {
    expect(() => importedSheetInput(hero(), "connected", [model])).toThrow(/quem mestra a campanha faz a importação.*sincronize e tente de novo/);
  });
  it("continua recusando outro perfil de regras, mesmo com a marca", () => {
    for (const change of [{ system_key: "vampire-v5" }, { rules_profile_version: 4 }]) {
      const other = structuredClone(model);
      Object.assign(other.data.schema, change);
      expect(() => importedSheetInput(hero(), "connected", [other], true)).toThrow(/modelo aprovado/);
    }
  });
  it("continua recusando arquivo com condições", () => {
    const file = { ...hero(), effects: [{ id: "a", label: "A", delta: 1, enabled: true, applies_to_tags: [], exempt_tags: [], remaining_scenes: null, source_note: null }] };
    expect(() => importedSheetInput(file, "connected", [model], true)).toThrow(/condições/);
  });
});
