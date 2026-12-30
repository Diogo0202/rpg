-- Equipar em O Um Anel v3 tirava a armadura ao vestir o elmo: os dois são "armor".
create or replace function public.equip_character_item(p_item_id uuid,p_expected_version integer)
returns public.character_inventory language plpgsql security invoker set search_path=pg_catalog,public,private as $$
declare target public.character_inventory; result public.character_inventory; one_ring boolean;
begin
  select * into target from public.character_inventory where id=p_item_id;
  if not found or not private.can_edit_character_inventory(target.sheet_id,target.campaign_id) then
    raise exception 'item access denied' using errcode='42501';
  end if;
  -- Serialize equipment changes for the same character without changing sheet values.
  perform 1 from public.character_sheets where id=target.sheet_id for update;
  select * into target from public.character_inventory where id=p_item_id for update;
  if not found or target.version<>p_expected_version then raise exception 'item version conflict' using errcode='40001'; end if;
  select private.one_ring_v3(t.schema) into one_ring from public.character_sheets s
    join public.system_templates t on t.id=s.template_id and t.campaign_id=s.campaign_id
    where s.id=target.sheet_id and t.status='approved';
  one_ring:=coalesce(one_ring,false);
  if not target.acquired or (not one_ring and target.category not in ('weapon','armor')) then raise exception 'item cannot be equipped'; end if;
  -- O Um Anel soma armadura, elmo e escudo; nos outros sistemas cada categoria tem uma vaga.
  if not one_ring then
    update public.character_inventory set equipped=false where sheet_id=target.sheet_id and category=target.category and equipped and id<>target.id;
  end if;
  update public.character_inventory set equipped=true where id=target.id returning * into result;
  return result;
end;
$$;
