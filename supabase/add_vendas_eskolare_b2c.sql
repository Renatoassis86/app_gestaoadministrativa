-- Vendas das lojas Eskolare (B2C): pedidos, famílias, carrinhos abandonados e cancelamentos por escola (módulo Financeiro).
-- Seguro para rodar mais de uma vez. Só gerente e supervisor leem (tem nome de responsável e de aluno).
-- Quem grava: a sincronização (raspagem hoje, API depois) pela rota /api/vendas-esk/sincronizar, com a chave de serviço.

create table if not exists vendas_esk_pedidos (
  numero            text primary key,                 -- número do pedido na Eskolare
  ciclo             int  not null,
  status            text not null,                    -- invoiced, delivered, payment-pending, payment-denied, canceled, reversed
  total             numeric(14,2) not null default 0,
  criado_em         timestamptz not null,
  escola            text not null,
  responsavel       text,
  aluno             text,
  kit               text,
  meio              text,                             -- pix, creditCard, billingNote...
  parcelas          int,
  status_pagamento  text,                             -- authorized, waiting, not-authorized, cancelled, refunded, reversed
  reembolsado       numeric(14,2) not null default 0,
  atualizado_em     timestamptz not null default now()
);
create index if not exists vendas_esk_pedidos_escola_idx on vendas_esk_pedidos (escola);
create index if not exists vendas_esk_pedidos_ciclo_idx  on vendas_esk_pedidos (ciclo, criado_em);

create table if not exists vendas_esk_carrinhos (
  uid            text primary key,
  total          numeric(14,2) not null default 0,
  criado_em      timestamptz not null,
  atualizado_em_eskolare timestamptz,
  escola         text,
  responsavel    text,
  itens          int not null default 0,
  atualizado_em  timestamptz not null default now()
);
create index if not exists vendas_esk_carrinhos_escola_idx on vendas_esk_carrinhos (escola);

-- Totais que não vêm linha a linha (carrinhos enviados, saldo financeiro etc.)
create table if not exists vendas_esk_meta (
  chave          text primary key,
  valor          jsonb not null,
  atualizado_em  timestamptz not null default now()
);

alter table vendas_esk_pedidos   enable row level security;
alter table vendas_esk_carrinhos enable row level security;
alter table vendas_esk_meta      enable row level security;
drop policy if exists vendas_esk_pedidos_ler   on vendas_esk_pedidos;
drop policy if exists vendas_esk_carrinhos_ler on vendas_esk_carrinhos;
drop policy if exists vendas_esk_meta_ler      on vendas_esk_meta;
create policy vendas_esk_pedidos_ler   on vendas_esk_pedidos   for select to authenticated
  using ((select role in ('gerente','supervisor') from profiles where id = auth.uid()));
create policy vendas_esk_carrinhos_ler on vendas_esk_carrinhos for select to authenticated
  using ((select role in ('gerente','supervisor') from profiles where id = auth.uid()));
create policy vendas_esk_meta_ler      on vendas_esk_meta      for select to authenticated
  using ((select role in ('gerente','supervisor') from profiles where id = auth.uid()));
