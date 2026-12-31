"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import {
  deleteImage, generateImage, IMAGE_SIZES, IMAGE_TYPES, imagesConfig, uploadImage, usageLine, useImageUrls, type ImagesConfig,
} from "../lib/campaign-images";
import { browserDb } from "../lib/data/browser";
import * as imageRepo from "../lib/data/images";
import styles from "./campaign-images-panel.module.css";

type Image = {
  id: string; title: string; license: string; origin: "upload" | "generated"; storage_path: string; width: number; height: number;
  shared?: boolean; bytes?: number; sha256?: string; provider?: string | null; model?: string | null; prompt?: string | null;
  author_id?: string | null; created_at?: string;
};
type BackgroundMap = { id: string; name: string; version: number; background_image_id: string | null };

const ORIGIN = { upload: "Enviada", generated: "Gerada" } as const;
const message_ = (error: unknown, fallback: string) => error instanceof Error ? error.message : fallback;

/** Imagens da campanha: o narrador envia, gera e usa em mapas; os demais veem o que foi liberado. */
export function CampaignImagesPanel({ campaignId, viewerId, canManage }: { campaignId: string; viewerId: string; canManage: boolean }) {
  const uid = useId();
  const [images, setImages] = useState<Image[]>([]);
  const [maps, setMaps] = useState<BackgroundMap[]>([]);
  const [config, setConfig] = useState<ImagesConfig | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [license, setLicense] = useState("");
  const [prompt, setPrompt] = useState("");
  const [generatedTitle, setGeneratedTitle] = useState("");
  const [size, setSize] = useState(IMAGE_SIZES[0].id);
  const operation = useRef<{ signature: string; id: string } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    const db = browserDb();
    const read = canManage ? imageRepo.listImages(db, campaignId) : imageRepo.listSharedImages(db, campaignId);
    void read.then(({ data, error }) => {
      if (!active) return;
      if (error) { setMessage("Não foi possível carregar as imagens."); return; }
      setImages((data ?? []) as Image[]);
    });
    if (canManage) void imageRepo.listBackgroundMaps(db, campaignId).then(({ data }) => { if (active) setMaps((data ?? []) as BackgroundMap[]); });
    return () => { active = false; };
  }, [campaignId, canManage, revision]);

  useEffect(() => {
    let active = true;
    if (!canManage) return;
    void imagesConfig(campaignId).then((value) => { if (active) setConfig(value); })
      .catch((error) => { if (active) setMessage(message_(error, "Não foi possível falar com a API de imagens.")); });
    return () => { active = false; };
  }, [campaignId, canManage, revision]);

  const urls = useImageUrls(images.map((image) => image.storage_path));

  async function run(action: () => Promise<void>, done: string, fallback: string) {
    if (busy) return;
    setBusy(true); setMessage("");
    try { await action(); setMessage(done); }
    catch (error) { setMessage(message_(error, fallback)); }
    finally { setBusy(false); setRevision((value) => value + 1); }
  }

  function send(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    void run(async () => {
      await uploadImage(campaignId, file, title.trim(), license.trim());
      setFile(null); setTitle(""); setLicense("");
      if (fileInput.current) fileInput.current.value = "";
    }, "Imagem enviada.", "Não foi possível enviar a imagem.");
  }

  function create(event: FormEvent) {
    event.preventDefault();
    const chosen = IMAGE_SIZES.find((item) => item.id === size)!;
    const body = { prompt: prompt.trim(), title: generatedTitle.trim(), width: chosen.width, height: chosen.height };
    // A mesma descrição e tamanho repetem a operação: o servidor não cobra nem grava de novo.
    const signature = JSON.stringify(body);
    if (operation.current?.signature !== signature) operation.current = { signature, id: crypto.randomUUID() };
    const id = operation.current.id;
    void run(async () => {
      await generateImage(campaignId, { ...body, idempotency_key: id });
      setPrompt(""); setGeneratedTitle("");
    }, "Imagem gerada.", "Não foi possível gerar a imagem.");
  }

  const update = (image: Image, patch: { title?: string; license?: string; shared?: boolean }, done: string) => run(async () => {
    // A caixa responde na hora; a releitura em seguida mostra o que o banco aceitou.
    setImages((items) => items.map((item) => item.id === image.id ? { ...item, ...patch } : item));
    const { data, error } = await imageRepo.updateImage(browserDb(), campaignId, image.id, patch);
    if (error || !data) throw new Error("Não foi possível salvar a alteração.");
  }, done, "Não foi possível salvar a alteração.");

  const background = (map: BackgroundMap, imageId: string | null) => run(async () => {
    const { data, error } = await imageRepo.setMapBackground(browserDb(), campaignId, map, imageId);
    if (error || !data) throw new Error("O mapa mudou em outra sessão. Tente de novo.");
  }, imageId ? `Imagem usada no mapa ${map.name}.` : `Imagem retirada do mapa ${map.name}.`, "Não foi possível mudar o mapa.");

  return <section className={styles.panel} aria-labelledby={`${uid}-title`} aria-busy={busy}>
    <header>
      <h2 id={`${uid}-title`}>Imagens da campanha</h2>
      <p>{canManage ? "PNG, JPEG ou WebP até 5 MB e 4096 pixels por lado. Só o narrador vê, até liberar ou usar num mapa compartilhado." : "Imagens que o narrador liberou para a mesa."}</p>
      {canManage && config?.usage && <p>{usageLine(config.usage)}</p>}
    </header>
    <p className={styles.message} role="status" aria-live="polite">{message}</p>

    {canManage && <div className={styles.forms}>
      <form onSubmit={send} aria-label="Enviar imagem">
        <h3>Enviar arquivo</h3>
        <label>Arquivo<input ref={fileInput} type="file" accept={IMAGE_TYPES.join(",")} required onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label>
        <label>Título da imagem<input required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        <label>Licença ou autoria<input maxLength={200} value={license} placeholder="Ex.: CC BY 4.0, desenho próprio" onChange={(event) => setLicense(event.target.value)} /></label>
        <button disabled={busy || !file || !title.trim()}>Enviar imagem</button>
      </form>
      <form onSubmit={create} aria-label="Gerar imagem">
        <h3>Gerar por provedor</h3>
        {config && !config.generation && <p>A geração está desligada neste servidor. O envio de arquivo continua disponível.</p>}
        {config?.generation && <p>Provedor {config.provider}, modelo {config.model}. {config.notice}</p>}
        {config?.budget_monthly_usd && <p>Teto de imagens: US$ {config.budget_monthly_usd} por mês. A IA de texto tem outro teto de US$ 15, e um não usa o saldo do outro.</p>}
        <label>Descrição para o provedor<textarea required rows={3} maxLength={2000} value={prompt} disabled={!config?.generation} onChange={(event) => setPrompt(event.target.value)} /></label>
        <label>Título da imagem gerada<input required maxLength={120} value={generatedTitle} disabled={!config?.generation} onChange={(event) => setGeneratedTitle(event.target.value)} /></label>
        <label>Tamanho<select value={size} disabled={!config?.generation} onChange={(event) => setSize(event.target.value)}>
          {IMAGE_SIZES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select></label>
        <button disabled={busy || !config?.generation || prompt.trim().length < 3 || !generatedTitle.trim()}>Gerar imagem</button>
      </form>
    </div>}

    {images.length === 0 ? <p>Nenhuma imagem ainda.</p> : <ul className={styles.list}>
      {images.map((image) => <li key={image.id} aria-label={image.title}>
        {urls[image.storage_path] ? <img src={urls[image.storage_path]} alt={image.title} width={image.width} height={image.height} /> : <span className={styles.placeholder}>Carregando…</span>}
        <div>
          <h3>{image.title}</h3>
          <p>{ORIGIN[image.origin]}, {image.width} × {image.height}{image.license ? `, licença: ${image.license}` : ""}</p>
          {canManage && <>
            <details><summary>Procedência</summary><dl>
              <dt>Origem</dt><dd>{ORIGIN[image.origin]}</dd>
              <dt>Data</dt><dd>{image.created_at ? new Date(image.created_at).toLocaleString("pt-BR") : ""}</dd>
              <dt>Autor</dt><dd>{image.author_id === viewerId ? "Você" : image.author_id ?? "Conta removida"}</dd>
              <dt>SHA-256</dt><dd>{image.sha256}</dd>
              {image.origin === "generated" && <><dt>Provedor</dt><dd>{image.provider}</dd><dt>Modelo</dt><dd>{image.model}</dd><dt>Descrição enviada</dt><dd>{image.prompt}</dd></>}
            </dl></details>
            <label className={styles.check}><input type="checkbox" checked={image.shared === true} disabled={busy}
              onChange={(event) => void update(image, { shared: event.target.checked }, event.target.checked ? "Imagem visível aos jogadores." : "Imagem escondida dos jogadores.")} />Visível aos jogadores</label>
            <label>Novo título<input maxLength={120} defaultValue={image.title} key={image.title} disabled={busy}
              onBlur={(event) => { const next = event.target.value.trim(); if (next && next !== image.title) void update(image, { title: next }, "Título salvo."); }} /></label>
            <label>Usar como fundo do mapa<select value="" disabled={busy || maps.length === 0}
              onChange={(event) => { const map = maps.find((item) => item.id === event.target.value); if (map) void background(map, image.id); }}>
              <option value="">{maps.length ? "Escolha um mapa" : "Nenhum mapa criado"}</option>
              {maps.filter((map) => map.background_image_id !== image.id).map((map) => <option key={map.id} value={map.id}>{map.name}</option>)}
            </select></label>
            {maps.filter((map) => map.background_image_id === image.id).map((map) => <p key={map.id} className={styles.used}>Fundo de {map.name}
              <button type="button" disabled={busy} onClick={() => void background(map, null)}>Tirar do mapa {map.name}</button></p>)}
            <button type="button" disabled={busy} onClick={() => { if (window.confirm(`Apagar a imagem ${image.title}?`)) void run(() => deleteImage(campaignId, image.id), "Imagem apagada.", "Não foi possível apagar a imagem."); }}>Apagar imagem</button>
          </>}
        </div>
      </li>)}
    </ul>}
  </section>;
}
