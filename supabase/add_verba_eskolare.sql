-- Financeiro · Verba (Eskolare): retratos dos indicadores financeiros, para formar série histórica.
-- Cada atualização ou importação grava linhas novas (nunca sobrescreve): quadro + chave (mês ou escola) + métrica + valor.
-- Leitura: só gerente e supervisor (mesma regra das lojas). Escrita: só pelo servidor (service role).

create table if not exists verba_retratos (
  id           bigint generated always as identity primary key,
  coletado_em  timestamptz not null default now(),
  origem       text not null default 'tela',   -- tela | importacao
  escopo       text not null default 'geral',  -- geral | b2b | b2c
  quadro       text not null,                  -- ex.: Saldo, Saldo a receber, Comissões, Fluxo de caixa, Pagamentos aprovados
  chave        text not null default '-',      -- mês (AAAA-MM), escola ou '-'
  metrica      text not null,
  valor        numeric(16,2) not null
);

create index if not exists verba_retratos_quadro_idx on verba_retratos (quadro, metrica, chave, coletado_em desc);
create index if not exists verba_retratos_coleta_idx on verba_retratos (coletado_em desc);

alter table verba_retratos enable row level security;

drop policy if exists verba_retratos_select on verba_retratos;
create policy verba_retratos_select on verba_retratos for select to authenticated
  using ((select role in ('gerente','supervisor') from profiles where id = auth.uid()));
