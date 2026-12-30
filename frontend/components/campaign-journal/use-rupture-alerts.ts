"use client";

import { useEffect, useRef, useState } from "react";

import { browserDb } from "../../lib/data/browser";
import * as journal from "../../lib/data/journal";
import { DEFAULT_ALERT_PREFERENCES, detectRuptures, type AlertPreferences, type CampaignFaction } from "./model";
import { playRuptureSound, unlockRuptureSound } from "./rupture-sound";

/**
 * Alerta de ruptura. Observa a lista já lida sob RLS, então a edição local e a que chega
 * por tempo real passam pelo mesmo caminho.
 */
export function useRuptureAlerts(campaignId: string, factions: CampaignFaction[], loading: boolean) {
  const [preferences, setPreferences] = useState<AlertPreferences>(DEFAULT_ALERT_PREFERENCES);
  const [alerted, setAlerted] = useState<ReadonlySet<string>>(new Set());
  const [announcement, setAnnouncement] = useState("");
  const [preferenceMessage, setPreferenceMessage] = useState("");
  const seen = useRef<Map<string, boolean> | null>(null);
  const preferencesRef = useRef(preferences);
  useEffect(() => { preferencesRef.current = preferences; });

  useEffect(() => {
    let active = true;
    seen.current = null;
    setPreferences(DEFAULT_ALERT_PREFERENCES); setAlerted(new Set()); setAnnouncement(""); setPreferenceMessage("");
    void (async () => {
      const { data, error } = await journal.getAlertPreferences(browserDb(), campaignId);
      if (!active) return;
      if (error) setPreferenceMessage("Não foi possível ler suas preferências de alerta.");
      else if (data) setPreferences(data as AlertPreferences);
    })();
    return () => { active = false; };
  }, [campaignId]);

  // Com o som ligado, o primeiro gesto (ou um já feito nesta página) libera o áudio.
  useEffect(() => {
    if (!preferences.sound) return;
    if (navigator.userActivation?.hasBeenActive) unlockRuptureSound();
    const unlock = () => unlockRuptureSound();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => { window.removeEventListener("pointerdown", unlock); window.removeEventListener("keydown", unlock); };
  }, [preferences.sound]);

  useEffect(() => {
    if (loading) return;
    const { next, crossed } = detectRuptures(seen.current, factions);
    seen.current = next;
    setAlerted((current) => new Set([...current, ...crossed.map((item) => item.id)].filter((id) => next.get(id))));
    if (crossed.length) {
      setAnnouncement(`Alerta de ruptura: ${crossed.map((item) => item.name).join(", ")}.`);
      if (preferencesRef.current.sound) playRuptureSound();
    } else if (![...next.values()].some(Boolean)) setAnnouncement("");
  }, [factions, loading]);

  async function changePreferences(change: Partial<AlertPreferences>) {
    const previous = preferencesRef.current;
    const next = { ...previous, ...change };
    preferencesRef.current = next;
    setPreferences(next);
    setPreferenceMessage("");
    if (change.sound) {
      unlockRuptureSound();
      window.setTimeout(playRuptureSound, 100); // amostra, como no Atlas
    }
    const { error } = await journal.saveAlertPreferences(browserDb(), campaignId, next);
    if (error) { setPreferences(previous); setPreferenceMessage("Não foi possível salvar sua preferência de alerta."); }
  }

  return { preferences, changePreferences, alerted, announcement, preferenceMessage };
}
