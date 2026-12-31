-- FIC-08/09: jogador não criava ficha de Demônio: A Queda por caminho nenhum. A regra de
-- criação exige fe_atual = fe_permanente (mínimo 3), e a guarda de recursos recusava
-- qualquer fe_atual acima de zero vindo de jogador.

CREATE OR REPLACE FUNCTION private.guard_managed_sheet_resources()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare template_schema jsonb; guarded text[]; field_id text; previous numeric;
begin
 if current_setting('rpg.atomic_adjustment',true)='on' or private.can_manage_campaign(new.campaign_id) then return new; end if;
 if tg_op='UPDATE' and new.template_id is distinct from old.template_id then raise exception 'only the campaign master can change a sheet template' using errcode='42501'; end if;
 select schema into template_schema from public.system_templates where id=new.template_id;
 if tg_op='INSERT' and private.one_ring_v3(template_schema) then
  perform private.one_ring_creation(new.values,new.name);
  return new;
 end if;
 guarded:=array(select currency->>'field' from jsonb_array_elements(coalesce(template_schema->'meta_currencies','[]'::jsonb)) currency where currency->>'mode'='pool');
 -- Na criação, um recurso que a regra obriga a igualar a outro campo (initial_equal) é
 -- conferido por validate_rules, no mesmo INSERT.
 if tg_op='INSERT' then
  guarded:=array(select field from unnest(guarded) field where not exists(
   select 1 from jsonb_array_elements(coalesce(template_schema->'creation_rules','[]'::jsonb)) rule,
    jsonb_array_elements(coalesce(rule->'initial_equal','[]'::jsonb)) pair
   where rule->>'type'='priority_points' and pair->>'field'=field));
 end if;
 if template_schema->>'experience_field' is not null then guarded:=array_append(guarded,template_schema->>'experience_field'); end if;
 foreach field_id in array guarded loop
  previous:=0;
  if tg_op='UPDATE' and jsonb_typeof(old.values->field_id)='number' then previous:=(old.values->>field_id)::numeric; end if;
  if jsonb_typeof(new.values->field_id)='number' and (new.values->>field_id)::numeric>previous then raise exception 'only the campaign master can raise %',field_id using errcode='42501'; end if;
 end loop;
 return new;
end $function$;
