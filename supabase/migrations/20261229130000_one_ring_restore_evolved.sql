-- O Um Anel v3: restaurar um herói evoluído falhava porque a criação era revalidada
-- em todo INSERT, inclusive para quem mestra.
create or replace function private.one_ring_creation_guard()
returns trigger language plpgsql security definer set search_path=pg_catalog,public,private as $$
declare template_schema jsonb; prepared jsonb;
begin
 select schema into template_schema from public.system_templates where id=new.template_id and campaign_id=new.campaign_id and status='approved';
 if private.one_ring_v3(template_schema) then
  if tg_op='UPDATE' then
   if new.template_id is distinct from old.template_id then raise exception 'create a new One Ring v3 sheet instead of switching templates' using errcode='23514'; end if;
   return new;
  end if;
  -- Restaurar recria uma ficha que já evoluiu. Como em private.validate_sheet_rules,
  -- só quem mestra pula a regra de criação; o arquivo do jogador continua validado.
  -- Limites, tipos e opções seguem nos demais gatilhos da ficha.
  if current_setting('rpg.restoring_backup',true)='on' and private.can_manage_campaign(new.campaign_id) then
   if nullif(btrim(new.name),'') is null then raise exception 'invalid One Ring sheet' using errcode='23514'; end if;
   new.name:=btrim(new.name);
   new.values:=(new.values||jsonb_build_object('nome',new.name))-array(
    select field->>'id' from jsonb_array_elements(template_schema->'fields') field where field->>'kind' in ('formula','roll'));
   return new;
  end if;
  prepared:=private.one_ring_creation(new.values,new.name);
  new.name:=btrim(new.name); new.values:=prepared->'values';
 end if;
 return new;
end $$;
