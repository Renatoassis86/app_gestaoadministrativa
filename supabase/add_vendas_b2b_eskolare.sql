-- Vendas B2B · Eskolare (módulo Financeiro): previsto x realizado por acordo de venda e por parcela.
-- Seguro para rodar mais de uma vez. A carga inicial (posição de 31/12/2026) está no fim do arquivo.
-- Quem grava: a sincronização (raspagem hoje, API depois) pela rota /api/vendas-b2b/sincronizar, com a chave de serviço.
-- Quem lê: qualquer usuário logado.

create table if not exists vendas_b2b_acordos (
  codigo             text primary key,                         -- código do acordo na Eskolare (SAT-XXXXXXX)
  escola             text not null,
  ciclo              int  not null default 2027,
  status_acordo      text not null default 'active' check (status_acordo in ('active','pending','canceled','draft')),
  alunos_previstos   int  not null default 0,
  alunos_realizados  int  not null default 0,
  valor_contratado   numeric(14,2) not null default 0,
  valor_realizado    numeric(14,2) not null default 0,
  pedido_numero      text,
  pedido_status      text,                                      -- payment-pending, payment-approved, invoiced, canceled...
  fonte              text not null default 'carga' check (fonte in ('carga','raspagem','api')),
  atualizado_em      timestamptz not null default now()
);

create table if not exists vendas_b2b_parcelas (
  acordo_codigo  text not null references vendas_b2b_acordos(codigo) on delete cascade,
  numero         int  not null check (numero > 0),
  vencimento     date not null,
  valor_previsto numeric(14,2) not null,
  valor_pago     numeric(14,2) not null default 0,
  pago_em        timestamptz,
  cancelada      boolean not null default false,
  fonte          text not null default 'carga' check (fonte in ('carga','raspagem','api')),
  atualizado_em  timestamptz not null default now(),
  primary key (acordo_codigo, numero)
);
create index if not exists vendas_b2b_parcelas_venc_idx on vendas_b2b_parcelas (vencimento);

create table if not exists vendas_b2b_sincronizacoes (
  id           uuid primary key default gen_random_uuid(),
  fonte        text not null,
  acordos      int  not null default 0,
  parcelas     int  not null default 0,
  ok           boolean not null default true,
  erro         text,
  iniciado_em  timestamptz not null default now()
);

alter table vendas_b2b_acordos         enable row level security;
alter table vendas_b2b_parcelas        enable row level security;
alter table vendas_b2b_sincronizacoes  enable row level security;
drop policy if exists vendas_b2b_acordos_ler  on vendas_b2b_acordos;
drop policy if exists vendas_b2b_parcelas_ler on vendas_b2b_parcelas;
drop policy if exists vendas_b2b_sinc_ler     on vendas_b2b_sincronizacoes;
create policy vendas_b2b_acordos_ler  on vendas_b2b_acordos         for select to authenticated using (true);
create policy vendas_b2b_parcelas_ler on vendas_b2b_parcelas        for select to authenticated using (true);
create policy vendas_b2b_sinc_ler     on vendas_b2b_sincronizacoes  for select to authenticated using (true);

-- Carga inicial: posição de 31/12/2026 (14 acordos ativos com boletos emitidos + Logos School pendente).
-- Parcelas calculadas a partir dos modelos de contrato da Eskolare (valor dividido em partes iguais; a última ajusta os centavos).
insert into vendas_b2b_acordos (codigo, escola, ciclo, status_acordo, alunos_previstos, valor_contratado, pedido_status, fonte) values
  ('SAT-46FWC8R', 'Cultural Empreendimentos Educacionais', 2027, 'active', 40, 41776.00, 'payment-pending', 'carga'),
  ('SAT-378EJGV', 'Instituto Educacional Reverendo Olavo Nunes', 2027, 'active', 118, 139463.20, 'payment-pending', 'carga'),
  ('SAT-3GL96GR', 'Escola Cristã Clássica Coram Deo', 2027, 'active', 65, 64477.92, 'payment-pending', 'carga'),
  ('SAT-46FW9WF', 'Escola Cultura Cristã', 2027, 'active', 62, 64752.80, 'payment-pending', 'carga'),
  ('SAT-55RDYVV', 'Colégio Gauss', 2027, 'active', 268, 297851.20, 'payment-pending', 'carga'),
  ('SAT-5F68JVR', 'Escola Logos School', 2027, 'pending', 74, 92900.00, null, 'carga'),
  ('SAT-5SJ46VJ', 'Escola Cristã Clássica Lumini Deo', 2027, 'active', 17, 21810.80, 'payment-pending', 'carga'),
  ('SAT-64XVRVE', 'Complexo Educacional Florescer', 2027, 'active', 125, 152858.00, 'payment-pending', 'carga'),
  ('SAT-378EHWS', 'Moreh Christian Center', 2027, 'active', 30, 31332.00, 'payment-pending', 'carga'),
  ('SAT-3GL95WK', 'Imago Dei Escola Cristã Clássica', 2027, 'active', 99, 130976.40, 'payment-pending', 'carga'),
  ('SAT-64XVRVA', 'Logos Escola Cristã Clássica', 2027, 'active', 76, 92353.60, 'payment-pending', 'carga'),
  ('SAT-378EHWL', 'Colégio Luz', 2027, 'active', 38, 25431.14, 'payment-pending', 'carga'),
  ('SAT-3GL95WG', 'Escola Lamad', 2027, 'active', 107, 98121.38, 'payment-pending', 'carga'),
  ('SAT-3U44QWC', 'Escola UNIQ', 2027, 'active', 40, 40000.00, 'payment-pending', 'carga'),
  ('SAT-46FW9W7', 'Cidade Viva Academy', 2027, 'active', 421, 528924.40, 'payment-pending', 'carga')
on conflict (codigo) do update set escola = excluded.escola, status_acordo = excluded.status_acordo, alunos_previstos = excluded.alunos_previstos, valor_contratado = excluded.valor_contratado, pedido_status = excluded.pedido_status, atualizado_em = now()
  where vendas_b2b_acordos.fonte = 'carga';

insert into vendas_b2b_parcelas (acordo_codigo, numero, vencimento, valor_previsto, fonte) values
  ('SAT-46FWC8R', 1, '2027-01-11', 10444.00, 'carga'),
  ('SAT-46FWC8R', 2, '2027-02-10', 10444.00, 'carga'),
  ('SAT-46FWC8R', 3, '2027-03-10', 10444.00, 'carga'),
  ('SAT-46FWC8R', 4, '2027-04-10', 10444.00, 'carga'),
  ('SAT-378EJGV', 1, '2027-01-11', 13946.32, 'carga'),
  ('SAT-378EJGV', 2, '2027-02-10', 13946.32, 'carga'),
  ('SAT-378EJGV', 3, '2027-03-10', 13946.32, 'carga'),
  ('SAT-378EJGV', 4, '2027-04-10', 13946.32, 'carga'),
  ('SAT-378EJGV', 5, '2027-05-10', 13946.32, 'carga'),
  ('SAT-378EJGV', 6, '2027-06-10', 13946.32, 'carga'),
  ('SAT-378EJGV', 7, '2027-07-10', 13946.32, 'carga'),
  ('SAT-378EJGV', 8, '2027-08-10', 13946.32, 'carga'),
  ('SAT-378EJGV', 9, '2027-09-10', 13946.32, 'carga'),
  ('SAT-378EJGV', 10, '2027-10-10', 13946.32, 'carga'),
  ('SAT-3GL96GR', 1, '2027-01-11', 8059.74, 'carga'),
  ('SAT-3GL96GR', 2, '2027-02-10', 8059.74, 'carga'),
  ('SAT-3GL96GR', 3, '2027-03-10', 8059.74, 'carga'),
  ('SAT-3GL96GR', 4, '2027-04-10', 8059.74, 'carga'),
  ('SAT-3GL96GR', 5, '2027-05-10', 8059.74, 'carga'),
  ('SAT-3GL96GR', 6, '2027-06-10', 8059.74, 'carga'),
  ('SAT-3GL96GR', 7, '2027-07-10', 8059.74, 'carga'),
  ('SAT-3GL96GR', 8, '2027-08-10', 8059.74, 'carga'),
  ('SAT-46FW9WF', 1, '2027-01-11', 16188.20, 'carga'),
  ('SAT-46FW9WF', 2, '2027-02-10', 16188.20, 'carga'),
  ('SAT-46FW9WF', 3, '2027-03-10', 16188.20, 'carga'),
  ('SAT-46FW9WF', 4, '2027-04-10', 16188.20, 'carga'),
  ('SAT-55RDYVV', 1, '2027-01-11', 24820.93, 'carga'),
  ('SAT-55RDYVV', 2, '2027-02-10', 24820.93, 'carga'),
  ('SAT-55RDYVV', 3, '2027-03-10', 24820.93, 'carga'),
  ('SAT-55RDYVV', 4, '2027-04-10', 24820.93, 'carga'),
  ('SAT-55RDYVV', 5, '2027-05-10', 24820.93, 'carga'),
  ('SAT-55RDYVV', 6, '2027-06-10', 24820.93, 'carga'),
  ('SAT-55RDYVV', 7, '2027-07-10', 24820.93, 'carga'),
  ('SAT-55RDYVV', 8, '2027-08-10', 24820.93, 'carga'),
  ('SAT-55RDYVV', 9, '2027-09-10', 24820.93, 'carga'),
  ('SAT-55RDYVV', 10, '2027-10-10', 24820.93, 'carga'),
  ('SAT-55RDYVV', 11, '2027-11-10', 24820.93, 'carga'),
  ('SAT-55RDYVV', 12, '2027-12-10', 24820.97, 'carga'),
  ('SAT-5SJ46VJ', 1, '2027-01-15', 2181.08, 'carga'),
  ('SAT-5SJ46VJ', 2, '2027-02-15', 2181.08, 'carga'),
  ('SAT-5SJ46VJ', 3, '2027-03-15', 2181.08, 'carga'),
  ('SAT-5SJ46VJ', 4, '2027-04-15', 2181.08, 'carga'),
  ('SAT-5SJ46VJ', 5, '2027-05-15', 2181.08, 'carga'),
  ('SAT-5SJ46VJ', 6, '2027-06-15', 2181.08, 'carga'),
  ('SAT-5SJ46VJ', 7, '2027-07-15', 2181.08, 'carga'),
  ('SAT-5SJ46VJ', 8, '2027-08-15', 2181.08, 'carga'),
  ('SAT-5SJ46VJ', 9, '2027-09-15', 2181.08, 'carga'),
  ('SAT-5SJ46VJ', 10, '2027-10-15', 2181.08, 'carga'),
  ('SAT-64XVRVE', 1, '2027-01-15', 12738.17, 'carga'),
  ('SAT-64XVRVE', 2, '2027-02-15', 12738.17, 'carga'),
  ('SAT-64XVRVE', 3, '2027-03-15', 12738.17, 'carga'),
  ('SAT-64XVRVE', 4, '2027-04-15', 12738.17, 'carga'),
  ('SAT-64XVRVE', 5, '2027-05-15', 12738.17, 'carga'),
  ('SAT-64XVRVE', 6, '2027-06-15', 12738.17, 'carga'),
  ('SAT-64XVRVE', 7, '2027-07-15', 12738.17, 'carga'),
  ('SAT-64XVRVE', 8, '2027-08-15', 12738.17, 'carga'),
  ('SAT-64XVRVE', 9, '2027-09-15', 12738.17, 'carga'),
  ('SAT-64XVRVE', 10, '2027-10-15', 12738.17, 'carga'),
  ('SAT-64XVRVE', 11, '2027-11-15', 12738.17, 'carga'),
  ('SAT-64XVRVE', 12, '2027-12-15', 12738.13, 'carga'),
  ('SAT-378EHWS', 1, '2027-01-25', 5222.00, 'carga'),
  ('SAT-378EHWS', 2, '2027-02-25', 5222.00, 'carga'),
  ('SAT-378EHWS', 3, '2027-03-25', 5222.00, 'carga'),
  ('SAT-378EHWS', 4, '2027-04-25', 5222.00, 'carga'),
  ('SAT-378EHWS', 5, '2027-05-25', 5222.00, 'carga'),
  ('SAT-378EHWS', 6, '2027-06-25', 5222.00, 'carga'),
  ('SAT-3GL95WK', 1, '2027-01-11', 32744.10, 'carga'),
  ('SAT-3GL95WK', 2, '2027-02-10', 32744.10, 'carga'),
  ('SAT-3GL95WK', 3, '2027-03-10', 32744.10, 'carga'),
  ('SAT-3GL95WK', 4, '2027-04-10', 32744.10, 'carga'),
  ('SAT-64XVRVA', 1, '2027-01-11', 23088.40, 'carga'),
  ('SAT-64XVRVA', 2, '2027-02-10', 23088.40, 'carga'),
  ('SAT-64XVRVA', 3, '2027-03-10', 23088.40, 'carga'),
  ('SAT-64XVRVA', 4, '2027-04-10', 23088.40, 'carga'),
  ('SAT-378EHWL', 1, '2027-01-11', 5086.23, 'carga'),
  ('SAT-378EHWL', 2, '2027-02-10', 5086.23, 'carga'),
  ('SAT-378EHWL', 3, '2027-03-10', 5086.23, 'carga'),
  ('SAT-378EHWL', 4, '2027-04-10', 5086.23, 'carga'),
  ('SAT-378EHWL', 5, '2027-05-10', 5086.22, 'carga'),
  ('SAT-3GL95WG', 1, '2027-01-15', 12265.17, 'carga'),
  ('SAT-3GL95WG', 2, '2027-02-15', 12265.17, 'carga'),
  ('SAT-3GL95WG', 3, '2027-03-15', 12265.17, 'carga'),
  ('SAT-3GL95WG', 4, '2027-04-15', 12265.17, 'carga'),
  ('SAT-3GL95WG', 5, '2027-05-15', 12265.17, 'carga'),
  ('SAT-3GL95WG', 6, '2027-06-15', 12265.17, 'carga'),
  ('SAT-3GL95WG', 7, '2027-07-15', 12265.17, 'carga'),
  ('SAT-3GL95WG', 8, '2027-08-15', 12265.19, 'carga'),
  ('SAT-3U44QWC', 1, '2027-02-10', 3636.36, 'carga'),
  ('SAT-3U44QWC', 2, '2027-03-10', 3636.36, 'carga'),
  ('SAT-3U44QWC', 3, '2027-04-10', 3636.36, 'carga'),
  ('SAT-3U44QWC', 4, '2027-05-10', 3636.36, 'carga'),
  ('SAT-3U44QWC', 5, '2027-06-10', 3636.36, 'carga'),
  ('SAT-3U44QWC', 6, '2027-07-10', 3636.36, 'carga'),
  ('SAT-3U44QWC', 7, '2027-08-10', 3636.36, 'carga'),
  ('SAT-3U44QWC', 8, '2027-09-10', 3636.36, 'carga'),
  ('SAT-3U44QWC', 9, '2027-10-10', 3636.36, 'carga'),
  ('SAT-3U44QWC', 10, '2027-11-10', 3636.36, 'carga'),
  ('SAT-3U44QWC', 11, '2027-12-10', 3636.40, 'carga'),
  ('SAT-46FW9W7', 1, '2027-01-11', 44077.03, 'carga'),
  ('SAT-46FW9W7', 2, '2027-02-10', 44077.03, 'carga'),
  ('SAT-46FW9W7', 3, '2027-03-10', 44077.03, 'carga'),
  ('SAT-46FW9W7', 4, '2027-04-10', 44077.03, 'carga'),
  ('SAT-46FW9W7', 5, '2027-05-10', 44077.03, 'carga'),
  ('SAT-46FW9W7', 6, '2027-06-10', 44077.03, 'carga'),
  ('SAT-46FW9W7', 7, '2027-07-10', 44077.03, 'carga'),
  ('SAT-46FW9W7', 8, '2027-08-10', 44077.03, 'carga'),
  ('SAT-46FW9W7', 9, '2027-09-10', 44077.03, 'carga'),
  ('SAT-46FW9W7', 10, '2027-10-10', 44077.03, 'carga'),
  ('SAT-46FW9W7', 11, '2027-11-10', 44077.03, 'carga'),
  ('SAT-46FW9W7', 12, '2027-12-10', 44077.07, 'carga')
on conflict (acordo_codigo, numero) do update set vencimento = excluded.vencimento, valor_previsto = excluded.valor_previsto, atualizado_em = now()
  where vendas_b2b_parcelas.fonte = 'carga';
