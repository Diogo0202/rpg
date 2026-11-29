begin;
select plan(14);

select ok(private.system_document_parts_valid('{"name":"Modelo","fields":[]}'::jsonb), 'templates without the new parts stay valid');
select ok(private.system_document_parts_valid('{"provenance":{},"parts":{},"event_kinds":{}}'::jsonb), 'empty parts are valid');

select ok(private.system_document_parts_valid('{"provenance":{"forca":{"source_id":"11111111-1111-4111-8111-111111111111","page":42},"clan":{"page":7},"fome":{"source_id":null,"page":1}}}'::jsonb), 'provenance accepts a page with or without a source');
select ok(not private.system_document_parts_valid('{"provenance":{"forca":{"page":0}}}'::jsonb), 'provenance rejects page zero');
select ok(not private.system_document_parts_valid('{"provenance":{"forca":{"page":2.5}}}'::jsonb), 'provenance rejects a fractional page');
select ok(not private.system_document_parts_valid('{"provenance":{"forca":{"page":3,"note":"x"}}}'::jsonb), 'provenance rejects unknown keys');
select ok(not private.system_document_parts_valid('{"provenance":{"forca":{"source_id":"livro","page":3}}}'::jsonb), 'provenance rejects a source that is not a uuid');
select ok(not private.system_document_parts_valid('{"provenance":[]}'::jsonb), 'provenance must be an object');

select ok(private.system_document_parts_valid('{"parts":{"life_state":{"label":"Estado de vida","json_schema":{"type":"object","properties":{"state":{"type":"string"}}}}}}'::jsonb), 'parts accept an object JSON Schema');
select ok(not private.system_document_parts_valid('{"parts":{"life_state":{"label":"Estado","json_schema":{"type":"array"}}}}'::jsonb), 'parts reject a non-object schema');
select ok(not private.system_document_parts_valid('{"parts":{"Life":{"label":"Estado","json_schema":{"type":"object"}}}}'::jsonb), 'parts reject keys outside the id pattern');

select ok(private.system_document_parts_valid('{"event_kinds":{"hunt":{"label":"Caçada","payload":{"type":"object","required":["prey"]}}}}'::jsonb), 'event kinds accept an object payload schema');
select ok(not private.system_document_parts_valid('{"event_kinds":{"hunt":{"payload":{"type":"object"}}}}'::jsonb), 'event kinds require a label');

select throws_ok(
  $$insert into public.system_templates (campaign_id, owner_id, name, schema)
    values (gen_random_uuid(), gen_random_uuid(), 'Modelo', '{"parts":{"x":1}}'::jsonb)$$,
  '23514', null, 'the table rejects a template with a malformed part');

select * from finish();
rollback;
