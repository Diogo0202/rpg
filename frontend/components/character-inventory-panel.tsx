"use client";

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { useCharacterSession } from "../lib/character-session";
import { browserDb, currentUserId } from "../lib/data/browser";
import * as inventory from "../lib/data/inventory";
import { approvedTemplateSchema, findSheet } from "../lib/data/sheets";
import { companionFromProfile, companionSummary, isCompanionCategory, type CompanionProfile } from "../../shared/rules/companion";
import { CompanionPanel } from "./companion-panel";
import { MONEY_FIELDS } from "../lib/inventory-money";
import { moveId, useDragOrder } from "../lib/use-drag-order";
import type { SheetField, FieldValue } from "../../shared/rules/sheet-template";
import { inventoryPresets, presetDraft, PRESET_GROUPS } from "../../shared/rules/inventory-presets";
import { CharacterShoppingLists } from "./character-shopping-lists";
import { DAMAGE_TYPE_LABELS, type DamageType } from "../lib/damage-types";
import { ATLAS_EQUIPMENT,filterAtlasEquipment,type AtlasEquipmentCategory,type AtlasEra,type AtlasDamageKind } from "../lib/atlas-equipment";

const categories = { weapon: "Arma", armor: "Armadura", equipment: "Equipamento", clothing: "Roupa", dwelling: "Moradia", vehicle: "Veículo", mount: "Montaria", animal: "Animal" };
type Category = keyof typeof categories;
type Item = { companion?:CompanionProfile|null;custom_values?:Record<string,FieldValue>;id:string;name:string;category:Category;quantity:number;resource_cost:number;damage_bonus:number;damage_type?:DamageType;protection:number;notes:string;acquired:boolean;equipped:boolean;sort_order:number;version:number };
const damageTypes = DAMAGE_TYPE_LABELS;
type Draft = Omit<Item,"id"|"equipped"|"version">;
const empty: Draft = { name:"",category:"equipment",quantity:1,resource_cost:0,damage_bonus:0,damage_type:"superficial",protection:0,notes:"",acquired:false,sort_order:0 };

export function CharacterInventoryPanel({ campaignId,canEdit }: { campaignId:string;canEdit:boolean }) {
  const { character, acceptSavedCharacter } = useCharacterSession();
  const selected = useRef(character?.id); selected.current=character?.id;
  const [items,setItems]=useState<Item[]>([]);
  const [customFields,setCustomFields]=useState<SheetField[]>([]);
  const [systemKey,setSystemKey]=useState<unknown>(null);
  // O Um Anel v3 soma armadura, elmo e escudo; o banco aceita equipar qualquer categoria nele.
  const [oneRing,setOneRing]=useState(false);
  const [draft,setDraft]=useState<Draft>(empty);
  const [editing,setEditing]=useState<Item|null>(null);
  const [query,setQuery]=useState("");
  const [category,setCategory]=useState("all");
  const [onlyPending,setOnlyPending]=useState(false);
  const [comparison,setComparison]=useState<string[]>([]);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [revision,setRevision]=useState(0);
  const [catalogQuery,setCatalogQuery]=useState("");
  const [catalogCategory,setCatalogCategory]=useState<AtlasEquipmentCategory|"all">("all");
  const [catalogEra,setCatalogEra]=useState<AtlasEra|"all">("all");
  const [catalogDamage,setCatalogDamage]=useState<AtlasDamageKind>("all");
  const [catalogMax,setCatalogMax]=useState(10);
  const [catalogComparison,setCatalogComparison]=useState<string[]>([]);
  const [favorites,setFavorites]=useState<string[]>([]);
  const [onlyFavorites,setOnlyFavorites]=useState(false);
  const [sheetValues,setSheetValues]=useState<Record<string,unknown>>({});
  const [payments,setPayments]=useState<Record<string,string>>({});
  // Uma operação por item e valor: repetir o envio depois de uma falha não cobra duas vezes.
  const operations=useRef<Record<string,{amount:number;id:string}>>({});
  const focusMove=useRef<{id:string;direction:"up"|"down"}|null>(null);
  const list=useRef<HTMLDivElement>(null);

  useEffect(()=>{
    let active=true;setFavorites([]);
    if(!character)return;
    const id=character.id;
    void (async()=>{
      const {data,error}=await inventory.listFavorites(browserDb(),id,campaignId);
      if(active&&!error&&selected.current===id)setFavorites((data??[]).map(row=>String(row.catalog_item_id)));
    })();
    return()=>{active=false;};
  },[campaignId,character?.id]);

  async function toggleFavorite(itemId:string){
    if(!character)return;
    const id=character.id;const isFavorite=favorites.includes(itemId);
    const userId=await currentUserId();
    if(!userId){setMessage("Entre na campanha para salvar favoritos.");return;}
    const {error}=isFavorite
      ?await inventory.removeFavorite(browserDb(),{userId,sheetId:id,itemId})
      :await inventory.addFavorite(browserDb(),{userId,sheetId:id,campaignId,itemId});
    if(selected.current!==id)return;
    if(error){setMessage("Não foi possível atualizar o favorito.");return;}
    setFavorites(current=>isFavorite?current.filter(value=>value!==itemId):[...current,itemId]);
  }

  useEffect(()=>{
    setItems([]);setCustomFields([]);setSystemKey(null);setOneRing(false);setEditing(null);setDraft(empty);setComparison([]);setMessage("");setSheetValues({});setPayments({});
  },[campaignId,character?.id]);

  useEffect(()=>{
    let active=true;
    if(!character) return;
    const id=character.id;
    async function load(){
      try {
        const db=browserDb();
        const {data,error}=await inventory.listItems(db,id,campaignId);
        if(!active)return;
        if(error)throw error;
        setItems((data??[]) as Item[]);
        const {data:found,error:sheetError}=await findSheet(db,id,campaignId,"template_id,values");
        const sheet=found as unknown as {template_id:string;values:Record<string,unknown>}|null;
        if(sheetError||!sheet)throw new Error("Modelo da ficha indisponível.");
        if(active)setSheetValues(sheet.values??{});
        const {data:template,error:templateError}=await approvedTemplateSchema(db,sheet.template_id,campaignId);
        if(templateError||!template)throw new Error("Modelo aprovado indisponível.");
        if(active){setCustomFields(Array.isArray(template.schema?.inventory_schema)?template.schema.inventory_schema as SheetField[]:[]);setSystemKey(template.schema?.system_key);setOneRing(template.schema?.system_key==="one-ring"&&template.schema?.rules_profile_version===3);}
      }catch{if(active)setMessage("Não foi possível carregar o inventário. Confira a conexão e a migration de inventário.");}
    }
    void load();return()=>{active=false;};
  },[campaignId,character?.id,revision]);

  async function mutate(operation:()=>PromiseLike<{error:unknown;data?:unknown}>,text:string){
    if(!canEdit||!character)return;
    const id=character.id;setBusy(true);setMessage("");
    try{
      const {error,data}=await operation();
      if(error || (Array.isArray(data)&&data.length===0))throw new Error("Conflito ou acesso recusado. Atualize o inventário antes de tentar novamente.");
      if(selected.current!==id)return;
      setRevision(value=>value+1);setMessage(text);
    }catch(error){if(selected.current===id)setMessage(error instanceof Error?error.message:"Não foi possível salvar o inventário.");}
    finally{setBusy(false);}
  }

  function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!character)return;
    const db=browserDb();
    const patch={...draft,name:draft.name.trim(),companion:isCompanionCategory(draft.category)?draft.companion??null:null};
    void mutate(()=>editing
      ?inventory.updateItem(db,editing,character.id,campaignId,patch)
      :inventory.insertItem(db,character.id,campaignId,patch),"Item salvo.");
  }

  async function applyOrder(ids:readonly string[],movedId:string){
    if(!canEdit||!character||busy)return;
    const previous=items;
    if(ids.every((value,index)=>previous[index]?.id===value))return;
    const id=character.id;
    const next=ids.map(value=>previous.find(item=>item.id===value)!);
    const moved=next.find(item=>item.id===movedId)!;
    setItems(next);setBusy(true);setMessage("");
    try{
      const {data,error}=await inventory.reorderItems(browserDb(),id,next);
      if(selected.current!==id)return;
      if(error){
        // Recusa: a tela volta ao que havia e relê o banco.
        setItems(previous);setRevision(value=>value+1);
        setMessage("A nova ordem não foi salva porque o inventário mudou ou o acesso foi recusado. A lista foi recarregada.");
        return;
      }
      setItems((data??[]) as Item[]);
      setMessage(`${moved.name} movido para a posição ${ids.indexOf(movedId)+1} de ${ids.length}.`);
    }catch{
      if(selected.current===id){setItems(previous);setRevision(value=>value+1);setMessage("Não foi possível salvar a nova ordem. A lista foi recarregada.");}
    }finally{setBusy(false);}
  }

  function move(item:Item,direction:"up"|"down"){
    const ids=items.map(value=>value.id);
    const next=moveId(ids,item.id,ids.indexOf(item.id)+(direction==="up"?-1:1));
    if(next===ids)return;
    focusMove.current={id:item.id,direction};
    void applyOrder(next,item.id);
  }

  async function acquire(item:Item){
    if(!canEdit||!character||busy)return;
    const id=character.id;
    const amount=money?Number(payments[item.id]||0):0;
    if(!Number.isInteger(amount)||amount<0||amount>999999){setMessage("Informe um valor inteiro de 0 a 999999.");return;}
    const known=operations.current[item.id];
    const operation=known&&known.amount===amount?known:{amount,id:crypto.randomUUID()};
    operations.current[item.id]=operation;
    setBusy(true);setMessage("");
    try{
      const {data,error}=await inventory.acquireItem(browserDb(),item,amount,operation.id);
      if(selected.current!==id)return;
      if(error){
        setRevision(value=>value+1);
        setMessage(error.message==="insufficient funds"
          ?`Saldo insuficiente em ${money?.label}: o item continua pendente e o saldo não mudou.`
          :"A aquisição não foi concluída. O item ou a ficha mudou, ou o acesso foi recusado.");
        return;
      }
      delete operations.current[item.id];
      const result=data as unknown as {sheet:Parameters<typeof acceptSavedCharacter>[0]};
      acceptSavedCharacter(result.sheet);
      setRevision(value=>value+1);
      setMessage(amount?`${item.name} adquirido por ${amount} em ${money?.label}.`:`${item.name} adquirido.`);
    }catch{if(selected.current===id)setMessage("Sem resposta do servidor. Tente de novo: a mesma operação não cobra duas vezes.");}
    finally{setBusy(false);}
  }

  const {drag,start}=useDragOrder((dragged,over)=>{
    const ids=items.map(item=>item.id);
    void applyOrder(moveId(ids,dragged,ids.indexOf(over)),dragged);
  });
  // O botão usado continua em foco depois que o item muda de lugar.
  useLayoutEffect(()=>{
    const target=focusMove.current;
    if(!target)return;
    list.current?.querySelector<HTMLButtonElement>(`[data-drag-id="${target.id}"] [data-move="${target.direction}"]`)?.focus();
    if(!busy)focusMove.current=null;
  },[items,busy]);

  if(!character)return <section className="content generation-card"><h2>Inventário e lista de compras</h2><p>Selecione uma ficha salva na barra da sessão.</p></section>;
  const filtered=items.filter(item=>(category==="all"||item.category===category)&&(!onlyPending||!item.acquired)&&`${item.name} ${item.notes}`.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR")));
  const resources=typeof character.values.recursos==="number"?character.values.recursos:null;
  const catalog=filterAtlasEquipment(ATLAS_EQUIPMENT,{query:catalogQuery,category:catalogCategory,era:catalogEra,maxResources:catalogMax,damageKind:catalogDamage}).filter(item=>!onlyFavorites||favorites.includes(item.id));

  const presets=inventoryPresets(systemKey);
  const money=typeof systemKey==="string"?MONEY_FIELDS[systemKey]:undefined;
  const balance=money?Number(sheetValues[money.field]??0):0;
  const filtering=Boolean(query)||category!=="all"||onlyPending;
  const canReorder=canEdit&&!filtering;

  return <section className="content inventory-layout" aria-busy={busy}>
    <article className="generation-card">
      <p className="eyebrow">PERTENCES DE {character.name.toUpperCase()}</p><h2>Inventário e aquisições</h2>
      <div className="inventory-filters">
        <label>Buscar item<input value={query} maxLength={160} onChange={event=>setQuery(event.target.value)}/></label>
        <label>Categoria<select value={category} onChange={event=>setCategory(event.target.value)}><option value="all">Todas</option>{Object.entries(categories).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
        <label className="inline-check"><input type="checkbox" checked={onlyPending} onChange={event=>setOnlyPending(event.target.checked)}/>Somente aquisições pendentes</label>
      </div>
      <p>{items.filter(item=>item.acquired).length} adquiridos · {items.filter(item=>!item.acquired).length} pendentes.</p>
      <p className="notice">Custo em Recursos é uma classificação e nunca é descontado. Os valores e perfis são cadastrados pela mesa.</p>
      <button type="button" className="quiet" onClick={()=>setRevision(value=>value+1)} disabled={busy}>Atualizar</button>
      {money&&<p>Saldo da ficha: {balance} em {money.label}. O valor pago é o combinado na mesa.</p>}
      {filtering&&items.length>1&&<p className="notice">Limpe a busca e os filtros para reordenar o inventário.</p>}
      <div className="inventory-items" ref={list}>{filtered.map((item,index)=><article className={`inventory-item${drag?.id===item.id?" is-dragging":""}${drag&&drag.overId===item.id&&drag.id!==item.id?" is-drop-target":""}`} key={item.id} data-drag-id={item.id}>
        <h3>{canReorder&&<span className="inventory-drag" aria-hidden="true" title={`Arrastar ${item.name}`} onPointerDown={event=>start(item.id,event)}>⠿</span>}{item.name} {item.equipped&&<small>Equipado</small>}</h3>
        {canReorder&&items.length>1&&<div className="inventory-move">
          <button type="button" className="quiet" data-move="up" aria-disabled={busy||index===0} onClick={()=>{if(!busy)move(item,"up");}} aria-label={`Mover ${item.name} para cima`}>↑ Mover para cima</button>
          <button type="button" className="quiet" data-move="down" aria-disabled={busy||index===filtered.length-1} onClick={()=>{if(!busy)move(item,"down");}} aria-label={`Mover ${item.name} para baixo`}>↓ Mover para baixo</button>
        </div>}
        <p>{categories[item.category]} · Quantidade {item.quantity} · Recursos {item.resource_cost} · {item.acquired?"Adquirido":"Pendente"}</p>
        {resources!==null&&item.resource_cost>resources&&<p className="notice">Custo acima de Recursos {resources} da ficha.</p>}
        {item.category==="weapon"&&<p>Bônus de dano: +{item.damage_bonus} · {damageTypes[item.damage_type??"superficial"]}{item.equipped?" · entra no ataque V5":""}.</p>}
        {item.category==="armor"&&<p>Proteção: {item.protection}{item.equipped?" · reduz dano superficial recebido":""}.</p>}
        <p className="inventory-notes">{item.notes}</p>
        {isCompanionCategory(item.category)&&<CompanionPanel item={item} owner={character.name} canEdit={canEdit} busy={busy} onSave={(patch,text)=>void mutate(()=>inventory.updateItem(browserDb(),item,character.id,campaignId,patch),text)}/>}
        {!item.acquired&&<div className="inventory-acquire">
          {money&&<label>Valor pago em {money.label} por {item.name}<input type="number" min={0} max={999999} step={1} value={payments[item.id]??""} placeholder="0" onChange={event=>setPayments(current=>({...current,[item.id]:event.target.value}))}/></label>}
          <button type="button" className="primary" disabled={busy||!canEdit} onClick={()=>void acquire(item)}>Concluir aquisição de {item.name}</button>
        </div>}
        {Object.entries(item.custom_values??{}).map(([key,value])=><p key={key}>{customFields.find(field=>field.id===key)?.label??key}: {Array.isArray(value)?value.join(", "):typeof value==="boolean"?(value?"Sim":"Não"):String(value)}</p>)}
        <div className="actions">
          <button className="quiet" type="button" disabled={busy||!canEdit} onClick={()=>{setEditing(item);setDraft({name:item.name,category:item.category,quantity:item.quantity,resource_cost:item.resource_cost,damage_bonus:item.damage_bonus,damage_type:item.damage_type??"superficial",protection:item.protection,notes:item.notes,acquired:item.acquired,sort_order:item.sort_order,custom_values:item.custom_values??{},companion:item.companion??undefined});}}>Editar {item.name}</button>
          <button className="quiet" type="button" disabled={busy||!canEdit} onClick={()=>void mutate(()=>inventory.deleteItem(browserDb(),item,character.id),"Item removido.")}>Excluir {item.name}</button>
          {item.acquired&&(oneRing||["weapon","armor"].includes(item.category))&&<button className="quiet" type="button" disabled={busy||!canEdit} onClick={()=>void mutate(()=>item.equipped
            ?inventory.unequipItem(browserDb(),item)
            :inventory.equipItem(browserDb(),item),"Equipamento atualizado.")}>{item.equipped?"Desequipar":"Equipar"}</button>}
          <label className="inline-check"><input type="checkbox" checked={comparison.includes(item.id)} disabled={!comparison.includes(item.id)&&comparison.length===2} onChange={event=>setComparison(value=>event.target.checked?[...value,item.id]:value.filter(id=>id!==item.id))}/>Comparar</label>
        </div>
      </article>)}</div>
      {filtered.length===0&&<p>Nenhum item encontrado.</p>}
      {comparison.length>0&&<div className="inventory-comparison"><h3>Comparação de itens</h3>{items.filter(item=>comparison.includes(item.id)).map(item=><div key={item.id}><b>{item.name}</b><p>Recursos {item.resource_cost} · Dano +{item.damage_bonus} · Proteção {item.protection}</p><p>{item.notes}</p></div>)}</div>}
      <p role="status" aria-live="polite">{message}</p>
    </article>
    <article className="generation-card"><details><summary>Arsenal de referência ({ATLAS_EQUIPMENT.length} itens)</summary>
      <p className="notice">Dados editoriais do RPG Atlas, commit fb34a5b. Revise custo e características com o narrador antes de adquirir.</p>
      <div className="inventory-form">
        <label>Buscar no arsenal<input value={catalogQuery} maxLength={160} onChange={event=>setCatalogQuery(event.target.value)}/></label>
        <label>Categoria<select value={catalogCategory} onChange={event=>setCatalogCategory(event.target.value as AtlasEquipmentCategory|"all")}><option value="all">Todas</option>{Object.entries(categories).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
        <label>Era<select value={catalogEra} onChange={event=>setCatalogEra(event.target.value as AtlasEra|"all")}>{Object.entries({all:"Todas",antiga:"Antiga",medieval:"Medieval","revolucao-industrial":"Revolução Industrial",moderna:"Moderna"}).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
        <label>Tipo de dano<select value={catalogDamage} onChange={event=>setCatalogDamage(event.target.value as AtlasDamageKind)}>{Object.entries({all:"Todos",ballistic:"Balístico",cutting:"Cortante",blunt:"Contundente",incapacitating:"Incapacitante",narrative:"Narrativo"}).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
        <label>Custo máximo em Recursos<input type="number" min={0} max={10} value={catalogMax} onChange={event=>setCatalogMax(Number(event.target.value))}/></label>
        <label className="inline-check"><input type="checkbox" checked={onlyFavorites} onChange={event=>setOnlyFavorites(event.target.checked)}/>Somente favoritos ({favorites.length})</label>
      </div>
      {catalog.map(item=><article className="inventory-item" key={item.id}><h3>{item.name}</h3><p>{categories[item.category]} · Recursos {item.resource_cost} · Dano {item.damage_bonus??"sem valor"} · Proteção {item.protection}</p><p>{item.notes}</p>
        {item.animal_profile&&<details><summary>Perfil do animal</summary><p>{item.animal_profile.species} · Força {item.animal_profile.strength} · Destreza {item.animal_profile.dexterity} · Vigor {item.animal_profile.stamina} · Vitalidade {item.animal_profile.health}</p><p>{item.animal_profile.speed} · {item.animal_profile.attack}</p><p>{item.animal_profile.traits.join(", ")}</p></details>}
        <button className="quiet" type="button" aria-pressed={favorites.includes(item.id)} onClick={()=>void toggleFavorite(item.id)}>{favorites.includes(item.id)?`★ Remover ${item.name} dos favoritos`:`☆ Favoritar ${item.name}`}</button>
        <label className="inline-check"><input type="checkbox" checked={catalogComparison.includes(item.id)} disabled={!catalogComparison.includes(item.id)&&catalogComparison.length>=2} onChange={event=>setCatalogComparison(current=>event.target.checked?[...current,item.id]:current.filter(id=>id!==item.id))}/>Comparar item de referência</label>
        <button className="quiet" type="button" disabled={!canEdit||busy} onClick={()=>{setEditing(null);const typed=companionFromProfile(item.animal_profile);setDraft({...empty,name:item.name,category:item.category,resource_cost:item.resource_cost,damage_bonus:item.damage_bonus??0,protection:item.protection,companion:typed?.companion,notes:[item.notes,typed?.priceLabel?`Preço de referência: ${typed.priceLabel}`:"",`Fonte: ${item.source}`].filter(Boolean).join("\n")});setMessage("Aquisição preparada. Revise o formulário e salve para incluir na lista.");}}>Preparar aquisição</button>
      </article>)}
      {catalog.length===0&&<p>Nenhum item corresponde aos filtros.</p>}
      {catalogComparison.length>0&&<div className="inventory-comparison"><h3>Comparação do arsenal</h3>{ATLAS_EQUIPMENT.filter(item=>catalogComparison.includes(item.id)).map(item=><div key={item.id}><b>{item.name}</b><p>Recursos {item.resource_cost} · Dano {item.damage_bonus??"sem valor"} · Proteção {item.protection}</p><p>{item.eras.join(", ")||"Moderna"}</p><p>{item.notes}</p></div>)}</div>}
    </details><h2>{editing?"Editar item":"Adicionar item"}</h2>
      <form onSubmit={save} className="inventory-form">
        {presets.length>0&&<label>Adicionar do catálogo<select value="" disabled={!canEdit||busy} onChange={event=>{const preset=presets.find(item=>item.name===event.target.value);if(preset){setEditing(null);setDraft({...empty,...presetDraft(preset,customFields)});}}}><option value="">Escolha um item</option>{PRESET_GROUPS.map(([id,label])=><optgroup key={id} label={label}>{presets.filter(item=>item.category===id).map(item=><option key={item.name}>{item.name}</option>)}</optgroup>)}</select></label>}
        <label>Nome<input required maxLength={160} value={draft.name} onChange={event=>setDraft({...draft,name:event.target.value})}/></label>
        <label>Categoria<select value={draft.category} onChange={event=>setDraft({...draft,category:event.target.value as Category})}>{Object.entries(categories).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
        {([ ["quantity","Quantidade",1,999],["resource_cost","Custo em Recursos",0,10],["damage_bonus","Bônus de dano",0,10],["protection","Proteção",0,10],["sort_order","Ordem na lista",0,9999] ] as const).map(([key,label,min,max])=><label key={key}>{label}<input type="number" required min={min} max={max} value={draft[key]} onChange={event=>setDraft({...draft,[key]:Number(event.target.value)})}/></label>)}
        {draft.category==="weapon"&&<label>Tipo de dano<select value={draft.damage_type??"superficial"} onChange={event=>setDraft({...draft,damage_type:event.target.value as DamageType})}>{Object.entries(damageTypes).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>}
        {customFields.map(field=><label key={field.id}>{field.label}{field.required?" (obrigatório)":""}
          {field.kind==="select"?<select required={field.required} value={String(draft.custom_values?.[field.id]??"")} onChange={event=>setDraft({...draft,custom_values:{...draft.custom_values,[field.id]:event.target.value}})}><option value="">Escolha</option>{field.options.map(option=><option key={option}>{option}</option>)}</select>
            :field.kind==="checkbox"?<input type="checkbox" required={field.required} checked={draft.custom_values?.[field.id]===true} onChange={event=>setDraft({...draft,custom_values:{...draft.custom_values,[field.id]:event.target.checked}})}/>
            :<input type={field.kind==="number"?"number":"text"} required={field.required} min={field.min??-1000000} max={field.max??1000000} step="any" maxLength={10000} value={Array.isArray(draft.custom_values?.[field.id])?(draft.custom_values?.[field.id] as string[]).join(", "):String(draft.custom_values?.[field.id]??"")} onChange={event=>{
              const custom={...draft.custom_values};
              if(event.target.value==="")delete custom[field.id];else custom[field.id]=field.kind==="number"?Number(event.target.value):field.kind==="collection"?event.target.value.split(",").map(value=>value.trim()).filter(Boolean):event.target.value;
              setDraft({...draft,custom_values:custom});
            }}/>}</label>)}
        {isCompanionCategory(draft.category)&&draft.companion&&<p className="notice">Perfil incluído: {companionSummary(draft.companion)}</p>}
        <label>Descrição e observações<textarea rows={5} maxLength={4000} value={draft.notes} onChange={event=>setDraft({...draft,notes:event.target.value})}/></label>
        <label className="inline-check"><input type="checkbox" checked={draft.acquired} onChange={event=>setDraft({...draft,acquired:event.target.checked})}/>Adquirido</label>
        <div className="actions"><button type="submit" className="primary" disabled={busy||!canEdit}>Salvar item</button><button className="quiet" type="button" onClick={()=>{setEditing(null);setDraft(empty);}}>Novo item</button></div>
        {editing?.equipped&&<p className="notice">Desequipe o item antes de alterar sua categoria ou marcá-lo como pendente.</p>}
      </form>
    </article>
    <CharacterShoppingLists campaignId={campaignId} sheetId={character.id} canEdit={canEdit} resources={resources} favorites={favorites} onInventoryChange={()=>setRevision(value=>value+1)}/>
  </section>;
}
