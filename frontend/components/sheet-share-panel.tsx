"use client";

import { useEffect, useState } from "react";

import { browserDb } from "../lib/data/browser";
import { createSheetShareLink, listSheetShareLinks, revokeSheetShareLink, type ShareLink } from "../lib/data/share";
import { SHARE_LIFETIMES, shareUrl } from "../lib/sheet-share";
import { QrCode } from "./qr-code";
import styles from "./sheet-share-panel.module.css";

const when = (value: string) => new Date(value).toLocaleString("pt-BR");

/** Cria, mostra (uma vez), lista e revoga os links de leitura de uma ficha. */
export function SheetSharePanel({ sheetId, sheetName, onClose }: { sheetId: string; sheetName: string; onClose: () => void }) {
  const [hours, setHours] = useState<number>(SHARE_LIFETIMES[1].hours);
  const [links, setLinks] = useState<ShareLink[] | null>(null);
  const [created, setCreated] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function reload() {
    const { data, error } = await listSheetShareLinks(browserDb(), sheetId);
    if (error) { setLinks(null); setNotice("Só o dono da ficha ou quem mestra cria e vê links."); return; }
    setLinks((data ?? []) as ShareLink[]);
  }

  useEffect(() => {
    setCreated(""); setNotice(""); setLinks(null);
    void reload();
  }, [sheetId]);

  async function create() {
    setBusy(true); setNotice(""); setCreated("");
    const { data, error } = await createSheetShareLink(browserDb(), sheetId, hours);
    if (error) {
      setNotice(error.code === "54000"
        ? "Esta ficha já tem 10 links ativos. Revogue um antes de criar outro."
        : "O link não foi criado. Só o dono da ficha ou quem mestra pode criar.");
    } else {
      setCreated(shareUrl(window.location.origin, (data as { token: string }).token));
      await reload();
    }
    setBusy(false);
  }

  async function revoke(id: string) {
    setBusy(true); setNotice("");
    const { error } = await revokeSheetShareLink(browserDb(), id);
    if (error) setNotice("O link não foi revogado.");
    else { setCreated(""); setNotice("Link revogado."); await reload(); }
    setBusy(false);
  }

  async function copy() {
    try { await navigator.clipboard.writeText(created); setNotice("Link copiado."); }
    catch { setNotice("O navegador não permitiu copiar. Selecione o endereço e copie."); }
  }

  return <section className={styles.share} aria-label={`Link de leitura de ${sheetName}`}>
    <header>
      <h4>Link de leitura de {sheetName}</h4>
      <button type="button" onClick={onClose}>Fechar</button>
    </header>
    <p>Quem abrir o link vê a ficha como está no momento da visita, sem conta. Campos privados, retrato, observações de efeitos e dados da campanha ficam de fora. O inventário aparece com as observações dos itens.</p>
    <p className={styles.notice} role="status">{notice}</p>
    {links ? <div className={styles.create}>
      <label>Validade
        <select value={hours} disabled={busy} onChange={(event) => setHours(Number(event.target.value))}>
          {SHARE_LIFETIMES.map((item) => <option key={item.hours} value={item.hours}>{item.label}</option>)}
        </select>
      </label>
      <button type="button" disabled={busy} onClick={() => void create()}>Criar link</button>
    </div> : null}
    {created ? <div className={styles.created}>
      <p>Guarde o link agora. Ele não aparece de novo.</p>
      <input readOnly aria-label="Endereço do link" value={created} onFocus={(event) => event.target.select()} />
      <button type="button" onClick={() => void copy()}>Copiar link</button>
      <div className={styles.qr}><QrCode text={created} label="QR code do link de leitura" /></div>
    </div> : null}
    {links ? <>
      <h5>Links ativos</h5>
      {links.length === 0 ? <p>Nenhum link ativo.</p> : <ul>
        {links.map((link) => <li key={link.id}>
          <span>Criado em {when(link.created_at)}, vale até {when(link.expires_at)}. {link.access_count} acesso(s){link.last_access_at ? `, o último em ${when(link.last_access_at)}` : ""}.</span>
          <button type="button" disabled={busy} onClick={() => void revoke(link.id)}>Revogar</button>
        </li>)}
      </ul>}
    </> : null}
  </section>;
}
