-- O Supabase concede EXECUTE a anon em toda função nova de public. As migrations de origem
-- revogaram só de PUBLIC, e estas funções, feitas para usuários com sessão, seguiram abertas a
-- visitantes. Cada uma já recusava quem não tem sessão; aqui a recusa passa a valer antes da chamada.
-- marketplace_search e marketplace_is_moderator continuam públicas de propósito.
revoke execute on function public.compendium_propose_entry(uuid, text, text, integer, text[], text, text, text, text, text, integer, text) from anon;
revoke execute on function public.compendium_review_entry(uuid, text, text) from anon;
revoke execute on function public.marketplace_clone(uuid, uuid, text) from anon;
revoke execute on function public.marketplace_moderate_system(uuid, text, text) from anon;
revoke execute on function public.marketplace_moderation_history(integer, integer) from anon;
revoke execute on function public.marketplace_moderation_queue(integer, integer) from anon;
revoke execute on function public.marketplace_moderation_systems(text, text, integer, integer) from anon;
revoke execute on function public.marketplace_report(uuid, text) from anon;
revoke execute on function public.marketplace_report_copyright(uuid, text, text, text, text, boolean) from anon;
revoke execute on function public.marketplace_resolve_report(uuid, text, text) from anon;
revoke execute on function public.marketplace_vote(uuid, integer) from anon;
