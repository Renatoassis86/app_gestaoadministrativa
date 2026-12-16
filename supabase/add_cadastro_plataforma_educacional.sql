-- ============================================================
-- Cadastro Plataforma Educacional (Campus Virtual) — gestores e professores por escola
-- Somente ACRESCENTA tabelas. Seguro para rodar mais de uma vez.
--
-- Segurança: RLS ligado e NENHUMA policy. Ninguém acessa pela API pública; todo acesso passa
-- pelo servidor do app (sessão do comercial ou PIN da escola).
-- Onde rodar: Supabase > SQL Editor > New query > colar tudo > Run.
-- ============================================================

create table if not exists cpp_cadastros (
  id               uuid primary key default gen_random_uuid(),
  escola_id        uuid not null references escolas(id) on delete cascade,
  status           text not null default 'rascunho'
        check (status in ('rascunho','enviado','em_preenchimento','respondido','aplicado')),
  obs_comercial    text,
  respondente_nome  text,
  respondente_cargo text,

  -- Acesso da escola (link + PIN), mesmo modelo da ficha Eskolare
  token            text unique,
  pin_hash         text,
  tentativas       int  not null default 0,
  bloqueado_ate    timestamptz,
  link_revogado    boolean not null default false,
  sessao_hash      text,
  sessao_expira    timestamptz,
  ultimo_acesso_em timestamptz,

  enviado_em       timestamptz,
  respondido_em    timestamptz,
  aplicado_em      timestamptz,
  created_by       uuid references profiles(id) on delete set null,
  enviado_por_id   uuid references profiles(id) on delete set null,   -- login de quem gerou o link (governança)
  aplicado_por_id  uuid references profiles(id) on delete set null,   -- login de quem marcou como aplicado
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (escola_id)
);

create table if not exists cpp_pessoas (
  id           uuid primary key default gen_random_uuid(),
  cadastro_id  uuid not null references cpp_cadastros(id) on delete cascade,
  origem       text not null check (origem in ('existente','nova')),
  nome         text not null default '',     -- linha nova nasce vazia; a escola preenche com autossalvamento
  email        text not null default '',
  papel_atual  text check (papel_atual in ('gestor','professor')),   -- só para quem já está cadastrado
  decisao      text check (decisao in ('manter','desligar','trocar_email','mudar_papel')),  -- só para existentes
  email_novo   text,
  papel_novo   text check (papel_novo in ('gestor','professor')),    -- nova pessoa: nível; existente: se mudar nível
  cargo        text,
  curriculos   text,                         -- série do professor (Infantil 2 ... 5º ano)
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Se a tabela já existia (versão anterior), garante que linhas novas possam nascer vazias:
alter table cpp_pessoas alter column nome  set default '';
alter table cpp_pessoas alter column email set default '';

create index if not exists idx_cpp_pessoas_cadastro on cpp_pessoas(cadastro_id);

create table if not exists cpp_eventos (
  id          uuid primary key default gen_random_uuid(),
  cadastro_id uuid not null references cpp_cadastros(id) on delete cascade,
  tipo        text not null,
  autor       text not null default 'sistema' check (autor in ('comercial','escola','sistema')),
  detalhe     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists idx_cpp_eventos_cadastro on cpp_eventos(cadastro_id, created_at desc);

alter table cpp_cadastros enable row level security;
alter table cpp_pessoas   enable row level security;
alter table cpp_eventos   enable row level security;

create or replace function cpp_touch() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists trg_cpp_cadastros_updated on cpp_cadastros;
create trigger trg_cpp_cadastros_updated before update on cpp_cadastros for each row execute function cpp_touch();
drop trigger if exists trg_cpp_pessoas_updated on cpp_pessoas;
create trigger trg_cpp_pessoas_updated before update on cpp_pessoas for each row execute function cpp_touch();

-- Governança: registra quem criou/alterou/apagou (visível só ao dono). Só se o sistema de auditoria já estiver instalado.
do $$
begin
  if exists (select 1 from pg_proc where proname = 'audit_trigger') then
    drop trigger if exists trg_auditoria on public.cpp_cadastros;
    create trigger trg_auditoria after insert or update or delete on public.cpp_cadastros for each row execute function public.audit_trigger();
    drop trigger if exists trg_auditoria on public.cpp_pessoas;
    create trigger trg_auditoria after insert or update or delete on public.cpp_pessoas for each row execute function public.audit_trigger();
  end if;
end $$;

-- Quem da equipe enviou o link (governança)
alter table cpp_cadastros add column if not exists responsavel text;
alter table cpp_cadastros drop constraint if exists cpp_cadastros_responsavel_check;
alter table cpp_cadastros add constraint cpp_cadastros_responsavel_check check (responsavel is null or responsavel in ('Emanuel','Renato','Raissa','Jesse'));

-- Para quem já rodou a versão anterior:
alter table cpp_cadastros add column if not exists enviado_por_id  uuid references profiles(id) on delete set null;
alter table cpp_cadastros add column if not exists aplicado_por_id uuid references profiles(id) on delete set null;
alter table cpp_pessoas drop column if exists serie_turma;
alter table cpp_pessoas drop column if exists obs;

-- Séries do painel Oikos marcadas pela escola e quantidade de alunos: {"Infantil 2": 25, "1º ano": 30}
alter table cpp_cadastros add column if not exists series_alunos jsonb not null default '{}'::jsonb;

notify pgrst, 'reload schema';
select 'Cadastro Plataforma Educacional (séries e alunos) instalado ✅' as resultado;
