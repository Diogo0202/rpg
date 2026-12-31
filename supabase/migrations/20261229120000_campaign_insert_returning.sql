-- Criar campanha pela web falhava: o insert pede a linha de volta, e a política de
-- leitura só consultava private.is_campaign_member. A função é STABLE e não enxerga a
-- linha inserida no mesmo comando. A comparação direta com owner_id não amplia o
-- acesso, porque a função já libera o dono.
alter policy "campaign members read" on public.campaigns
  using (owner_id = (select auth.uid()) or private.is_campaign_member(id));
