-- hunter_sheet_state entregava a qualquer membro o em_desespero de qualquer ficha,
-- inclusive de quem mestra e inclusive quando o campo é private.
CREATE OR REPLACE FUNCTION public.hunter_sheet_state(p_sheet_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'auth'
AS $function$
declare
  sheet public.character_sheets;
  pending public.hunter_redemptions;
begin
  if auth.uid() is null then raise exception 'session required' using errcode = '42501'; end if;
  select * into sheet from public.character_sheets where id = p_sheet_id;
  -- O retorno traz valor da ficha e o pedido de Redenção: vale o acesso da própria linha.
  if not found or not ((sheet.owner_id = auth.uid() and private.is_campaign_member(sheet.campaign_id))
                       or private.can_manage_campaign(sheet.campaign_id)) then
    raise exception 'sheet not found' using errcode = '42501';
  end if;
  select * into pending from public.hunter_redemptions where sheet_id = sheet.id and status = 'pending';
  return jsonb_build_object(
    'cell', private.hunter_cell_json(private.hunter_sheet_cell(sheet.id)),
    'in_despair', private.hunter_in_despair(sheet.values),
    'edges_blocked', private.hunter_in_despair(sheet.values),
    'pending_redemption', case when pending.id is null then null else to_jsonb(pending) end);
end;
$function$;
