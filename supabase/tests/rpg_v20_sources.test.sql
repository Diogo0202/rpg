begin;
select plan(10);
insert into auth.users(id,email) values
 ('11000000-0000-4000-8000-000000000091','v20-books-owner@example.test'),
 ('11000000-0000-4000-8000-000000000092','v20-books-player@example.test'),
 ('11000000-0000-4000-8000-000000000093','v20-books-other@example.test');
insert into public.campaigns(id,owner_id,name) values
 ('21000000-0000-4000-8000-000000000091','11000000-0000-4000-8000-000000000091','Biblioteca V20'),
 ('21000000-0000-4000-8000-000000000092','11000000-0000-4000-8000-000000000091','Outra crônica');
insert into public.campaign_members(campaign_id,user_id,role) values
 ('21000000-0000-4000-8000-000000000091','11000000-0000-4000-8000-000000000092','player');
set local role authenticated;
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000091',true);
select is((select count(*) from public.v20_books('21000000-0000-4000-8000-000000000091') where not enabled and can_manage),11::bigint,'owner starts with optional books disabled');
select public.v20_set_book('21000000-0000-4000-8000-000000000091','rites_of_the_blood',true);
select public.v20_set_book('21000000-0000-4000-8000-000000000091','rites_of_the_blood',true);
select is((select count(*) from public.v20_campaign_books),1::bigint,'retry is idempotent');
select is((select count(*) from public.v20_books('21000000-0000-4000-8000-000000000092') where enabled),0::bigint,'second campaign has its own selection');
select throws_ok($$select public.v20_set_book('21000000-0000-4000-8000-000000000091','invented',true)$$,'22023',null,'unknown book refused');
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000092',true);
select ok((select enabled and not can_manage from public.v20_books('21000000-0000-4000-8000-000000000091') where source_id='rites_of_the_blood'),'member sees selected books');
select throws_ok($$select public.v20_set_book('21000000-0000-4000-8000-000000000091','rites_of_the_blood',false)$$,'42501',null,'player cannot disable books');
select throws_ok($$insert into public.v20_campaign_books values ('21000000-0000-4000-8000-000000000091','v20_companion')$$,'42501',null,'direct insert also respects permissions');
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000093',true);
select is_empty($$select * from public.v20_books('21000000-0000-4000-8000-000000000091')$$,'outsider sees no campaign books');
select is_empty($$select * from public.v20_campaign_books$$,'table is private to the campaign');
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000091',true);
select public.v20_set_book('21000000-0000-4000-8000-000000000091','rites_of_the_blood',false);
select is((select enabled from public.v20_books('21000000-0000-4000-8000-000000000091') where source_id='rites_of_the_blood'),false,'owner can remove a source');
select * from finish();
rollback;
