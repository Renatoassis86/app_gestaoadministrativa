-- Escolas B2B · Eskolare 2027 (módulo Contratos): ficha de validação de cada escola antes do cadastro no Portal B2B. Seguro para rodar mais de uma vez.
-- Depois de rodar este arquivo, rode supabase/add_escolas_b2b_carga.sql (carga inicial das 14 escolas).

create table if not exists b2b_escolas (
  id                 uuid primary key default gen_random_uuid(),
  escola_id          uuid references escolas(id) on delete set null,     -- vínculo com o cadastro (anexa o contrato em PDF)
  -- 1. controle
  numero             int,
  escola             text not null,
  situacao           text check (situacao in ('Não cadastrada','Cadastrada até antes do pedido','Cadastrada – pedido gerado com erros','Parceria antiga inativa na Eskolare','Pedido gerado','Boletos enviados')),
  responsavel        text check (responsavel in ('Isa','Raissa','Renato')),
  status             text not null default 'A validar' check (status in ('A validar','Em validação','Validado','Com pendência')),
  -- 2. identificação
  cnpj               text, razao_social text, nome_plataforma text, logo_enviada boolean, inscricao_estadual text,
  -- 3. endereço (entrega e faturamento)
  cep text, rua text, numero_end text, complemento text, bairro text, cidade text, uf text,
  -- 4. contato de acesso ao portal
  portal_nome text, portal_cargo text, portal_email text, portal_telefone text,
  -- 5. financeiro
  fin_nome text, fin_email text, fin_telefone text,
  -- 6. recebimento dos kits
  rec_nome text, rec_telefone text, rec_horario text,
  -- 7. representante legal
  legal_nome text, legal_email text,
  -- 8. contrato e cobrança
  valor_contrato     numeric(12,2),
  num_parcelas       int check (num_parcelas is null or num_parcelas > 0),
  primeira_parcela   date,
  parcelas_mesmo_dia boolean,
  forma_pagamento    text check (forma_pagamento in ('Boleto','Boleto e Pix','Pix')),
  juros_mes          numeric(5,2) default 1,
  multa              numeric(5,2) default 2,
  descontos          text,
  -- 9. pedido principal
  k_inf2 int, k_inf3 int, k_inf4 int, k_inf5 int, k_1ano int, k_2ano int, k_3ano int, k_4ano int, k_5ano int,
  esp_desc text, esp_qtd int,
  -- 10. preços acordados
  p_infantil numeric(12,2), p_1ano numeric(12,2), p_2a5 numeric(12,2), p_especial numeric(12,2),
  -- 11. outros
  inicio_ano_letivo  date,
  divergencias       text,
  -- controle de conferência: campos que vieram da carga e ninguém confirmou nem editou ainda
  a_conferir         text[] not null default '{}',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  updated_by         uuid references auth.users(id) on delete set null
);
create unique index if not exists b2b_escolas_cnpj_uq on b2b_escolas (cnpj) where cnpj is not null;
create index if not exists b2b_escolas_primeira_parcela_idx on b2b_escolas (primeira_parcela);

create table if not exists b2b_escolas_historico (
  id             uuid primary key default gen_random_uuid(),
  b2b_escola_id  uuid not null references b2b_escolas(id) on delete cascade,
  campo          text not null,
  valor_anterior text,
  valor_novo     text,
  usuario_id     uuid references auth.users(id) on delete set null,
  usuario_nome   text,
  created_at     timestamptz not null default now()
);
create index if not exists b2b_hist_escola_idx on b2b_escolas_historico (b2b_escola_id, created_at desc);

-- Acesso: quem vê tudo no módulo também edita (Isa, Raissa, Renato). O histórico só aceita inserção e leitura.
alter table b2b_escolas enable row level security;
drop policy if exists "b2b_escolas: ler" on b2b_escolas;
drop policy if exists "b2b_escolas: escrever" on b2b_escolas;
create policy "b2b_escolas: ler"      on b2b_escolas for select using (can_view_all());
create policy "b2b_escolas: escrever" on b2b_escolas for all using (can_view_all()) with check (can_view_all());

alter table b2b_escolas_historico enable row level security;
drop policy if exists "b2b_hist: ler" on b2b_escolas_historico;
drop policy if exists "b2b_hist: inserir" on b2b_escolas_historico;
create policy "b2b_hist: ler"     on b2b_escolas_historico for select using (can_view_all());
create policy "b2b_hist: inserir" on b2b_escolas_historico for insert with check (can_view_all());
