"use client";

import {useEffect,useState,type FormEvent} from "react";
import {browserDb} from "../lib/data/browser";
import * as world from "../lib/data/world";
import {downloadText} from "../lib/download";
import {buildWorldPatch,emptyWorldForm,generatedOf,worldFormOf,type WorldEntity as Entity} from "../lib/world-entity";
import {SystemFieldsEditor} from "./system-fields-editor";

type Relation={id:string;from_entity_id:string;to_entity_id:string;relation_type:string;notes:string};
type JournalLink={id:string;event_id:string;entity_id:string;link_kind:string};
type JournalEvent={id:string;title:string;status:string;occurred_on:string};
const linkLabels:Record<string,string>={consequence:"Consequência",involves:"Envolvido",reward:"Recompensa",setting:"Cenário"};
const labels:Record<string,string>={character:"Personagem",npc:"NPC ou antagonista",item:"Item",rule:"Regra",location:"Local",quest:"Missão",event:"Evento",scene:"Cena"};

export function WorldLibraryPanel({campaignId,viewerId,canManage}:{campaignId:string;viewerId:string;canManage:boolean}){
  const [entities,setEntities]=useState<Entity[]>([]),[relations,setRelations]=useState<Relation[]>([]);
  const [editing,setEditing]=useState<Entity|null>(null),[form,setForm]=useState(emptyWorldForm);
  const {name,kind,description,creature,threat,system,hook,source,rows}=form;
  const set=(key:"name"|"kind"|"description"|"creature"|"threat"|"system"|"hook"|"source")=>(value:string)=>setForm(current=>({...current,[key]:value}));
  const reset=()=>{setEditing(null);setForm(emptyWorldForm());};
  const [query,setQuery]=useState(""),[filter,setFilter]=useState("all"),[threatFilter,setThreatFilter]=useState("all"),[creatureFilter,setCreatureFilter]=useState("all");
  const [from,setFrom]=useState(""),[to,setTo]=useState(""),[relation,setRelation]=useState("aliado");
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[revision,setRevision]=useState(0);
  const [journalLinks,setJournalLinks]=useState<JournalLink[]>([]),[journalEvents,setJournalEvents]=useState<JournalEvent[]>([]);

  useEffect(()=>{let active=true;async function load(){try{
    const db=browserDb();const [a,b]=await Promise.all([world.listEntities(db,campaignId),world.listRelations(db,campaignId)]);
    if(!active)return;if(a.error||b.error)throw new Error();setEntities((a.data??[])as Entity[]);setRelations((b.data??[])as Relation[]);
    // Cross view of journal consequences; optional so a missing migration does not hide the world.
    const [c,d]=await Promise.all([world.listJournalEntityLinks(db,campaignId),world.listJournalEventTitles(db,campaignId)]);
    if(!active)return;setJournalLinks(c.error?[]:(c.data??[])as JournalLink[]);setJournalEvents(d.error?[]:(d.data??[])as JournalEvent[]);
  }catch{if(active)setMessage("Não foi possível carregar o mundo. Confira conexão, permissões e migrations.");}}void load();return()=>{active=false;};},[campaignId,revision]);

  async function write(operation:()=>PromiseLike<{error:unknown;data?:unknown}>,success:string,done?:()=>void){if(!canManage)return;setBusy(true);setMessage("");try{
    const {error,data}=await operation();if(error||(Array.isArray(data)&&data.length===0))throw new Error("Falha ou conflito ao gravar. Atualize os dados antes de repetir.");setRevision(value=>value+1);setMessage(success);done?.();
  }catch(error){setMessage(error instanceof Error?error.message:"Falha ao gravar.");}finally{setBusy(false);}}

  // Depois de gravar, o formulário fecha: a versão lida ficou velha.
  function save(event:FormEvent<HTMLFormElement>){event.preventDefault();const {patch,error}=buildWorldPatch(editing,form);if(error){setMessage(error);return;}void write(()=>editing
    ?world.updateEntity(browserDb(),editing,campaignId,patch)
    :world.insertEntity(browserDb(),campaignId,viewerId,patch),"Registro salvo no mundo.",reset);}

  const visible=entities.filter(item=>(filter==="all"||item.kind===filter)&&(threatFilter==="all"||item.body.threat===threatFilter)&&(creatureFilter==="all"||item.body.creature===creatureFilter)&&`${item.name} ${JSON.stringify(item.body)}`.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR")));
  const entityName=(id:string)=>entities.find(item=>item.id===id)?.name??"Registro removido";

  return <section className="content world-library-layout">
    <article className="generation-card"><p className="eyebrow">ARQUIVO DA CAMPANHA</p><h2>Mundo e antagonistas</h2>
      <p>Os membros desta campanha podem ler estes registros. Segredos privados do narrador não devem ser publicados aqui.</p>
      <div className="inventory-filters"><label>Buscar<input value={query} maxLength={160} onChange={event=>setQuery(event.target.value)}/></label><label>Tipo<select value={filter} onChange={event=>setFilter(event.target.value)}><option value="all">Todos</option>{Object.entries(labels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
        <label>Criatura<select value={creatureFilter} onChange={event=>setCreatureFilter(event.target.value)}>{["all","vampire","werewolf","mage","mortal","faction","entity","other"].map(value=><option key={value} value={value}>{value==="all"?"Todas":value}</option>)}</select></label>
        <label>Ameaça<select value={threatFilter} onChange={event=>setThreatFilter(event.target.value)}>{["all","minor","moderate","major","critical","cataclysmic"].map(value=><option key={value} value={value}>{value==="all"?"Todas":value}</option>)}</select></label></div>
      <div className="actions"><button className="quiet" type="button" onClick={()=>setRevision(value=>value+1)}>Atualizar</button><button className="quiet" type="button" onClick={()=>downloadText("mundo-da-campanha.json",JSON.stringify({format:"rpg-nexus-world",version:1,entities:visible.map(({kind,name,body})=>({kind,name,body})),relations:relations.map(item=>({from:entityName(item.from_entity_id),to:entityName(item.to_entity_id),relation:item.relation_type,notes:item.notes}))},null,2))}>Exportar JSON</button></div>
      {visible.map(item=><article className="inventory-item" key={item.id}><h3>{item.name}</h3><small>{labels[item.kind]} · {String(item.body.system??"")}</small>{(item.kind==="npc"||item.kind==="character")&&<small> · Ameaça: {String(item.body.threat||"não definida")} · Criatura: {String(item.body.creature||"não definida")}</small>}<p className="inventory-notes">{String(item.body.description??"")}</p>{Boolean(item.body.hook)&&<p>Gancho: {String(item.body.hook)}</p>}{Boolean(item.body.source)&&<p>Fonte: {String(item.body.source)}</p>}
        {(()=>{const linked=journalLinks.filter(link=>link.entity_id===item.id);return linked.length>0&&<div aria-label={`Diário ligado a ${item.name}`}><small>No diário:</small><ul>{linked.map(link=>{const entry=journalEvents.find(event=>event.id===link.event_id);return <li key={link.id}>{linkLabels[link.link_kind]??link.link_kind} · {entry?.title??"Evento do diário"}{entry?` (${entry.occurred_on})`:""}</li>;})}</ul></div>;})()}
        {canManage&&<div className="actions"><button className="quiet" type="button" disabled={busy} onClick={()=>{setEditing(item);setForm(worldFormOf(item));}}>Editar {item.name}</button><button className="quiet" type="button" disabled={busy} onClick={()=>void write(()=>world.deleteEntity(browserDb(),item,campaignId),"Registro removido.")}>Excluir {item.name}</button></div>}
      </article>)}{visible.length===0&&<p>Nenhum registro encontrado.</p>}
      <h3>Relações</h3>{relations.map(item=><p key={item.id}>{entityName(item.from_entity_id)} · {item.relation_type} · {entityName(item.to_entity_id)} {canManage&&<button className="quiet" type="button" disabled={busy} onClick={()=>void write(()=>world.deleteRelation(browserDb(),item.id,campaignId),"Relação removida.")}>Remover relação</button>}</p>)}
      <p role="status">{message}</p>
    </article>
    {canManage&&<article className="generation-card"><h2>{editing?"Editar registro":"Novo registro"}</h2><form className="inventory-form" onSubmit={save}>
      <label>Nome<input value={name} maxLength={160} required onChange={event=>set("name")(event.target.value)}/></label><label>Tipo<select value={kind} onChange={event=>set("kind")(event.target.value)}>{Object.entries(labels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
      <label>Descrição<textarea value={description} maxLength={8000} rows={5} onChange={event=>set("description")(event.target.value)}/></label>
      <label>Criatura<select value={creature} onChange={event=>set("creature")(event.target.value)}><option value="">não definida</option>{["vampire","werewolf","mage","mortal","faction","entity","other"].map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Ameaça<select value={threat} onChange={event=>set("threat")(event.target.value)}><option value="">não definida</option>{["minor","moderate","major","critical","cataclysmic"].map(value=><option key={value}>{value}</option>)}</select></label>
      {[["Sistema",system,set("system")],["Gancho",hook,set("hook")],["Fonte e página",source,set("source")]].map(([label,value,setter])=><label key={label as string}>{label as string}<input value={value as string} maxLength={1000} onChange={event=>(setter as (value:string)=>void)(event.target.value)}/></label>)}
      {generatedOf(editing)&&<SystemFieldsEditor legend="Campos do sistema" rows={rows} onChange={next=>setForm(current=>({...current,rows:next}))}/>}
      <div className="actions"><button className="primary" disabled={busy} type="submit">Salvar registro</button><button className="quiet" type="button" onClick={reset}>Novo</button></div>
    </form><h3>Ligar registros</h3><form className="inventory-form" onSubmit={event=>{event.preventDefault();if(from===to){setMessage("Escolha registros diferentes.");return;}void write(()=>world.createRelation(browserDb(),{campaignId,fromId:from,toId:to,type:relation,createdBy:viewerId}),"Relação salva.");}}>
      <label>Origem<select required value={from} onChange={event=>setFrom(event.target.value)}><option value="">Selecione</option>{entities.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Destino<select required value={to} onChange={event=>setTo(event.target.value)}><option value="">Selecione</option>{entities.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Relação<input value={relation} required maxLength={80} onChange={event=>setRelation(event.target.value)}/></label><button className="primary" disabled={busy} type="submit">Salvar relação</button>
    </form></article>}
  </section>;
}
