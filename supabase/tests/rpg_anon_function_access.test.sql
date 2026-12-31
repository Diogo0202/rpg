begin;
select plan(3);

select is(
  (select array_agg(p.oid::regprocedure::text order by p.oid::regprocedure::text)
     from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prosecdef
      and has_function_privilege('anon', p.oid, 'execute')),
  array['get_shared_sheet(text)', 'marketplace_is_moderator()', 'marketplace_search(text,text[],integer,integer,text)'],
  'visitors only reach the shared sheet read, the marketplace search and the moderator check'
);

select ok(
  (select bool_and(has_function_privilege('authenticated', name::regprocedure, 'execute'))
     from unnest(array[
       'public.compendium_propose_entry(uuid,text,text,integer,text[],text,text,text,text,text,integer,text)',
       'public.compendium_review_entry(uuid,text,text)',
       'public.marketplace_clone(uuid,uuid,text)',
       'public.marketplace_moderate_system(uuid,text,text)',
       'public.marketplace_moderation_history(integer,integer)',
       'public.marketplace_moderation_queue(integer,integer)',
       'public.marketplace_moderation_systems(text,text,integer,integer)',
       'public.marketplace_report(uuid,text)',
       'public.marketplace_report_copyright(uuid,text,text,text,text,boolean)',
       'public.marketplace_resolve_report(uuid,text,text)',
       'public.marketplace_vote(uuid,integer)'
     ]) name),
  'signed-in users keep the marketplace and compendium functions'
);

set local role anon;
select throws_ok(
  $$ select public.marketplace_vote('d1200000-0000-4000-8000-000000000001', 1) $$,
  '42501', 'permission denied for function marketplace_vote',
  'visitors are stopped before the function body runs'
);
reset role;

select * from finish();
rollback;
