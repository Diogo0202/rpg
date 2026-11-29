"use client";

import { useEffect, useState } from "react";
import { CAMPAIGN_COMPENDIUM_COLUMNS, type CampaignCompendiumRow } from "../lib/campaign-compendium";
import { CPR_VEHICLE_UPGRADES, CPR_VEHICLES, type CprVehicle } from "../lib/cpr-creation-data";
import { vehicleProposal, vehiclesFromCompendium } from "../lib/cpr-compendium";
import { createClient } from "../lib/supabase/client";

type Props = {
  campaignId: string;
  canEdit: boolean;
  busy: boolean;
  /** Adds the vehicle to the character's inventory (category vehicle, stats in custom_values). */
  onAdd: (vehicle: CprVehicle, upgrades: string[]) => void;
};

const kinds = ["terrestre", "aéreo", "marítimo"];
const emptyDraft = { name: "", kind: "terrestre", sdp: "50", seats: "2", speed_combat: "20", speed_narrative: "160", cost: "20000", description: "" };

function summary(vehicle: CprVehicle): string {
  return `${vehicle.kind} · SDP ${vehicle.sdp} · ${vehicle.seats} ${vehicle.seats === 1 ? "assento" : "assentos"} · MOV ${vehicle.speed_combat} · ${vehicle.speed_narrative} km/h · ${vehicle.cost.toLocaleString("pt-BR")}eb`;
}

/** Cyberpunk RED vehicles: the core catalog, campaign-approved vehicles and a form to build a new one. */
export function CprVehiclesPanel({ campaignId, canEdit, busy, onAdd }: Props) {
  const [campaignVehicles, setCampaignVehicles] = useState<CprVehicle[]>([]);
  const [draft, setDraft] = useState(emptyDraft);
  const [upgrades, setUpgrades] = useState<string[]>([]);
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    let client: ReturnType<typeof createClient>;
    try { client = createClient(); } catch { return; }
    client.from("campaign_compendium_entries").select(CAMPAIGN_COMPENDIUM_COLUMNS).eq("campaign_id", campaignId).eq("status", "approved")
      .then(({ data }) => { if (active && Array.isArray(data)) setCampaignVehicles(vehiclesFromCompendium(data as CampaignCompendiumRow[])); });
    return () => { active = false; };
  }, [campaignId]);

  function built(): CprVehicle | null {
    const numbers = { sdp: Number(draft.sdp), seats: Number(draft.seats), speed_combat: Number(draft.speed_combat), speed_narrative: Number(draft.speed_narrative), cost: Number(draft.cost) };
    const name = draft.name.trim();
    if (!name || name.length > 80 || /[(),]/.test(name)) { setProblem("Dê um nome de até 80 caracteres, sem vírgulas ou parênteses."); return null; }
    const limits: Array<[keyof typeof numbers, number, string]> = [["sdp", 1000, "SDP"], ["seats", 50, "Assentos"], ["speed_combat", 100, "MOV"], ["speed_narrative", 2000, "Velocidade"], ["cost", 1000000, "Preço"]];
    for (const [key, max, label] of limits) {
      if (!Number.isInteger(numbers[key]) || numbers[key] < 0 || numbers[key] > max) { setProblem(`${label} vai de 0 a ${max.toLocaleString("pt-BR")}.`); return null; }
    }
    setProblem("");
    return { name, kind: draft.kind, ...numbers };
  }

  async function propose() {
    const vehicle = built();
    if (!vehicle) return;
    try {
      const { error } = await createClient().rpc("compendium_propose_entry", vehicleProposal(campaignId, vehicle, upgrades, draft.description));
      setNotice(error ? `Não foi possível enviar ao compêndio: ${error.message}` : `${vehicle.name} foi enviado ao compêndio para o Mestre revisar.`);
    } catch (problem) {
      setNotice(`Não foi possível enviar ao compêndio: ${problem instanceof Error ? problem.message : "sem conexão"}`);
    }
  }

  const list = (vehicles: CprVehicle[]) => <div className="inventory-items">{vehicles.map((vehicle) => <article className="inventory-item" key={`${vehicle.name}-${vehicle.cost}`}>
    <h3>{vehicle.name}</h3><p>{summary(vehicle)}</p>
    <div className="actions"><button className="quiet" type="button" disabled={!canEdit || busy} onClick={() => onAdd(vehicle, [])}>Adicionar {vehicle.name} ao inventário</button></div>
  </article>)}</div>;

  return <article className="generation-card">
    <p className="eyebrow">CYBERPUNK RED</p><h2>Veículos</h2>
    <p className="notice">Números do livro básico, a conferir com o Mestre. O veículo entra no inventário como item da categoria Veículo, com SDP, assentos e velocidades.</p>
    <details open><summary>Catálogo do livro ({CPR_VEHICLES.length})</summary>{list(CPR_VEHICLES)}</details>
    {campaignVehicles.length > 0 && <details open><summary>Aprovados no compêndio da campanha ({campaignVehicles.length})</summary>{list(campaignVehicles)}</details>}
    <details><summary>Criar veículo</summary>
      <div className="inventory-form">
        <label>Nome<input maxLength={80} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Moto Remendada" /></label>
        <label>Tipo<select value={draft.kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value })}>{kinds.map((kind) => <option key={kind}>{kind}</option>)}</select></label>
        {([["sdp", "SDP (pontos de estrutura)"], ["seats", "Assentos"], ["speed_combat", "MOV em combate"], ["speed_narrative", "Velocidade narrativa (km/h)"], ["cost", "Preço (eb)"]] as const).map(([key, label]) =>
          <label key={key}>{label}<input type="number" min={0} value={draft[key]} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} /></label>)}
        <fieldset><legend>Melhorias</legend>{CPR_VEHICLE_UPGRADES.map(([upgrade, price]) => <label className="inline-check" key={upgrade}>
          <input type="checkbox" checked={upgrades.includes(upgrade)} onChange={(event) => setUpgrades((current) => event.target.checked ? [...current, upgrade] : current.filter((item) => item !== upgrade))} />
          {upgrade} ({price.toLocaleString("pt-BR")}eb)
        </label>)}</fieldset>
        <label>Descrição para o compêndio<textarea rows={3} maxLength={4000} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
        {problem && <p className="notice" role="alert">{problem}</p>}
        <div className="actions">
          <button className="primary" type="button" disabled={!canEdit || busy} onClick={() => { const vehicle = built(); if (vehicle) onAdd(vehicle, upgrades); }}>Adicionar ao inventário</button>
          <button className="quiet" type="button" disabled={busy} onClick={() => void propose()}>Enviar ao compêndio</button>
        </div>
      </div>
    </details>
    {notice && <p role="status">{notice}</p>}
  </article>;
}
