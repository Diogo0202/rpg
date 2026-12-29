-- SEGURANÇA: party_status_public é atualizável e roda como o dono, sem RLS. O revoke
-- original citava só public e anon; authenticated mantinha o privilégio padrão do
-- Supabase, e qualquer membro (convidado incluído) renomeava ou apagava fichas.
revoke insert, update, delete, truncate, references, trigger on public.party_status_public from authenticated;
-- Não atualizável e security_invoker; o revoke só deixa a regra uniforme.
revoke insert, update, delete, truncate, references, trigger on public.character_shopping_list_totals from anon, authenticated;
