-- Funções de public que o visitante sem conta executa. A única que o cofre abriu é
-- get_shared_sheet; as demais são do marketplace e do compêndio e já existiam.
-- Uma função nova nesta lista precisa de justificativa aqui.
begin;
select plan(2);

select ok(has_function_privilege('anon', 'public.get_shared_sheet(text)', 'execute'), 'the shared sheet read is public');

-- No Supabase real as funções de marketplace e compêndio também aparecem (concessão
-- padrão anterior ao cofre); no PGlite, não. Por isso o teste cobra só o excedente.
select is_empty($$
  select p.oid::regprocedure::text collate "C"
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
     -- Funções de extensão (vector, pgtap) não são do produto.
     and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  except
  select name collate "C" from unnest(array[
    'compendium_propose_entry(uuid,text,text,integer,text[],text,text,text,text,text,integer,text)',
    'compendium_review_entry(uuid,text,text)',
    'get_shared_sheet(text)',
    'marketplace_clone(uuid,uuid,text)',
    'marketplace_is_moderator()',
    'marketplace_moderate_system(uuid,text,text)',
    'marketplace_moderation_history(integer,integer)',
    'marketplace_moderation_queue(integer,integer)',
    'marketplace_moderation_systems(text,text,integer,integer)',
    'marketplace_report(uuid,text)',
    'marketplace_report_copyright(uuid,text,text,text,text,boolean)',
    'marketplace_resolve_report(uuid,text,text)',
    'marketplace_search(text,text[],integer,integer,text)',
    'marketplace_vote(uuid,integer)'
  ]) as name
$$, 'no other function of public is executable by anon');

select * from finish();
rollback;
