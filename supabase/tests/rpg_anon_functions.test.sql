-- Funções de public que o visitante sem conta executa. get_shared_sheet é a leitura do
-- link; marketplace_search e marketplace_is_moderator ficam públicas de propósito
-- (20270113100000). Uma função nova nesta lista precisa de justificativa aqui.
-- Vale para toda função de public, com ou sem security definer.
begin;
select plan(2);

select ok(has_function_privilege('anon', 'public.get_shared_sheet(text)', 'execute'), 'the shared sheet read is public');

select is_empty($$
  select p.oid::regprocedure::text collate "C"
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
     -- Funções de extensão (vector, pgtap) não são do produto.
     and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  except
  select name collate "C" from unnest(array[
    'get_shared_sheet(text)',
    'marketplace_is_moderator()',
    'marketplace_search(text,text[],integer,integer,text)'
  ]) as name
$$, 'no other function of public is executable by anon');

select * from finish();
rollback;
