"use client";

import { useEffect, useRef, useState } from "react";

import { morkBorgDice, morkBorgResult } from "@dice3d/mork-borg";
import { applyChange, type FollowUp, type Run } from "../../shared/rules/mork-borg/actions.ts";
import type { CalendarDie, MiseryCalendar } from "../../shared/rules/mork-borg/contracts.ts";
import { DiceNeeded, streamDice, type DiceStreams } from "../../shared/rules/mork-borg/dice.ts";
import { newCalendar, readCalendar } from "../../shared/rules/mork-borg/miseries.ts";
import { characterFromValues } from "../../shared/rules/mork-borg/sheet.ts";
import { buildChronicleContext, chronicleActivityLabel, newRollKey, withChronicle, type ChronicleActivityStatus } from "../lib/chronicle-context";
import type { SessionCharacter } from "../lib/character-session";
import { saveSheetValues } from "../lib/sheet-adjustments";
import { authenticatedPostWithChronicle } from "./character-effects-panel";
import { DiceTrayOverlay, type TrayRoll } from "./dice-tray";
import { MorkBorgBoard } from "./mork-borg-board";
import { CalendarPanel, EncounterPanel, HistoryPanel, type Entry } from "./mork-borg-table";
import styles from "./mork-borg.module.css";

const calendarKey = (campaignId: string | undefined) => `mork-borg-calendario:${campaignId ?? "sem-campanha"}`;

/** O calendário é da mesa, não da ficha. Fica neste navegador até existir lugar na campanha. */
function useCalendar(campaignId: string | undefined) {
  const [calendar, setCalendar] = useState<MiseryCalendar>(() => newCalendar(20));
  useEffect(() => {
    let stored: string | null = null;
    try { stored = window.localStorage.getItem(calendarKey(campaignId)); } catch { /* Navegação privada: começa do zero. */ }
    setCalendar(readCalendar(stored) ?? newCalendar(20));
  }, [campaignId]);
  const save = (next: MiseryCalendar) => {
    setCalendar(next);
    try { window.localStorage.setItem(calendarKey(campaignId), JSON.stringify(next)); } catch { /* Vale só até fechar a página. */ }
  };
  return [calendar, save] as const;
}

/**
 * MÖRK BORG na sessão. O servidor sorteia as faces, as regras de `shared/` decidem o resultado e a
 * ficha é gravada inteira, com a versão esperada. Se a gravação falhar, a rolagem não vale.
 */
export function MorkBorgRollPanel({ character, campaignId, onSheet }: {
  character: SessionCharacter; campaignId?: string; onSheet: (character: SessionCharacter) => void;
}) {
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [history, setHistory] = useState<Entry[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tray, setTray] = useState<TrayRoll | null>(null);
  const [calendar, saveCalendar] = useCalendar(campaignId);
  const [pendingEnd, setPendingEnd] = useState<MiseryCalendar | null>(null);
  const running = useRef(false);
  const mounted = useRef(true);
  const nextId = useRef(0);
  // As reações partem da ficha de antes da rolagem: outra gravação as invalida.
  const reactionVersion = useRef(character.version);

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (reactionVersion.current !== character.version) setFollowUps([]); }, [character.version]);

  async function execute(...[title, action, traits = []]: Parameters<Run>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      let dice = streamDice(null);
      let change: ReturnType<typeof action>;
      let chronicle: ChronicleActivityStatus | null = null;
      try { change = action(dice); } catch (caught) {
        if (!(caught instanceof DiceNeeded)) throw caught;
        const context = buildChronicleContext({ sheetId: character.id, campaignId, traitIds: traits, rollKey: newRollKey("mork-borg") });
        const answer = await authenticatedPostWithChronicle("/api/v1/system-rolls/mork-borg", withChronicle({}, context));
        chronicle = answer.chronicle;
        dice = streamDice((answer.data as { dice: DiceStreams }).dice);
        change = action(dice);
      }
      const values = applyChange(character.values, change);
      let version = character.version;
      if (values) {
        const saved = await saveSheetValues(character.id, character.version, values);
        version = saved.version;
        reactionVersion.current = version;
        onSheet({ ...character, version, values: saved.values });
      }
      if (!mounted.current) return;
      reactionVersion.current = version;
      setFollowUps(change.after ?? []);
      if (change.calendar) saveCalendar(change.calendar);
      if (change.pendingEnd) setPendingEnd(change.pendingEnd);
      const id = ++nextId.current;
      const text = `${title}: ${change.message}`;
      setMessage(text);
      setHistory((entries) => [{ id, title, message: change.message, note: chronicleActivityLabel(chronicle) ?? undefined, dice: [...dice.log] }, ...entries].slice(0, 20));
      const { requests } = morkBorgDice(dice.log);
      if (requests.length) setTray({ id: `${character.id}-${id}`, systemKey: "mork-borg", requests, summary: text, result: morkBorgResult(change.check, dice.log) });
    } catch (caught) {
      if (mounted.current) setError(`${title} não foi feito: ${caught instanceof Error ? caught.message : String(caught)}`);
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const run: Run = (...call) => { void execute(...call); };

  return <div className={styles.page} aria-busy={busy}>
    <header>
      <h2>{character.name}</h2>
      <p>O servidor rola os dados e cada ação grava a ficha.</p>
    </header>
    <fieldset className={styles.plain} disabled={busy}>
      <legend className={styles.srOnly}>MÖRK BORG</legend>
      <MorkBorgBoard values={{ ...character.values, nome: character.name }} followUps={followUps} message={message} run={run} />
      <EncounterPanel character={characterFromValues(character.values)} run={run} />
      <CalendarPanel
        calendar={calendar}
        pendingEnd={pendingEnd}
        run={run}
        onDie={(die: CalendarDie) => { saveCalendar(newCalendar(die)); setPendingEnd(null); }}
        onConfirm={() => { if (pendingEnd) saveCalendar(pendingEnd); setPendingEnd(null); }}
        onCancel={() => setPendingEnd(null)}
      />
      <p className={styles.hint}>O calendário fica só neste navegador: use o do mestre.</p>
    </fieldset>
    <HistoryPanel entries={history} />
    <div className={styles.result}>
      {error && <p className={styles.error} role="alert">⚠ {error}</p>}
      <p role="status" aria-live="polite">{busy ? "Aguarde…" : message || "Escolha uma ação."}</p>
    </div>
    <DiceTrayOverlay roll={tray} onDone={() => setTray(null)} />
  </div>;
}
