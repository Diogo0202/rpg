import type { CampaignCompendiumRow, CompendiumProposalPayload } from "./campaign-compendium.ts";
import { CYBERWARE_CATEGORY_LABELS, formatHomebrewImplant, parseHomebrewImplant } from "./cyberware.ts";
import type { CyberwareEntry } from "./sheet-template.ts";
import type { CprVehicle } from "./cpr-creation-data.ts";

// Implants and vehicles a player creates go to the campaign compendium as "item" entries for the game
// master to review. The machine-readable line lives in `cost`, so approved entries come back into the
// implant picker and the vehicle catalog exactly as the player wrote them.

export const CPR_IMPLANT_TAG = "implante";
export const CPR_VEHICLE_TAG = "veiculo";

export function implantProposal(campaignId: string, entry: CyberwareEntry, description: string): CompendiumProposalPayload {
  return {
    p_campaign_id: campaignId, p_title: entry.name.trim(), p_entry_type: "item", p_level: 0,
    p_tags: ["cyberpunk red", CPR_IMPLANT_TAG, CYBERWARE_CATEGORY_LABELS[entry.category].toLocaleLowerCase("pt-BR")],
    p_cost: formatHomebrewImplant(entry), p_pool: "", p_duration: "",
    p_description: description.trim() || `Implante criado na mesa: ${formatHomebrewImplant(entry)}.`,
    p_source_title: "Criado na mesa", p_source_page: null, p_source_kind: "homebrew",
  };
}

/** Approved implant entries, as homebrew items the picker can add. */
export function implantsFromCompendium(rows: CampaignCompendiumRow[]): string[] {
  return rows.filter((row) => row.status === "approved" && row.entry_type === "item" && row.tags.includes(CPR_IMPLANT_TAG))
    .map((row) => row.cost).filter((cost) => parseHomebrewImplant(cost) !== null);
}

/** "Moto Remendada (terrestre, SDP 40, 2 assentos, MOV 20, 150 km/h, 8000eb)". */
const VEHICLE = /^(.+?) \(([^,()]+), SDP (\d{1,4}), (\d{1,2}) assentos?, MOV (\d{1,3}), (\d{1,4}) km\/h, (\d{1,7}) ?eb\)$/;

export function formatVehicle(vehicle: CprVehicle): string {
  return `${vehicle.name.trim()} (${vehicle.kind.trim()}, SDP ${vehicle.sdp}, ${vehicle.seats} ${vehicle.seats === 1 ? "assento" : "assentos"}, MOV ${vehicle.speed_combat}, ${vehicle.speed_narrative} km/h, ${vehicle.cost}eb)`;
}

export function parseVehicle(text: string): CprVehicle | null {
  const match = VEHICLE.exec(text.trim());
  if (!match) return null;
  return { name: match[1]!.trim(), kind: match[2]!.trim(), sdp: Number(match[3]), seats: Number(match[4]), speed_combat: Number(match[5]), speed_narrative: Number(match[6]), cost: Number(match[7]) };
}

export function vehicleProposal(campaignId: string, vehicle: CprVehicle, upgrades: string[], description: string): CompendiumProposalPayload {
  const extras = upgrades.length ? ` Melhorias: ${upgrades.join(", ")}.` : "";
  return {
    p_campaign_id: campaignId, p_title: vehicle.name.trim(), p_entry_type: "item", p_level: 0,
    p_tags: ["cyberpunk red", CPR_VEHICLE_TAG, vehicle.kind.trim().toLocaleLowerCase("pt-BR")],
    p_cost: formatVehicle(vehicle), p_pool: "", p_duration: "",
    p_description: (description.trim() || `Veículo criado na mesa: ${formatVehicle(vehicle)}.`) + extras,
    p_source_title: "Criado na mesa", p_source_page: null, p_source_kind: "homebrew",
  };
}

export function vehiclesFromCompendium(rows: CampaignCompendiumRow[]): CprVehicle[] {
  return rows.filter((row) => row.status === "approved" && row.entry_type === "item" && row.tags.includes(CPR_VEHICLE_TAG))
    .map((row) => parseVehicle(row.cost)).filter((vehicle): vehicle is CprVehicle => vehicle !== null);
}
