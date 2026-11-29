"use client";

import { useEffect, useRef, useState } from "react";

import { normalizeCharacter, useCharacterSession, type CharacterEffect, type SessionCharacter } from "../lib/character-session";
import { CPR_CYBERWARE } from "../lib/cpr-creation-data";
import {
  availableForRegion, armorItem, CPR_AMMO, CPR_ARMOR, CPR_BODY_REGIONS, CPR_QUALITIES, CPR_WEAPONS, CPR_IMPLANT_EFFECT_PREFIX,
  implantBonuses, mergeImplantEffects, parseHumanityDice, placeImplants, placeItem, regionStatus, sheetBonuses, weaponItem, weaponPrice,
  type CprBonus, type CprRegionId, type CprWeapon, type PlacedImplant,
} from "../lib/cpr-shop-data";
import { CYBERWARE_INSTALL_LABELS, splitPlacement } from "../lib/cyberware";
import type { CyberwareEntry, CyberwarePicksRule, FieldValue, SheetTemplate } from "../lib/sheet-template";
import { createClient } from "../lib/supabase/client";
import { authenticatedPost } from "./character-effects-panel";
import styles from "./cpr-shop-panel.module.css";

type Rule = Parameters<typeof placeImplants>[0];
type Quality = (typeof CPR_QUALITIES)[number];
type Dialog = { kind: "install"; entry: CyberwareEntry; region: CprRegionId } | { kind: "remove"; placed: PlacedImplant; region: CprRegionId };
type Values = Record<string, unknown>;
type Purchase = { name: string; category: "weapon" | "armor" | "equipment"; notes: string; custom_values: Record<string, FieldValue>; quantity: number };

const FALLBACK_RULE: Rule = { catalog: CPR_CYBERWARE, allow_homebrew: true };
// Fields the v2 model adds for implants; v1 sheets lack them.
const V2_IDS = ["cor_implantes", "cor_total", "sp_cabeca", "sp_corpo"];
const CPR_LABEL = "Cyberpunk RED";
const GROUP_LABELS: Record<CprWeapon["group"], string> = { "corpo a corpo": "Corpo a corpo", "pistola e SMG": "Pistolas e SMG", "arma longa": "Armas longas", "exótica": "Armas exóticas" };

const num = (value: unknown): number | null => typeof value === "number" && Number.isFinite(value) ? value : null;
const stringList = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
const regionLabel = (id: CprRegionId) => CPR_BODY_REGIONS.find((region) => region.id === id)?.label ?? id;
const signed = (value: number) => value >= 0 ? `+${value}` : `−${Math.abs(value)}`;

/** Human text for what an implant adds to the sheet. */
function bonusText(bonus: CprBonus): string {
  if (bonus.kind === "roll") return bonus.label;
  if (bonus.kind === "cor") return bonus.mode === "add" ? `COR +${bonus.value} (até ${bonus.cap ?? 10})` : `COR passa a ${bonus.value}`;
  if (bonus.kind === "sp") return `SP ${bonus.value} cabeça e corpo`;
  return bonus.text;
}

/** Comparable signature of the shop's own effects, ignoring the on/off switch. */
function effectSignature(effects: Array<Pick<CharacterEffect, "id" | "delta" | "applies_to_tags">>): string {
  return effects.filter((effect) => effect.id.startsWith(CPR_IMPLANT_EFFECT_PREFIX))
    .map((effect) => `${effect.id}|${effect.delta}|${effect.applies_to_tags.join(",")}`).sort().join(";");
}

export function CprShopPanel({ campaignId, canEdit }: { campaignId: string; canEdit: boolean }) {
  const { character, acceptSavedCharacter } = useCharacterSession();
  const charRef = useRef(character);
  charRef.current = character;
  const [tab, setTab] = useState<"implantes" | "armas">("implantes");
  const [rule, setRule] = useState<Rule>(FALLBACK_RULE);
  const [fieldIds, setFieldIds] = useState<Set<string> | null>(null);
  const [region, setRegion] = useState<CprRegionId | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [payMoney, setPayMoney] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<string[]>([]);
  const [qualities, setQualities] = useState<Record<string, Quality>>({});
  const [ammoQty, setAmmoQty] = useState<Record<string, number>>({});

  // Load the approved template: it carries the cyberware rule and the field ids of the model version.
  useEffect(() => {
    setRule(FALLBACK_RULE); setFieldIds(null); setRegion(null); setDialog(null); setResult([]); setMessage("");
    if (!character) return;
    let active = true;
    const id = character.id;
    void (async () => {
      try {
        const client = createClient();
        const { data: sheet } = await client.from("character_sheets").select("template_id").eq("id", id).eq("campaign_id", campaignId).single();
        if (!sheet) return;
        const { data: template } = await client.from("system_templates").select("schema").eq("id", sheet.template_id).eq("campaign_id", campaignId).eq("status", "approved").single();
        const schema = template?.schema as SheetTemplate | undefined;
        if (!active || !schema) return;
        const found = schema.creation_rules?.find((item): item is CyberwarePicksRule => item.type === "cyberware_picks");
        if (found) setRule(found);
        if (Array.isArray(schema.fields)) setFieldIds(new Set(schema.fields.map((field) => field.id)));
      } catch { /* The fallback rule keeps the shop usable. */ }
    })();
    return () => { active = false; };
  }, [campaignId, character?.id]);

  useEffect(() => {
    if (!dialog) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape" && !busy) setDialog(null); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [dialog, busy]);

  if (!character) return <section className="content generation-card"><h2>Loja</h2><p>Selecione uma ficha salva na barra da sessão.</p></section>;
  const values = character.values as Values;
  const isCpr = Boolean(character.systemKey?.startsWith("cyberpunk-red")) || values.sistema === CPR_LABEL;
  if (!isCpr) return <section className="content generation-card"><h2>Loja</h2><p>A loja de implantes e armas é de Cyberpunk RED. Selecione uma ficha desse sistema.</p></section>;

  const hasV2 = V2_IDS.every((id) => fieldIds ? fieldIds.has(id) : id in values);
  const items = stringList(values.implantes);
  const humanity = num(values.humanidade);
  const money = num(values.eurodolares);
  const cor = num(values.cor) ?? 0;
  const corTotal = num(values.cor_total) ?? cor + (num(values.cor_implantes) ?? 0);
  const expected = sheetBonuses(rule, values as Record<string, FieldValue | undefined>, character.effects);
  const storedSp = [num(values.sp_cabeca) ?? 0, num(values.sp_corpo) ?? 0];
  const stale = (hasV2 && ((num(values.cor_implantes) ?? 0) !== expected.cor_implantes || storedSp[0] !== expected.sp_cabeca || storedSp[1] !== expected.sp_corpo))
    || effectSignature(character.effects) !== effectSignature(expected.effects);

  /** Sheet values and effects with the implant bonuses recomputed from the implant list. */
  function applyBonuses(nextValues: Values, effects: CharacterEffect[]) {
    const bonuses = sheetBonuses(rule, nextValues as Record<string, FieldValue | undefined>, effects);
    const out: Values = { ...nextValues };
    if (hasV2) { out.cor_implantes = bonuses.cor_implantes; out.sp_cabeca = bonuses.sp_cabeca; out.sp_corpo = bonuses.sp_corpo; }
    return { values: out, effects: mergeImplantEffects(effects, bonuses.effects) as CharacterEffect[], bonuses };
  }

  /** Optimistic-lock save against the newest copy of the sheet (same pattern as the effects panel). */
  async function commit(build: (current: SessionCharacter) => { values: Values; effects: CharacterEffect[] }, selectedId: string): Promise<SessionCharacter> {
    const current = charRef.current;
    if (!current || current.id !== selectedId) throw new Error("A ficha selecionada mudou. Tente de novo.");
    const next = build(current);
    const { data, error } = await createClient().from("character_sheets")
      .update({ values: next.values, effects: next.effects }).eq("id", current.id).eq("campaign_id", campaignId).eq("version", current.version)
      .select("id,name,version,values,effects").maybeSingle();
    if (error || !data) throw new Error("Não foi possível salvar. Atualize a ficha se ela mudou em outra sessão.");
    const saved: SessionCharacter = { ...(data as SessionCharacter), systemKey: current.systemKey };
    charRef.current = normalizeCharacter(saved);
    acceptSavedCharacter(saved);
    return saved;
  }

  function requireMoney(price: number) {
    const have = num(charRef.current?.values.eurodolares);
    if (have === null) throw new Error("A ficha não tem eurodólares numéricos para descontar.");
    if (have < price) throw new Error(`Eurodólares insuficientes: a ficha tem ${have} e o custo é ${price}.`);
    return have;
  }

  async function run(task: () => Promise<void>) {
    setBusy(true); setMessage(""); setResult([]);
    try { await task(); } catch (error) { setMessage(error instanceof Error ? error.message : "Falha ao salvar."); } finally { setBusy(false); setDialog(null); }
  }

  function install(entry: CyberwareEntry, target: CprRegionId) {
    const selectedId = character!.id;
    return run(async () => {
      if (payMoney) requireMoney(entry.cost);
      // Table implants without dice (homebrew) lose their fixed value.
      let loss = { rolls: [] as number[], total: entry.humanity_loss };
      if (parseHumanityDice(entry.dice)) {
        loss = await authenticatedPost("/api/v1/system-rolls/cyberpunk-red/humanity-loss", { dice: entry.dice, implant: entry.name }) as typeof loss;
      }
      let applied: ReturnType<typeof applyBonuses> | null = null;
      const saved = await commit((current) => {
        const next: Values = { ...current.values, implantes: [...stringList(current.values.implantes), placeItem(entry.name, target)] };
        const before = num(current.values.humanidade);
        // Humanity may go below zero: that is extreme cyberpsychosis in the book.
        if (before !== null) next.humanidade = before - loss.total;
        if (payMoney) next.eurodolares = requireMoney(entry.cost) - entry.cost;
        applied = applyBonuses(next, current.effects);
        return applied;
      }, selectedId);
      const half = parseHumanityDice(entry.dice)?.half ? ", metade arredondada para baixo" : "";
      const lines = [loss.rolls.length ? `Humanidade −${loss.total} (rolou ${loss.rolls.join(" e ")}${half}).`
        : loss.total ? `Humanidade −${loss.total} (valor fixo).` : "Este implante não custa Humanidade."];
      const now = num(saved.values.humanidade);
      if (now !== null) lines.push(`Humanidade agora ${now}, EMP atual ${Math.floor(now / 10)}.`);
      if (payMoney) lines.push(`Eurodólares: ${num(saved.values.eurodolares) ?? 0} (−${entry.cost}).`);
      lines.push(...bonusSummary(applied));
      setResult([`${entry.name} instalado em ${regionLabel(target)}.`, ...lines]);
    });
  }

  function bonusSummary(applied: ReturnType<typeof applyBonuses> | null): string[] {
    if (!applied) return [];
    const { bonuses } = applied;
    const lines: string[] = [];
    if (hasV2) lines.push(`COR total ${cor + bonuses.cor_implantes}${bonuses.cor_implantes ? ` (${signed(bonuses.cor_implantes)} dos implantes)` : ""}, SP ${bonuses.sp_corpo}.`);
    if (bonuses.effects.length) lines.push(`Bônus em rolagens: ${bonuses.effects.map((effect) => effect.label).join("; ")}.`);
    return lines;
  }

  function removeImplant(placed: PlacedImplant, target: CprRegionId) {
    const selectedId = character!.id;
    return run(async () => {
      let applied: ReturnType<typeof applyBonuses> | null = null;
      await commit((current) => {
        const list = stringList(current.values.implantes);
        const at = list.indexOf(placed.item);
        if (at < 0) throw new Error("O implante já não está na ficha. Atualize as fichas.");
        applied = applyBonuses({ ...current.values, implantes: list.filter((_, index) => index !== at) }, current.effects);
        return applied;
      }, selectedId);
      setResult([`${splitPlacement(placed.item).name} removido de ${regionLabel(target)}.`, "A Humanidade perdida não volta, e o dinheiro não é devolvido.", ...bonusSummary(applied)]);
    });
  }

  function recalc() {
    const selectedId = character!.id;
    return run(async () => {
      let applied: ReturnType<typeof applyBonuses> | null = null;
      await commit((current) => { applied = applyBonuses(current.values, current.effects); return applied; }, selectedId);
      setResult(["Bônus recalculados a partir dos implantes da ficha.", ...bonusSummary(applied)]);
    });
  }

  function buy(purchase: Purchase, price: number) {
    const selectedId = character!.id;
    return run(async () => {
      const have = requireMoney(price);
      await commit((current) => ({ values: { ...current.values, eurodolares: requireMoney(price) - price }, effects: current.effects }), selectedId);
      const { error, data } = await createClient().from("character_inventory").insert({
        sheet_id: selectedId, campaign_id: campaignId, name: purchase.name, category: purchase.category, quantity: purchase.quantity,
        resource_cost: 0, damage_bonus: 0, protection: 0, damage_type: "superficial", notes: purchase.notes, acquired: true, sort_order: 0,
        custom_values: purchase.custom_values,
      }).select("id");
      if (error || !data?.length) {
        // Give the money back when the item did not reach the inventory.
        try { await commit((current) => ({ values: { ...current.values, eurodolares: (num(current.values.eurodolares) ?? 0) + price }, effects: current.effects }), selectedId); } catch { /* reported below */ }
        throw new Error("Não foi possível guardar o item no inventário. O valor foi devolvido, confira os eurodólares da ficha.");
      }
      setResult([`${purchase.name} entrou no inventário.`, `Eurodólares: ${have - price} (−${price}).`]);
    });
  }

  const status = region ? regionStatus(rule, items, region) : null;
  const options = region ? availableForRegion(rule, items, region) : [];
  const sides = (["left", "right"] as const).map((side) => CPR_BODY_REGIONS.filter((item) => item.side === side).sort((a, b) => a.y - b.y));
  const rowCount = Math.max(...sides.map((list) => list.length));
  const lockedReason = !canEdit ? "Sem permissão para editar esta ficha." : "";

  function bonusLines(name: string) {
    const lines = implantBonuses(name).map(bonusText);
    return lines.length ? <ul className={styles.bonus}>{lines.map((line) => <li key={line}>{line}</li>)}</ul> : null;
  }

  function removalBlock(placed: PlacedImplant, target: CprRegionId): string | null {
    const info = regionStatus(rule, items, target);
    const isFoundation = Boolean(info.region.foundation) && placed.entry?.name.toLowerCase() === info.region.foundation!.toLowerCase();
    const foundations = info.installed.filter((other) => info.region.foundation && other.entry?.name.toLowerCase() === info.region.foundation.toLowerCase());
    if (isFoundation && foundations.length === 1 && info.installed.length > 1) return "Remova antes as opções instaladas nesta região.";
    return null;
  }

  const summary = <ul className={styles.summary} aria-label="Resumo da ficha">
    <li>Humanidade<b>{humanity ?? "?"}</b></li>
    <li>EMP atual<b>{humanity === null ? "?" : Math.floor(humanity / 10)}</b></li>
    <li>Eurodólares<b>{money ?? "?"}</b></li>
    <li>COR total<b>{corTotal}</b></li>
    <li>SP cabeça / corpo<b>{hasV2 ? `${storedSp[0]} / ${storedSp[1]}` : "?"}</b></li>
  </ul>;

  const dialogEntry = dialog?.kind === "install" ? dialog.entry : null;
  return <section className={`content ${styles.panel}`} aria-busy={busy}>
    <article className={styles.card}>
      <p className={styles.eyebrow}>LOJA DE {character.name.toUpperCase()}</p>
      <h2>Implantes, armas e armaduras</h2>
      {summary}
      {!hasV2 && <p className={styles.warn}>Esta ficha usa o modelo v1, sem COR dos implantes nem SP. Peça ao mestre para aprovar o modelo v2 para aplicar esses bônus. Humanidade, eurodólares e a lista de implantes continuam funcionando.</p>}
      {lockedReason && <p className={styles.warn}>{lockedReason}</p>}
      {stale && canEdit && <div className={styles.warn}>Os bônus gravados na ficha diferem dos implantes instalados.
        <div className={styles.actions}><button type="button" className={styles.button} disabled={busy} onClick={() => void recalc()}>Recalcular bônus</button></div></div>}
      <div className={styles.tabs} role="group" aria-label="Seções da loja">
        <button type="button" className={styles.tab} aria-pressed={tab === "implantes"} onClick={() => setTab("implantes")}>Implantes</button>
        <button type="button" className={styles.tab} aria-pressed={tab === "armas"} onClick={() => setTab("armas")}>Armas e armaduras</button>
      </div>
      {message && <p className={styles.warn} role="alert">{message}</p>}
      {result.length > 0 && <div className={styles.status} role="status">{result.map((line) => <p key={line} style={{ margin: "2px 0" }}>{line}</p>)}</div>}
    </article>

    {tab === "implantes" && <>
      <article className={styles.card}>
        <h3>Mapa do corpo</h3>
        <p className={styles.note}>Escolha uma região para ver o que cabe nela.</p>
        <div className={styles.map}>
          <svg className={styles.mapSvg} viewBox="0 0 250 280" role="img" aria-label="Silhueta humana com as doze regiões de implantes">
            <g transform="translate(75 0)">
              <circle className={styles.silhouette} cx="50" cy="22" r="14" />
              <rect className={styles.silhouette} x="45" y="34" width="10" height="14" rx="3" />
              <rect className={styles.silhouette} x="30" y="46" width="40" height="96" rx="12" />
              <rect className={styles.silhouette} x="18" y="50" width="13" height="104" rx="6" />
              <rect className={styles.silhouette} x="69" y="50" width="13" height="104" rx="6" />
              <rect className={styles.silhouette} x="34" y="138" width="15" height="136" rx="7" />
              <rect className={styles.silhouette} x="51" y="138" width="15" height="136" rx="7" />
            </g>
            {sides.map((list, sideIndex) => list.map((item, index) => {
              const ax = 75 + item.x;
              const ay = item.y * 2.8;
              const cardY = (index + 0.5) / rowCount * 280;
              const cardX = sideIndex === 0 ? 74 : 176;
              const installed = regionStatus(rule, items, item.id).installed.length > 0;
              return <g key={item.id}>
                <line className={styles.connector} x1={cardX} y1={cardY} x2={ax} y2={ay} />
                <circle className={`${styles.anchor} ${installed ? styles.anchorOn : ""} ${region === item.id ? styles.anchorSel : ""}`} cx={ax} cy={ay} r="3.4" />
              </g>;
            }))}
          </svg>
          {sides.map((list, sideIndex) => <div key={sideIndex} className={`${styles.col} ${sideIndex === 0 ? styles.colLeft : styles.colRight}`}>
            {list.map((item) => {
              const info = regionStatus(rule, items, item.id);
              const slots = !info.open ? "fechado" : info.capacity !== null ? `${info.used}/${info.capacity} espaços` : `${info.installed.length} item(ns)`;
              return <button key={item.id} type="button" className={styles.region} aria-pressed={region === item.id} onClick={() => setRegion(item.id)}>
                <span className={styles.regionHead}><b>{item.label}</b><small>{slots}</small></span>
                {info.installed.length
                  ? <ul className={styles.regionList}>{info.installed.map((placed) => <li key={placed.index}>{splitPlacement(placed.item).name}</li>)}</ul>
                  : <span className={styles.empty}>{info.open ? "Vazio" : `Sem ${item.foundation}`}</span>}
              </button>;
            })}
          </div>)}
        </div>
      </article>

      {region && status && <article className={styles.card} aria-live="polite">
        <h3>{status.region.label}</h3>
        <p className={styles.meta}>{status.open ? (status.capacity !== null ? `${status.used} de ${status.capacity} espaços usados.` : "Sem limite de espaços.") : `Instale ${status.region.foundation} para abrir esta região.`}</p>
        {status.installed.length > 0 && <>
          <h4 style={{ margin: "12px 0 0", font: "700 13px Georgia, serif" }}>Instalados</h4>
          <ul className={styles.rows}>{status.installed.map((placed) => {
            const block = removalBlock(placed, region);
            return <li className={styles.row} key={placed.index}>
              <div><h4>{splitPlacement(placed.item).name}</h4>{placed.entry && bonusLines(placed.entry.name)}{block && <p className={styles.reason}>{block}</p>}</div>
              <button type="button" className={styles.button} disabled={busy || !canEdit || Boolean(block)} onClick={() => setDialog({ kind: "remove", placed, region })}>Remover</button>
            </li>;
          })}</ul>
        </>}
        <h4 style={{ margin: "14px 0 0", font: "700 13px Georgia, serif" }}>Disponíveis nesta região</h4>
        <ul className={styles.rows}>{options.map(({ entry, blocked }) => <li className={styles.row} key={entry.name} data-blocked={Boolean(blocked)}>
          <div>
            <h4>{entry.name}</h4>
            <p className={styles.meta}>{entry.cost} eb · {CYBERWARE_INSTALL_LABELS[entry.install]} · Humanidade {entry.dice && entry.dice !== "0" ? entry.dice : "nenhuma"} · {entry.slots ? `abre ${entry.slots} espaços` : `${entry.slot_cost ?? 1} espaço(s)`}</p>
            {bonusLines(entry.name)}
            {blocked && <p className={styles.reason}>{blocked}</p>}
          </div>
          <button type="button" className={styles.primary} disabled={Boolean(blocked) || busy || !canEdit} onClick={() => setDialog({ kind: "install", entry, region })}>Instalar</button>
        </li>)}</ul>
        {options.length === 0 && <p className={styles.note}>Nenhum implante do catálogo cabe nesta região.</p>}
      </article>}
    </>}

    {tab === "armas" && <article className={styles.card}>
      <h3>Armas</h3>
      <p className={styles.note}>Preços do Arsenal (livro pp. 340-349). Qualidade Ruim e Excelente mudam o preço; armas exóticas só existem na qualidade Padrão. Cada compra desconta os eurodólares da ficha.</p>
      {(Object.keys(GROUP_LABELS) as CprWeapon["group"][]).map((group) => <div className={styles.group} key={group}>
        <h3>{GROUP_LABELS[group]}</h3>
        <ul className={styles.rows}>{CPR_WEAPONS.filter((weapon) => weapon.group === group).map((weapon) => {
          const quality: Quality = weapon.group === "exótica" ? "Padrão" : qualities[weapon.name] ?? "Padrão";
          const price = weaponPrice(weapon, quality);
          return <li className={styles.row} key={weapon.name}>
            <div>
              <h4>{weapon.name}</h4>
              <p className={styles.meta}>Dano {weapon.damage === "—" ? "especial" : weapon.damage} · ROF {weapon.rof} · {weapon.hands} mão(s){weapon.magazine !== null ? ` · pente ${weapon.magazine}` : ""}{weapon.concealable ? " · ocultável" : ""}</p>
              {weapon.note && <p className={styles.meta}>{weapon.note}</p>}
              <div className={styles.form} style={{ marginTop: 6 }}>
                <label>Qualidade<select value={quality} disabled={weapon.group === "exótica"} onChange={(event) => setQualities({ ...qualities, [weapon.name]: event.target.value as Quality })}>
                  {CPR_QUALITIES.map((option) => <option key={option} value={option}>{option}</option>)}</select></label>
              </div>
            </div>
            <div><p className={styles.price}>{price} eb</p>
              <button type="button" className={styles.primary} disabled={busy || !canEdit} onClick={() => void buy({ ...weaponItem(weapon, quality), quantity: 1 }, price)}>Comprar</button></div>
          </li>;
        })}</ul>
      </div>)}

      <div className={styles.group}>
        <h3>Munição</h3>
        <p className={styles.note}>Munição comum vem em pacotes de 10; granadas e foguetes são por unidade. O preço vale por pacote ou unidade.</p>
        <ul className={styles.rows}>{CPR_AMMO.map((ammo) => {
          const quantity = ammoQty[ammo.name] ?? 1;
          const valid = Number.isInteger(quantity) && quantity >= 1 && quantity <= 99;
          const price = ammo.cost * (valid ? quantity : 0);
          return <li className={styles.row} key={ammo.name}>
            <div>
              <h4>{ammo.name}</h4>
              <p className={styles.meta}>{ammo.cost} eb por {ammo.per === "1" ? "unidade" : `${ammo.per} projéteis`} · {ammo.note}</p>
              <div className={styles.form} style={{ marginTop: 6 }}>
                <label>Quantidade<input type="number" min={1} max={99} value={quantity} onChange={(event) => setAmmoQty({ ...ammoQty, [ammo.name]: Number(event.target.value) })} /></label>
              </div>
            </div>
            <div><p className={styles.price}>{price} eb</p>
              <button type="button" className={styles.primary} disabled={busy || !canEdit || !valid} onClick={() => void buy({
                name: ammo.name, category: "equipment", quantity, notes: `${ammo.note}. ${ammo.per === "1" ? "Por unidade" : `Pacote de ${ammo.per} projéteis`}.`,
                custom_values: { cp_custo_eb: ammo.cost },
              }, price)}>Comprar</button></div>
          </li>;
        })}</ul>
      </div>

      <div className={styles.group}>
        <h3>Armaduras</h3>
        <p className={styles.warn}>Números a conferir no livro: as armaduras não constam no Arsenal nem nos manuais da mesa.</p>
        <ul className={styles.rows}>{CPR_ARMOR.map((armor) => <li className={styles.row} key={armor.name}>
          <div><h4>{armor.name}</h4><p className={styles.meta}>SP {armor.sp}{armor.penalty ? ` · penalidade ${armor.penalty} em REF, DES e MOV` : " · sem penalidade"}</p></div>
          <div><p className={styles.price}>{armor.cost} eb</p>
            <button type="button" className={styles.primary} disabled={busy || !canEdit} onClick={() => void buy({ ...armorItem(armor), quantity: 1 }, armor.cost)}>Comprar</button></div>
        </li>)}</ul>
      </div>
    </article>}

    {dialog && <div className={styles.overlay} onClick={() => { if (!busy) setDialog(null); }}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="cpr-dialog-title" onClick={(event) => event.stopPropagation()}>
        {dialog.kind === "install" && dialogEntry ? <>
          <h3 id="cpr-dialog-title">Instalar {dialogEntry.name}?</h3>
          <dl>
            <dt>Região</dt><dd>{regionLabel(dialog.region)}</dd>
            <dt>Preço</dt><dd>{dialogEntry.cost} eb</dd>
            <dt>Instalação</dt><dd>{CYBERWARE_INSTALL_LABELS[dialogEntry.install]}</dd>
            <dt>Humanidade</dt><dd>{dialogEntry.dice && dialogEntry.dice !== "0" ? `rola ${dialogEntry.dice} e perde o total` : "nenhuma perda"}</dd>
          </dl>
          <label className={styles.check}><input type="checkbox" checked={payMoney} onChange={(event) => setPayMoney(event.target.checked)} />Descontar eurodólares</label>
          {payMoney && money !== null && money < dialogEntry.cost && <p className={styles.warn}>Eurodólares insuficientes: a ficha tem {money}.</p>}
          <div className={styles.actions}>
            <button type="button" className={styles.primary} autoFocus disabled={busy} onClick={() => void install(dialogEntry, dialog.region)}>{busy ? "Instalando..." : "Confirmar"}</button>
            <button type="button" className={styles.button} disabled={busy} onClick={() => setDialog(null)}>Cancelar</button>
          </div>
        </> : dialog.kind === "remove" ? <>
          <h3 id="cpr-dialog-title">Remover {splitPlacement(dialog.placed.item).name}?</h3>
          <p className={styles.note}>A Humanidade perdida na instalação não volta e o dinheiro não é devolvido. Os bônus da ficha são recalculados.</p>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} autoFocus disabled={busy} onClick={() => void removeImplant(dialog.placed, dialog.region)}>{busy ? "Removendo..." : "Remover"}</button>
            <button type="button" className={styles.button} disabled={busy} onClick={() => setDialog(null)}>Cancelar</button>
          </div>
        </> : null}
      </div>
    </div>}
  </section>;
}
