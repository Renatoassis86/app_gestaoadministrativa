-- GOVERNANÇA: registra automaticamente quem criou/alterou/apagou o quê (com o antes e depois) nas tabelas principais.
-- Só o dono (Renato) lê o registro. A tela fica em /governanca. Seguro para rodar mais de uma vez.

-- 1) quem é o dono (mesma lista do código: src/lib/governanca.ts)
create or replace function public.eh_dono_governanca() returns boolean language sql stable security definer set search_path = public as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) in ('renatoarkos@gmail.com', 'renato086@gmail.com')
      or lower(coalesce(auth.jwt() ->> 'email', '')) like 'renato.consultoria@%'
$$;

-- 2) só o dono lê o registro (antes qualquer gerente/supervisor lia)
alter table public.audit_log enable row level security;
drop policy if exists "Gerente lê audit log" on public.audit_log;
drop policy if exists "Ver audit log" on public.audit_log;
drop policy if exists "Governança: só o dono lê" on public.audit_log;
create policy "Governança: só o dono lê" on public.audit_log for select using (public.eh_dono_governanca());
alter table public.audit_log alter column record_id type text using record_id::text;   -- tabelas sem "id" (ex.: reajustes_*) usam outra chave

-- 3) gravação automática (nunca derruba a operação do usuário se o registro falhar)
create or replace function public.audit_trigger() returns trigger language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); em text := auth.jwt() ->> 'email'; antes jsonb; depois jsonb; rid text;
begin
  begin
    antes  := case when TG_OP in ('UPDATE','DELETE') then to_jsonb(OLD) end;
    depois := case when TG_OP in ('INSERT','UPDATE') then to_jsonb(NEW) end;
    if TG_OP = 'UPDATE' and (depois - 'updated_at') = (antes - 'updated_at') then return NEW; end if;   -- nada mudou de verdade
    rid := coalesce((coalesce(depois, antes)) ->> 'id', (coalesce(depois, antes)) ->> 'reajuste_id');
    insert into public.audit_log (user_id, user_email, action, table_name, record_id, old_data, new_data)
    values (case when exists (select 1 from public.profiles where id = uid) then uid end, em, TG_OP, TG_TABLE_NAME, rid, antes, depois);
  exception when others then null;
  end;
  return coalesce(NEW, OLD);
end $$;

-- 4) liga o registro nas tabelas principais (as que existirem)
do $$ declare t text; begin
  foreach t in array array[
    'b2b_escolas','contratos_reajustes','reajustes_alunos','reajustes_precos','reajustes_pagamento','reajustes_aditivo','contratos_reajustes_colunas',
    'contratos','contratos_aditivos','contratos_arquivos','contratos_bilinguismo','contratos_series',
    'escolas','negociacoes','registros','tarefas','notas_escola','contatos_escola','previsoes_pedidos',
    'eskolare_fichas','formularios','formularios_bilinguismo','agenda_eventos','agenda_participantes','documentos_oficiais',
    'solicitacoes_amostras','transcricoes_reunioes','marketing_briefing_respostas','usuario_escolas_pipeline','profiles'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists trg_auditoria on public.%I', t);
      execute format('create trigger trg_auditoria after insert or update or delete on public.%I for each row execute function public.audit_trigger()', t);
    end if;
  end loop;
end $$;

select count(*) as tabelas_com_registro from pg_trigger where tgname = 'trg_auditoria';
