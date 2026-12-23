-- ============================================================
-- Contratos: libera anexar, atualizar e editar para TODA a equipe (Isa, Emanuel, Raíssa, Jesse e Renato)
-- Corrige o erro "new row violates row-level security policy" ao anexar contratos e aditivos.
-- Execute no SQL Editor do Supabase. Pode rodar mais de uma vez.
-- ============================================================

-- 1) Quem é "equipe de contratos": qualquer perfil ativo, menos somente-leitura
create or replace function equipe_contratos()
returns boolean language sql security definer stable as $$
  select coalesce(
    (select role in ('gerente','supervisor','consultor','assistente') and coalesce(is_active, true) from profiles where id = auth.uid()),
    false
  )
$$;

-- 2) Armazenamento dos PDFs (era só supervisor: o erro vinha daqui)
drop policy if exists "contratos-education: ler"      on storage.objects;
drop policy if exists "contratos-education: escrever" on storage.objects;
create policy "contratos-education: ler" on storage.objects
  for select using (bucket_id = 'contratos-education' and equipe_contratos());
create policy "contratos-education: escrever" on storage.objects
  for all using (bucket_id = 'contratos-education' and equipe_contratos())
  with check (bucket_id = 'contratos-education' and equipe_contratos());

-- 3) Tabelas do módulo
drop policy if exists "contratos_series: ler"        on contratos_series;
drop policy if exists "contratos_series: escrever"   on contratos_series;
create policy "contratos_series: ler"      on contratos_series for select using (equipe_contratos());
create policy "contratos_series: escrever" on contratos_series for all using (equipe_contratos()) with check (equipe_contratos());

drop policy if exists "contratos_aditivos: ler"      on contratos_aditivos;
drop policy if exists "contratos_aditivos: escrever" on contratos_aditivos;
create policy "contratos_aditivos: ler"      on contratos_aditivos for select using (equipe_contratos());
create policy "contratos_aditivos: escrever" on contratos_aditivos for all using (equipe_contratos()) with check (equipe_contratos());

drop policy if exists "Ver arquivos contratos"     on contratos_arquivos;
drop policy if exists "Inserir arquivos contratos" on contratos_arquivos;
drop policy if exists "Deletar arquivos contratos" on contratos_arquivos;
create policy "Ver arquivos contratos"     on contratos_arquivos for select using (equipe_contratos());
create policy "Inserir arquivos contratos" on contratos_arquivos for insert with check (equipe_contratos());
create policy "Deletar arquivos contratos" on contratos_arquivos for delete using (equipe_contratos());

drop policy if exists "b2b_escolas: ler"      on b2b_escolas;
drop policy if exists "b2b_escolas: escrever" on b2b_escolas;
create policy "b2b_escolas: ler"      on b2b_escolas for select using (equipe_contratos());
create policy "b2b_escolas: escrever" on b2b_escolas for all using (equipe_contratos()) with check (equipe_contratos());

drop policy if exists "b2b_hist: ler"     on b2b_escolas_historico;
drop policy if exists "b2b_hist: inserir" on b2b_escolas_historico;
create policy "b2b_hist: ler"     on b2b_escolas_historico for select using (equipe_contratos());
create policy "b2b_hist: inserir" on b2b_escolas_historico for insert with check (equipe_contratos());

drop policy if exists "contratos_reajustes: ler"      on contratos_reajustes;
drop policy if exists "contratos_reajustes: escrever" on contratos_reajustes;
create policy "contratos_reajustes: ler"      on contratos_reajustes for select using (equipe_contratos());
create policy "contratos_reajustes: escrever" on contratos_reajustes for all using (equipe_contratos()) with check (equipe_contratos());

-- 4) CONFERIR o perfil de cada pessoa da equipe (papel e se está ativa)
select email, full_name, role, is_active
from profiles
where email ilike any (array['%isabela%','%emmanuel%','%emanuel%','%raissa%','%jesse%','%comercial.education%','%renato%'])
order by full_name;
-- Quem aparecer como "readonly" ou com is_active = false NÃO consegue editar. Para liberar, veja o final do arquivo.

select 'Acesso da equipe aos contratos liberado ✅' as resultado;

-- ------------------------------------------------------------
-- OPCIONAL (só se alguém da lista acima aparecer como readonly ou inativo): descomente, ajuste o e-mail e rode.
-- update profiles set role = 'consultor', is_active = true where email = 'EMAIL_DA_PESSOA';
-- ------------------------------------------------------------
