begin;
select plan(43);

insert into auth.users(id,aud,role,email) values
 ('09900000-0000-4000-8000-000000000001','authenticated','authenticated','rito-dono@example.test'),
 ('09900000-0000-4000-8000-000000000002','authenticated','authenticated','rito-mestre@example.test'),
 ('09900000-0000-4000-8000-000000000003','authenticated','authenticated','rito-jogador@example.test'),
 ('09900000-0000-4000-8000-000000000004','authenticated','authenticated','rito-convidado@example.test'),
 ('09900000-0000-4000-8000-000000000005','authenticated','authenticated','rito-fora@example.test');
insert into public.campaigns(id,owner_id,name) values
 ('09910000-0000-4000-8000-000000000001','09900000-0000-4000-8000-000000000001','Ritos'),
 ('09910000-0000-4000-8000-000000000002','09900000-0000-4000-8000-000000000005','Outra');
insert into public.campaign_members(campaign_id,user_id,role) values
 ('09910000-0000-4000-8000-000000000001','09900000-0000-4000-8000-000000000002','master'),
 ('09910000-0000-4000-8000-000000000001','09900000-0000-4000-8000-000000000003','player'),
 ('09910000-0000-4000-8000-000000000001','09900000-0000-4000-8000-000000000004','guest');

set local role authenticated;
select set_config('request.jwt.claim.sub','09900000-0000-4000-8000-000000000001',true);
select lives_ok($$insert into public.one_ring_campaign_rites(campaign_id,name,discipline,test,effect,cost,source) values('09910000-0000-4000-8000-000000000001','Rito dono','abrigo','t','e','c','Caderno da mesa, p. 1')$$,'dono acrescenta rito');
select set_config('request.jwt.claim.sub','09900000-0000-4000-8000-000000000002',true);
select lives_ok($$insert into public.one_ring_campaign_rites(campaign_id,name,discipline,test,effect,cost,source) values('09910000-0000-4000-8000-000000000001','Rito mestre','abrigo','t','e','c','Caderno da mesa, p. 1')$$,'mestre acrescenta rito');
select set_config('request.jwt.claim.sub','09900000-0000-4000-8000-000000000001',true);
select lives_ok($$insert into public.one_ring_campaign_rites(campaign_id,name,discipline,test,effect,cost,source,id) values('09910000-0000-4000-8000-000000000001','Rito base','abrigo','t','e','c','Caderno da mesa, p. 1','09920000-0000-4000-8000-000000000001')$$,'rito de referência');
select throws_ok($$insert into public.one_ring_campaign_rites(campaign_id,name,discipline,test,effect,cost,source) values('09910000-0000-4000-8000-000000000001','Sem fonte','abrigo','t','e','c','   ')$$,'23514',null,'fonte em branco é recusada');
select throws_ok($$insert into public.one_ring_campaign_rites(campaign_id,name,discipline,test,effect,cost,source) values('09910000-0000-4000-8000-000000000001','Fonte nula','abrigo','t','e','c',null)$$,'23502',null,'fonte ausente é recusada');
select throws_ok($$insert into public.one_ring_campaign_rites(campaign_id,name,discipline,test,effect,cost,source,created_by) values('09910000-0000-4000-8000-000000000001','Falsa autoria','abrigo','t','e','c','Caderno da mesa, p. 1','09900000-0000-4000-8000-000000000003')$$,'42501',null,'autoria alheia é recusada');
select is((select version from public.one_ring_campaign_rites where id='09920000-0000-4000-8000-000000000001'),1,'rito nasce na versão 1');
select set_config('request.jwt.claim.sub','09900000-0000-4000-8000-000000000002',true);
select lives_ok($$update public.one_ring_campaign_rites set effect='novo', version=9, campaign_id='09910000-0000-4000-8000-000000000002' where id='09920000-0000-4000-8000-000000000001'$$,'mestre edita');
select is((select version||' '||campaign_id from public.one_ring_campaign_rites where id='09920000-0000-4000-8000-000000000001'),'2 09910000-0000-4000-8000-000000000001','o banco conta a versão e não muda a campanha');
select lives_ok($$update public.one_ring_campaign_rites set created_by='09900000-0000-4000-8000-000000000003' where id='09920000-0000-4000-8000-000000000001'$$,'mestre tenta trocar a autoria');
select is((select created_by from public.one_ring_campaign_rites where id='09920000-0000-4000-8000-000000000001'),'09900000-0000-4000-8000-000000000001'::uuid,'a autoria é preservada');
select lives_ok($$update public.one_ring_campaign_rites set created_by=null where id='09920000-0000-4000-8000-000000000001'$$,'mestre tenta apagar a autoria');
select is((select created_by from public.one_ring_campaign_rites where id='09920000-0000-4000-8000-000000000001'),'09900000-0000-4000-8000-000000000001'::uuid,'a autoria não é apagada');
select set_config('request.jwt.claim.sub','09900000-0000-4000-8000-000000000003',true);
select throws_ok($$insert into public.one_ring_campaign_rites(campaign_id,name,discipline,test,effect,cost,source) values('09910000-0000-4000-8000-000000000001','x jogador','abrigo','t','e','c','Caderno da mesa, p. 1')$$,'42501',null,'jogador não acrescenta rito');
update public.one_ring_campaign_rites set effect='invasão' where id='09920000-0000-4000-8000-000000000001';
delete from public.one_ring_campaign_rites where id='09920000-0000-4000-8000-000000000001';
select is((select effect from public.one_ring_campaign_rites where id='09920000-0000-4000-8000-000000000001'),'novo','jogador lê e não altera nem exclui');
select set_config('request.jwt.claim.sub','09900000-0000-4000-8000-000000000004',true);
select throws_ok($$insert into public.one_ring_campaign_rites(campaign_id,name,discipline,test,effect,cost,source) values('09910000-0000-4000-8000-000000000001','x convidado','abrigo','t','e','c','Caderno da mesa, p. 1')$$,'42501',null,'convidado não acrescenta rito');
update public.one_ring_campaign_rites set effect='invasão' where id='09920000-0000-4000-8000-000000000001';
delete from public.one_ring_campaign_rites where id='09920000-0000-4000-8000-000000000001';
select is((select effect from public.one_ring_campaign_rites where id='09920000-0000-4000-8000-000000000001'),'novo','convidado lê e não altera nem exclui');
select set_config('request.jwt.claim.sub','09900000-0000-4000-8000-000000000005',true);
select throws_ok($$insert into public.one_ring_campaign_rites(campaign_id,name,discipline,test,effect,cost,source) values('09910000-0000-4000-8000-000000000001','x fora','abrigo','t','e','c','Caderno da mesa, p. 1')$$,'42501',null,'conta de fora não acrescenta rito');
select is((select count(*) from public.one_ring_campaign_rites where campaign_id='09910000-0000-4000-8000-000000000001'),0::bigint,'conta de fora não lê ritos');
select set_config('request.jwt.claim.sub','09900000-0000-4000-8000-000000000001',true);
select lives_ok($$insert into public.one_ring_rite_favorites(campaign_id,catalog_rite_id,campaign_rite_id) values('09910000-0000-4000-8000-000000000001','selo-de-bronze',null)$$,'dono favorita rito do catálogo');
select lives_ok($$insert into public.one_ring_rite_favorites(campaign_id,catalog_rite_id,campaign_rite_id) values('09910000-0000-4000-8000-000000000001',null,'09920000-0000-4000-8000-000000000001')$$,'dono favorita rito da campanha');
select is((select count(*) from public.one_ring_rite_favorites),2::bigint,'dono vê só os próprios favoritos');
select set_config('request.jwt.claim.sub','09900000-0000-4000-8000-000000000002',true);
select lives_ok($$insert into public.one_ring_rite_favorites(campaign_id,catalog_rite_id,campaign_rite_id) values('09910000-0000-4000-8000-000000000001','selo-de-bronze',null)$$,'mestre favorita rito do catálogo');
select lives_ok($$insert into public.one_ring_rite_favorites(campaign_id,catalog_rite_id,campaign_rite_id) values('09910000-0000-4000-8000-000000000001',null,'09920000-0000-4000-8000-000000000001')$$,'mestre favorita rito da campanha');
select is((select count(*) from public.one_ring_rite_favorites),2::bigint,'mestre vê só os próprios favoritos');
select set_config('request.jwt.claim.sub','09900000-0000-4000-8000-000000000003',true);
select lives_ok($$insert into public.one_ring_rite_favorites(campaign_id,catalog_rite_id,campaign_rite_id) values('09910000-0000-4000-8000-000000000001','selo-de-bronze',null)$$,'jogador favorita rito do catálogo');
select lives_ok($$insert into public.one_ring_rite_favorites(campaign_id,catalog_rite_id,campaign_rite_id) values('09910000-0000-4000-8000-000000000001',null,'09920000-0000-4000-8000-000000000001')$$,'jogador favorita rito da campanha');
select is((select count(*) from public.one_ring_rite_favorites),2::bigint,'jogador vê só os próprios favoritos');
select throws_ok($$insert into public.one_ring_rite_favorites(campaign_id,catalog_rite_id,campaign_rite_id) values('09910000-0000-4000-8000-000000000001','selo-de-bronze',null)$$,'23505',null,'favorito não se repete');
select throws_ok($$insert into public.one_ring_rite_favorites(campaign_id,catalog_rite_id,campaign_rite_id) values('09910000-0000-4000-8000-000000000001','inventado',null)$$,'23514',null,'rito fora do catálogo é recusado');
select throws_ok($$insert into public.one_ring_rite_favorites(campaign_id,catalog_rite_id,campaign_rite_id) values('09910000-0000-4000-8000-000000000001','memoria-dos-marcos','09920000-0000-4000-8000-000000000001')$$,'23514',null,'um favorito aponta para um rito só');
select throws_ok($$insert into public.one_ring_rite_favorites(campaign_id,catalog_rite_id,campaign_rite_id,user_id) values('09910000-0000-4000-8000-000000000001','memoria-dos-marcos',null,'09900000-0000-4000-8000-000000000001')$$,'42501',null,'jogador não grava favorito de outra pessoa');
select set_config('request.jwt.claim.sub','09900000-0000-4000-8000-000000000004',true);
select throws_ok($$insert into public.one_ring_rite_favorites(campaign_id,catalog_rite_id,campaign_rite_id) values('09910000-0000-4000-8000-000000000001','selo-de-bronze',null)$$,'42501',null,'convidado não grava favorito');
select set_config('request.jwt.claim.sub','09900000-0000-4000-8000-000000000005',true);
select throws_ok($$insert into public.one_ring_rite_favorites(campaign_id,catalog_rite_id,campaign_rite_id) values('09910000-0000-4000-8000-000000000001','selo-de-bronze',null)$$,'42501',null,'conta de fora não grava favorito');
select throws_ok($$insert into public.one_ring_rite_favorites(campaign_id,catalog_rite_id,campaign_rite_id) values('09910000-0000-4000-8000-000000000002',null,'09920000-0000-4000-8000-000000000001')$$,'23503',null,'rito de outra campanha é recusado pela chave composta');
select is((select count(*) from public.one_ring_rite_favorites),0::bigint,'conta de fora não vê favoritos');
select set_config('request.jwt.claim.sub','09900000-0000-4000-8000-000000000001',true);
delete from public.one_ring_rite_favorites where user_id='09900000-0000-4000-8000-000000000003';
select set_config('request.jwt.claim.sub','09900000-0000-4000-8000-000000000003',true);
select is((select count(*) from public.one_ring_rite_favorites),2::bigint,'o dono não apaga favorito alheio');
select set_config('request.jwt.claim.sub','09900000-0000-4000-8000-000000000001',true);
select lives_ok($$delete from public.one_ring_campaign_rites where id='09920000-0000-4000-8000-000000000001'$$,'dono exclui rito');
select set_config('request.jwt.claim.sub','09900000-0000-4000-8000-000000000003',true);
select is((select count(*) from public.one_ring_rite_favorites),1::bigint,'excluir o rito remove o favorito dele');
set local role anon;
select throws_ok($$select 1 from public.one_ring_campaign_rites$$,'42501',null,'anon não lê ritos');
select throws_ok($$select 1 from public.one_ring_rite_favorites$$,'42501',null,'anon não lê favoritos');
reset role;
select lives_ok($$delete from auth.users where id='09900000-0000-4000-8000-000000000002'$$,'a conta do mestre pode ser excluída');
select is((select created_by from public.one_ring_campaign_rites where name='Rito mestre'),null::uuid,'o rito fica sem autoria');

select * from finish();
rollback;
