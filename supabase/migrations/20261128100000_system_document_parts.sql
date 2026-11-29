-- M0 da modelagem orientada a documentos (docs/adr/0003-modelagem-orientada-a-documentos.md).
-- O documento do sistema ganha três partes opcionais:
--   provenance:  página do PDF de cada campo ou regra ({ source_id, page }).
--   parts:       partes da ficha que hoje são tabelas próprias ({ label, json_schema }).
--   event_kinds: tipos de evento do fluxo da ficha ({ label, payload }).
-- Os modelos gravados não mudam: sem a chave, a parte vale como vazia.
-- A validação usa só jsonb_typeof, sem pg_jsonschema, porque a extensão não está confirmada
-- no projeto Supabase de produção nem existe no PGlite dos testes.

create or replace function private.system_document_schema_valid(doc jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(doc) = 'object'
    and doc ->> 'type' = 'object'
    and octet_length(doc::text) <= 16384
$$;

create or replace function private.system_document_entries_valid(
  doc jsonb, max_entries integer, body_key text
)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  entry record;
begin
  if jsonb_typeof(doc) is distinct from 'object' then
    return false;
  end if;
  if (select count(*) from jsonb_object_keys(doc)) > max_entries then
    return false;
  end if;
  for entry in select key, value from jsonb_each(doc) loop
    if entry.key !~ '^[a-z][a-z0-9_]{1,63}$'
       or jsonb_typeof(entry.value) is distinct from 'object'
       or exists (select 1 from jsonb_object_keys(entry.value) as k where k not in ('label', body_key))
       or jsonb_typeof(entry.value -> 'label') is distinct from 'string'
       or char_length(entry.value ->> 'label') not between 1 and 80
       or not private.system_document_schema_valid(entry.value -> body_key) then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

create or replace function private.system_document_provenance_valid(doc jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  entry record;
  page jsonb;
  source jsonb;
begin
  if jsonb_typeof(doc) is distinct from 'object' then
    return false;
  end if;
  if (select count(*) from jsonb_object_keys(doc)) > 300 then
    return false;
  end if;
  for entry in select key, value from jsonb_each(doc) loop
    page := entry.value -> 'page';
    source := entry.value -> 'source_id';
    if entry.key !~ '^[a-z][a-z0-9_]{1,63}$'
       or jsonb_typeof(entry.value) is distinct from 'object'
       or exists (select 1 from jsonb_object_keys(entry.value) as k where k not in ('source_id', 'page'))
       or jsonb_typeof(page) is distinct from 'number'
       or (page #>> '{}')::numeric <> trunc((page #>> '{}')::numeric)
       or (page #>> '{}')::numeric not between 1 and 100000
       or (source is not null and jsonb_typeof(source) <> 'null'
           and (jsonb_typeof(source) <> 'string'
                or (source #>> '{}') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')) then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- Confere só o formato das três partes. As referências (cada chave de provenance apontar
-- para um campo ou regra do modelo) ficam no backend, em app/domain/system_document.py.
create or replace function private.system_document_parts_valid(doc jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select (not (doc ? 'provenance') or private.system_document_provenance_valid(doc -> 'provenance'))
    and (not (doc ? 'parts') or private.system_document_entries_valid(doc -> 'parts', 20, 'json_schema'))
    and (not (doc ? 'event_kinds') or private.system_document_entries_valid(doc -> 'event_kinds', 50, 'payload'))
$$;

revoke all on function private.system_document_schema_valid(jsonb) from public;
revoke all on function private.system_document_entries_valid(jsonb, integer, text) from public;
revoke all on function private.system_document_provenance_valid(jsonb) from public;
revoke all on function private.system_document_parts_valid(jsonb) from public;
-- The check runs with the privileges of whoever writes the template.
grant execute on function private.system_document_schema_valid(jsonb) to authenticated, service_role;
grant execute on function private.system_document_entries_valid(jsonb, integer, text) to authenticated, service_role;
grant execute on function private.system_document_provenance_valid(jsonb) to authenticated, service_role;
grant execute on function private.system_document_parts_valid(jsonb) to authenticated, service_role;

alter table public.system_templates
  add constraint system_templates_document_parts_valid
  check (private.system_document_parts_valid(schema));
