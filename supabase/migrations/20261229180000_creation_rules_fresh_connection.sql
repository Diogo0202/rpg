-- FIC-07/08: em conexão nova current_setting(..., true) devolve NULL, a condição
-- "not (NULL = 'on' and quem gerencia)" vira NULL e dono e mestre pulavam as regras
-- de criação. O resultado dependia do histórico da conexão.
CREATE OR REPLACE FUNCTION private.validate_sheet_rules()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  template_schema jsonb;
  field_definition jsonb;
  field_value jsonb;
  violations text[];
begin
  select schema into template_schema from public.system_templates
   where id = new.template_id and campaign_id = new.campaign_id;
  if template_schema is null then return new; end if;  -- the existing value triggers reject this case

  for field_definition in select value from jsonb_array_elements(coalesce(template_schema -> 'fields', '[]'::jsonb)) loop
    field_value := new.values -> (field_definition ->> 'id');
    if field_definition ->> 'kind' = 'number' and jsonb_typeof(field_value) = 'number' then
      if (jsonb_typeof(field_definition -> 'min') = 'number' and (field_value #>> '{}')::numeric < (field_definition ->> 'min')::numeric)
         or (jsonb_typeof(field_definition -> 'max') = 'number' and (field_value #>> '{}')::numeric > (field_definition ->> 'max')::numeric) then
        raise exception 'field % is outside its limits', field_definition ->> 'id' using errcode = '23514';
      end if;
    end if;
  end loop;

  -- Restoring a backup re-creates a sheet that may already have advanced past
  -- its creation distribution; restore_character_backup sets this marker. A
  -- backup is a client-supplied file, so only a campaign manager may skip the rules.
  if tg_op = 'INSERT' and not (coalesce(current_setting('rpg.restoring_backup', true), '') = 'on'
                               and private.can_manage_campaign(new.campaign_id)) then
    violations := private.creation_rule_violations(template_schema, new.values);
    if cardinality(violations) > 0 then
      raise exception 'creation rules violated: %', array_to_string(violations, ', ') using errcode = '23514';
    end if;
  end if;
  return new;
end;
$function$;
