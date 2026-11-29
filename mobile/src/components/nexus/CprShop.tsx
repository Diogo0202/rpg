import { useMemo, useState } from "react";
import { Crosshair, Cpu, ShieldHalf, X } from "lucide-react";
import { toast } from "sonner";
import { useNexus } from "@/lib/nexus/store";
import type { InventoryData, SheetData } from "@/lib/nexus/sheets";
import type { CyberwareEntry, CyberwarePicksRule, FieldValue, SheetTemplate } from "@/lib/sheet-template.ts";
import { SYSTEM_STARTERS } from "@/lib/system-starters.ts";
import {
  CPR_AMMO, CPR_ARMOR, CPR_BODY_REGIONS, CPR_QUALITIES, CPR_WEAPONS, armorItem, availableForRegion, implantBonuses,
  mergeImplantEffects, placeItem, regionStatus, rollHumanityLoss, sheetBonuses, weaponItem, weaponPrice,
  type CprBonus, type CprEffect, type CprRegion, type CprRegionId,
} from "@/lib/cpr-shop-data.ts";
import { Btn, Empty, Panel, Tag } from "./ui";

type Quality = (typeof CPR_QUALITIES)[number];
type Values = Record<string, FieldValue | undefined>;

const num = (value: FieldValue | undefined) => (typeof value === "number" && Number.isFinite(value) ? value : 0);

/** Uniform random in [0, 1) from the platform CSPRNG, so Humanity rolls do not rely on Math.random. */
function cryptoRandom(): number {
  const buffer = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buffer);
  return buffer[0]! / 4294967296;
}

function bonusLines(name: string): string[] {
  return implantBonuses(name).map((bonus: CprBonus) => {
    if (bonus.kind === "roll") return bonus.label;
    if (bonus.kind === "cor") return bonus.mode === "add" ? `COR +${bonus.value} (até ${bonus.cap ?? 10})` : `COR passa a ${bonus.value}`;
    if (bonus.kind === "sp") return `SP ${bonus.value}`;
    return bonus.text;
  });
}

function slotsText(entry: CyberwareEntry): string {
  if (entry.slots) return `${entry.slots} espaços`;
  const cost = entry.slot_cost ?? 1;
  return cost === 1 ? "usa 1 espaço" : `usa ${cost} espaços`;
}

function sameNumbers(a: Values, b: Values, keys: string[]) {
  return keys.every((key) => num(a[key]) === num(b[key]));
}

/** Simple original silhouette: a head, torso, arms and legs drawn as rounded shapes. */
function BodyMap({ onPick, counts }: { onPick: (id: CprRegionId) => void; counts: Record<string, number> }) {
  return <figure className="mx-auto w-full max-w-[220px]">
    <div className="relative aspect-[1/2] w-full">
      <svg viewBox="0 0 100 200" className="absolute inset-0 size-full text-ink-muted" role="img" aria-label="Silhueta do corpo com os locais de implante" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="1.2">
        <ellipse cx="50" cy="13" rx="8" ry="10" />
        <rect x="46" y="22" width="8" height="7" rx="2" />
        <rect x="34" y="29" width="32" height="62" rx="12" />
        <rect x="20" y="31" width="11" height="62" rx="5.5" />
        <rect x="69" y="31" width="11" height="62" rx="5.5" />
        <rect x="35" y="90" width="13" height="92" rx="6" />
        <rect x="52" y="90" width="13" height="92" rx="6" />
      </svg>
      {CPR_BODY_REGIONS.map((region) => <button key={region.id} type="button" aria-label={`Abrir ${region.label}`} title={region.label}
        className="absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-ink bg-primary text-[10px] font-bold text-primary-foreground shadow"
        style={{ left: `${region.x}%`, top: `${region.y}%` }} onClick={() => onPick(region.id)}>{counts[region.id] || ""}</button>)}
    </div>
  </figure>;
}

export function CprShop({ sheetId, onValues }: { sheetId: string; onValues?: (patch: Record<string, FieldValue>) => void }) {
  const { list, get, create, update } = useNexus();
  const sheet = get<SheetData>("character_sheets", sheetId);
  const data = sheet?.data;
  const isCpr = Boolean(data && ((data.system_key ?? "").startsWith("cyberpunk-red") || data.values?.sistema === "Cyberpunk RED"));
  const [tab, setTab] = useState<"implants" | "gear">("implants");
  const [region, setRegion] = useState<CprRegionId | null>(null);
  const [pending, setPending] = useState<CyberwareEntry | null>(null);
  const [spend, setSpend] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [qualities, setQualities] = useState<Record<string, Quality>>({});
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  const templateId = (data as { template_id?: unknown } | undefined)?.template_id;
  const stored = typeof templateId === "string" ? get<{ schema: SheetTemplate }>("system_templates", templateId) : undefined;
  // Local sheets have no stored template; they keep system_key, so fall back to the matching starter.
  const starter = typeof data?.system_key === "string" ? SYSTEM_STARTERS.find((item) => item.id === data.system_key) : undefined;
  const template = (stored?.data.schema ?? starter?.template) as SheetTemplate | undefined;
  const rule = template?.creation_rules?.find((item): item is CyberwarePicksRule => item.type === "cyberware_picks");
  const values = (data?.values ?? {}) as Values;
  const effects = (Array.isArray(data?.effects) ? data!.effects : []) as unknown as CprEffect[];
  const fieldIds = useMemo(() => new Set((template?.fields ?? []).map((field) => field.id)), [template]);
  const hasBonusFields = ["cor_implantes", "sp_cabeca", "sp_corpo"].every((id) => fieldIds.has(id));
  const hasMoney = fieldIds.has("eurodolares") || typeof values.eurodolares === "number";
  const inventoryCount = list<InventoryData>("character_inventory").filter((item) => item.data.sheet_id === sheetId).length;

  if (!sheet || !isCpr) return null;
  if (!rule) return <Panel title="Loja de implantes e armas"><Empty>Esta ficha não traz a regra de implantes. Abra a ficha em um modelo atualizado.</Empty></Panel>;

  const rawItems = values.implantes;
  const items = Array.isArray(rawItems) ? rawItems.filter((item): item is string => typeof item === "string") : [];
  const money = num(values.eurodolares);
  const bonuses = sheetBonuses(rule, values, effects);
  const outdated = hasBonusFields && (!sameNumbers(values, { cor_implantes: bonuses.cor_implantes, sp_cabeca: bonuses.sp_cabeca, sp_corpo: bonuses.sp_corpo }, ["cor_implantes", "sp_cabeca", "sp_corpo"])
    || JSON.stringify(effects.filter((effect) => effect.id?.startsWith("implante:")).map((effect) => effect.id).sort()) !== JSON.stringify(bonuses.effects.map((effect) => effect.id).sort()));

  /** Writes the new values (and the recomputed bonuses) to the sheet. */
  async function save(nextValues: Values, label: string) {
    const nextBonuses = sheetBonuses(rule!, nextValues, effects);
    const finalValues: Record<string, FieldValue> = {};
    for (const [key, value] of Object.entries(nextValues)) if (value !== undefined) finalValues[key] = value;
    if (hasBonusFields) {
      finalValues.cor_implantes = nextBonuses.cor_implantes;
      finalValues.sp_cabeca = nextBonuses.sp_cabeca;
      finalValues.sp_corpo = nextBonuses.sp_corpo;
    }
    const changes: Array<{ path: string[]; value: unknown }> = [{ path: ["values"], value: finalValues }];
    if (Array.isArray(data!.effects)) changes.push({ path: ["effects"], value: mergeImplantEffects(effects, nextBonuses.effects) });
    await update("character_sheets", sheetId, changes as never);
    onValues?.(finalValues);
    toast.success(label);
  }

  async function install(entry: CyberwareEntry, regionId: CprRegionId) {
    if (spend && hasMoney && money < entry.cost) { setError(`Faltam ${entry.cost - money} eb: você tem ${money} eb e o implante custa ${entry.cost} eb.`); return; }
    setBusy(true); setError("");
    try {
      const rolled = entry.dice ? rollHumanityLoss(entry.dice, cryptoRandom) : { rolls: [], total: entry.humanity_loss };
      const next: Values = { ...values, implantes: [...items, placeItem(entry.name, regionId)], humanidade: num(values.humanidade) - rolled.total };
      if (spend && hasMoney) next.eurodolares = money - entry.cost;
      await save(next, `${entry.name} instalado. Humanidade −${rolled.total}${rolled.rolls.length ? ` (${rolled.rolls.join(" + ")})` : ""}`);
      setPending(null);
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível instalar."); }
    finally { setBusy(false); }
  }

  async function removeAt(index: number, name: string) {
    if (!window.confirm(`Remover ${name}? A Humanidade perdida não volta.`)) return;
    setBusy(true); setError("");
    try { await save({ ...values, implantes: items.filter((_, i) => i !== index) }, `${name} removido. Humanidade não devolvida.`); }
    catch (e) { setError(e instanceof Error ? e.message : "Não foi possível remover."); }
    finally { setBusy(false); }
  }

  async function buy(row: { name: string; category: "weapon" | "armor" | "equipment"; notes: string; custom_values: Record<string, FieldValue> }, quantity: number, price: number) {
    if (spend && hasMoney && money < price) { toast.error(`Faltam ${price - money} eb para comprar ${row.name}.`); return; }
    setBusy(true);
    try {
      await create("character_inventory", {
        ...row, quantity, resource_cost: 0, damage_bonus: 0, damage_type: "superficial", protection: 0, acquired: true, equipped: false,
        sort_order: inventoryCount, sheet_id: sheetId,
      }, { dependsOnEntities: [["character_sheets", sheetId]] });
      if (spend && hasMoney) {
        await update("character_sheets", sheetId, [{ path: ["values"], value: { ...Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined)), eurodolares: money - price } }] as never);
        onValues?.({ eurodolares: money - price });
      }
      toast.success(`${row.name} comprado${spend && hasMoney ? `: −${price} eb` : ""}.`);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível comprar."); }
    finally { setBusy(false); }
  }

  const counts = Object.fromEntries(CPR_BODY_REGIONS.map((item) => [item.id, regionStatus(rule, items, item.id).installed.length]));
  const openRegion = region ? CPR_BODY_REGIONS.find((item) => item.id === region)! : null;

  const regionCard = (item: CprRegion) => {
    const status = regionStatus(rule, items, item.id);
    return <li key={item.id} className="parchment-inset p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="min-w-0 break-words font-semibold text-ink">{item.label}</h3>
        <Tag tone={status.open ? "forest" : "ink"}>{status.capacity === null ? (status.open ? "aberto" : "fechado") : `${status.used}/${status.capacity} espaços`}</Tag>
      </div>
      {status.installed.length === 0 ? <p className="mt-2 text-xs text-ink-muted">Nenhum implante.</p> : <ul className="mt-2 divide-y divide-border">
        {status.installed.map((placed) => <li key={placed.index} className="flex items-center justify-between gap-2 py-1">
          <span className="min-w-0 break-words text-sm text-ink">{placed.entry?.name ?? placed.item}</span>
          <Btn size="icon" variant="ghost" className="w-11 shrink-0" aria-label={`Remover ${placed.entry?.name ?? placed.item}`} title="Remover (a Humanidade não volta)" disabled={busy}
            onClick={() => void removeAt(placed.index, placed.entry?.name ?? placed.item)}><X className="size-4" aria-hidden /></Btn>
        </li>)}
      </ul>}
      <Btn variant="outline" size="sm" className="mt-2" aria-label={`Ver implantes de ${item.label}`} onClick={() => { setRegion(item.id); setPending(null); setError(""); }}>Ver implantes</Btn>
    </li>;
  };

  return <Panel title="Loja de implantes e armas" actions={<>
    <Btn variant={tab === "implants" ? "forest" : "outline"} role="tab" aria-selected={tab === "implants"} onClick={() => setTab("implants")}><Cpu className="size-4" aria-hidden />Implantes</Btn>
    <Btn variant={tab === "gear" ? "forest" : "outline"} role="tab" aria-selected={tab === "gear"} onClick={() => setTab("gear")}><Crosshair className="size-4" aria-hidden />Armas e armaduras</Btn>
  </>}>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm text-ink">
      <label className="tap flex items-center gap-2"><input type="checkbox" checked={spend} onChange={(event) => setSpend(event.target.checked)} />Descontar eurodólares</label>
      <span className="font-semibold">Saldo: {money} eb · Humanidade: {num(values.humanidade)}</span>
    </div>
    {!hasBonusFields && <p role="status" className="mb-3 text-sm text-ink">Esta ficha usa um modelo antigo, sem os campos de COR e SP de implantes. Os bônus numéricos não serão gravados; os efeitos de teste continuam.</p>}
    {error && !openRegion && <p role="alert" className="mb-3 text-sm text-destructive">{error}</p>}

    {tab === "implants" && <div className="space-y-4">
      {outdated && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm text-ink">
        <span>Os bônus gravados não batem com os implantes da lista.</span>
        <Btn variant="outline" size="sm" disabled={busy} onClick={() => { setBusy(true); void save(values, "Bônus recalculados.").catch((e) => toast.error(e instanceof Error ? e.message : "Falha ao recalcular.")).finally(() => setBusy(false)); }}>Recalcular bônus</Btn>
      </div>}
      <BodyMap onPick={(id) => { setRegion(id); setPending(null); setError(""); }} counts={counts} />
      <div className="grid gap-3 sm:grid-cols-2">
        {(["left", "right"] as const).map((side) => <ul key={side} className="space-y-3">{CPR_BODY_REGIONS.filter((item) => item.side === side).map(regionCard)}</ul>)}
      </div>
      {bonuses.notes.length > 0 && <div><h3 className="mb-1 text-sm font-semibold text-ink">Notas dos implantes</h3><ul className="space-y-1 text-xs text-ink-muted">{bonuses.notes.map((note) => <li key={note} className="break-words">{note}</li>)}</ul></div>}
    </div>}

    {tab === "gear" && <div className="space-y-5">
      {(["corpo a corpo", "pistola e SMG", "arma longa", "exótica"] as const).map((group) => <section key={group}>
        <h3 className="mb-2 font-semibold capitalize text-ink">{group}</h3>
        <ul className="divide-y divide-border">
          {CPR_WEAPONS.filter((weapon) => weapon.group === group).map((weapon) => {
            const quality = qualities[weapon.name] ?? "Padrão";
            const price = weaponPrice(weapon, quality);
            return <li key={weapon.name} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0 flex-1 basis-40">
                <p className="break-words font-semibold text-ink">{weapon.name}</p>
                <p className="text-xs text-ink-muted">Dano {weapon.damage} · ROF {weapon.rof}{weapon.magazine !== null ? ` · Pente ${weapon.magazine}` : ""}{weapon.note ? ` · ${weapon.note}` : ""}</p>
              </div>
              {weapon.group !== "exótica" && <select className="field-input w-28" aria-label={`Qualidade de ${weapon.name}`} value={quality} onChange={(event) => setQualities({ ...qualities, [weapon.name]: event.target.value as Quality })}>
                {CPR_QUALITIES.map((item) => <option key={item}>{item}</option>)}</select>}
              <Btn size="sm" disabled={busy} aria-label={`Comprar ${weapon.name}`} onClick={() => void buy(weaponItem(weapon, quality), 1, price)}>Comprar · {price} eb</Btn>
            </li>;
          })}
        </ul>
      </section>)}
      <section>
        <h3 className="mb-2 font-semibold text-ink">Munição e granadas</h3>
        <ul className="divide-y divide-border">
          {CPR_AMMO.map((ammo) => {
            const quantity = quantities[ammo.name] ?? 1;
            const price = ammo.cost * quantity;
            return <li key={ammo.name} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0 flex-1 basis-40"><p className="break-words font-semibold text-ink">{ammo.name}</p><p className="text-xs text-ink-muted">{ammo.cost} eb por {ammo.per} · {ammo.note}</p></div>
              <input className="field-input w-20" type="number" min={1} max={999} step={1} aria-label={`Quantidade de ${ammo.name}`} value={quantity}
                onChange={(event) => setQuantities({ ...quantities, [ammo.name]: Math.min(999, Math.max(1, Math.floor(Number(event.target.value)) || 1)) })} />
              <Btn size="sm" disabled={busy} aria-label={`Comprar ${ammo.name}`} onClick={() => void buy({ name: ammo.name, category: "equipment", notes: `${ammo.note} (cada unidade: ${ammo.per})`, custom_values: { cp_custo_eb: ammo.cost } }, quantity, price)}>Comprar · {price} eb</Btn>
            </li>;
          })}
        </ul>
      </section>
      <section>
        <h3 className="flex items-center gap-2 font-semibold text-ink"><ShieldHalf className="size-4" aria-hidden />Armaduras</h3>
        <p className="mb-2 text-xs text-ink-muted">Números a conferir no livro.</p>
        <ul className="divide-y divide-border">
          {CPR_ARMOR.map((armor) => <li key={armor.name} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0 flex-1 basis-40"><p className="break-words font-semibold text-ink">{armor.name}</p><p className="text-xs text-ink-muted">SP {armor.sp}{armor.penalty ? ` · penalidade ${armor.penalty}` : ""}</p></div>
            <Btn size="sm" disabled={busy} aria-label={`Comprar ${armor.name}`} onClick={() => void buy(armorItem(armor), 1, armor.cost)}>Comprar · {armor.cost} eb</Btn>
          </li>)}
        </ul>
      </section>
    </div>}

    {openRegion && <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center" role="dialog" aria-modal="true" aria-label={`Implantes: ${openRegion.label}`}>
      <div className="parchment max-h-[88vh] w-full max-w-lg overflow-y-auto overflow-x-hidden p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="min-w-0 break-words text-lg font-semibold text-ink">{openRegion.label}</h3>
          <Btn size="icon" variant="ghost" className="w-11 shrink-0" aria-label="Fechar" onClick={() => { setRegion(null); setPending(null); setError(""); }}><X className="size-4" aria-hidden /></Btn>
        </div>
        {error && <p role="alert" className="mb-3 text-sm text-destructive">{error}</p>}
        {pending ? <div className="space-y-3 text-sm text-ink">
          <p>Instalar <strong>{pending.name}</strong> em {openRegion.label} por {pending.cost} eb{spend ? "" : " (sem descontar)"}? Perda de Humanidade: {pending.dice ? `${pending.dice} (rolada agora)` : pending.humanity_loss}.</p>
          <div className="flex gap-2"><Btn disabled={busy} onClick={() => void install(pending, openRegion.id)}>Confirmar instalação</Btn><Btn variant="ghost" disabled={busy} onClick={() => { setPending(null); setError(""); }}>Voltar</Btn></div>
        </div> : <ul className="divide-y divide-border">
          {availableForRegion(rule, items, openRegion.id).map(({ entry, blocked }) => <li key={entry.name} className="py-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1 basis-40">
                <p className="break-words font-semibold text-ink">{entry.name}</p>
                <p className="text-xs text-ink-muted">{entry.cost} eb · Humanidade {entry.dice ?? entry.humanity_loss} · {slotsText(entry)}</p>
                {bonusLines(entry.name).map((line) => <p key={line} className="break-words text-xs text-ink">{line}</p>)}
                {blocked && <p className="mt-1 text-xs text-destructive">{blocked}</p>}
              </div>
              <Btn size="sm" disabled={Boolean(blocked) || busy} aria-label={`Instalar ${entry.name}`} onClick={() => { setPending(entry); setError(""); }}>Instalar</Btn>
            </div>
          </li>)}
        </ul>}
      </div>
    </div>}
  </Panel>;
}
