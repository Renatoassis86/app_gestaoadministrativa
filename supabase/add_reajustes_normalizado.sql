-- Reajustes 2027 em tabelas por tema (em vez de uma tabela única). Seguro para rodar mais de uma vez.
--
--   contratos_reajustes     núcleo: identificação da escola (escola, categoria, modelo, vínculo, observações)
--   reajustes_alunos        alunos/kits por série               (1 linha por escola × série)
--   reajustes_precos        preço por tipo de kit e série       (1 linha por escola × tipo × série), valor numérico
--   reajustes_pagamento     condições de pagamento              (1 linha por escola)
--   reajustes_aditivo       envio do aditivo                    (1 linha por escola)
--   reajustes_geral         VISÃO que junta tudo (planilha geral e dashboard)
--   reajustes_resumo_series VISÃO com o total por série (gráficos)
--
-- As colunas antigas de contratos_reajustes NÃO são apagadas: ficam como cópia de segurança. Depois de conferir a tela, podem ser removidas.

-- ───────────── funções auxiliares (leitura dos textos antigos)
create or replace function parse_brl(t text) returns numeric language plpgsql immutable as $$
declare s text;
begin
  if t is null then return null; end if;
  s := regexp_replace(t, '[^0-9.,]', '', 'g');
  if s !~ '^[0-9.]+(,[0-9]{1,2})?$' then return null; end if;
  return replace(replace(s, '.', ''), ',', '.')::numeric;
exception when others then return null;
end $$;

create or replace function parse_data_br(t text) returns date language plpgsql immutable as $$
begin
  if t ~ '^\d{2}/\d{2}/\d{4}$' then return to_date(t, 'DD/MM/YYYY'); end if;
  if t ~ '^\d{4}-\d{2}-\d{2}$' then return t::date; end if;
  return null;
exception when others then return null;
end $$;

-- ───────────── tabelas
create table if not exists reajustes_alunos (
  reajuste_id uuid not null references contratos_reajustes(id) on delete cascade,
  serie       text not null check (serie in ('inf2','inf3','inf4','inf5','1ano','2ano','3ano','4ano','5ano')),
  quantidade  int  not null check (quantidade >= 0),
  updated_at  timestamptz not null default now(),
  primary key (reajuste_id, serie)
);

create table if not exists reajustes_precos (
  reajuste_id    uuid not null references contratos_reajustes(id) on delete cascade,
  tipo_kit       text not null check (tipo_kit in ('completo','incompleto','ingles')),
  serie          text not null check (serie in ('inf2','inf3','inf4','inf5','1ano','2ano','3ano','4ano','5ano')),
  valor          numeric(12,2) check (valor is null or valor >= 0),
  nao_se_aplica  boolean not null default false,        -- a escola não compra esse kit/série
  updated_at     timestamptz not null default now(),
  primary key (reajuste_id, tipo_kit, serie)
);

create table if not exists reajustes_pagamento (
  reajuste_id         uuid primary key references contratos_reajustes(id) on delete cascade,
  parcelamento        text,              -- Eskolare | 4x | 5x | ...
  num_parcelas        int,               -- derivado do parcelamento
  primeira_parcela    date,
  primeira_parcela_obs text,             -- texto antigo que não virou data
  vencimento          text,
  valor_parcela       numeric(12,2),
  valor_contrato      numeric(12,2),
  updated_at          timestamptz not null default now()
);

create table if not exists reajustes_aditivo (
  reajuste_id  uuid primary key references contratos_reajustes(id) on delete cascade,
  email        text,
  enviado      boolean,
  data_envio   date,
  updated_at   timestamptz not null default now()
);

-- ───────────── acesso (mesma regra da tabela de reajustes: quem vê tudo também edita)
do $$ declare t text; begin
  foreach t in array array['reajustes_alunos','reajustes_precos','reajustes_pagamento','reajustes_aditivo'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || ': ler', t);
    execute format('drop policy if exists %I on %I', t || ': escrever', t);
    execute format('create policy %I on %I for select using (can_view_all())', t || ': ler', t);
    execute format('create policy %I on %I for all using (can_view_all()) with check (can_view_all())', t || ': escrever', t);
  end loop;
end $$;

-- ───────────── carga a partir das colunas antigas (só preenche o que ainda não existe)
insert into reajustes_alunos (reajuste_id, serie, quantidade)
select r.id, v.serie, v.q
from contratos_reajustes r
cross join lateral (values ('inf2', r.inf2), ('inf3', r.inf3), ('inf4', r.inf4), ('inf5', r.inf5)) v(serie, q)
where v.q is not null
on conflict do nothing;

-- kit completo: Infantil = reajuste infantil; 1º ano = adesão 1º ano (ou reajuste 1º ano); 2º ao 5º = adesão. "-" na adesão = não adere.
insert into reajustes_precos (reajuste_id, tipo_kit, serie, valor, nao_se_aplica)
select r.id, 'completo', v.serie, parse_brl(v.txt), btrim(coalesce(v.na, '')) = '-'
from contratos_reajustes r
cross join lateral (values
  ('inf2', r.reaj_infantil, null::text), ('inf3', r.reaj_infantil, null), ('inf4', r.reaj_infantil, null), ('inf5', r.reaj_infantil, null),
  ('1ano', case when parse_brl(r.adesao_1ano) is not null then r.adesao_1ano else r.reaj_1ano end, r.adesao_1ano),
  ('2ano', r.adesao_2ano, r.adesao_2ano), ('3ano', r.adesao_3ano, r.adesao_3ano),
  ('4ano', r.adesao_4ano, r.adesao_4ano), ('5ano', r.adesao_5ano, r.adesao_5ano)
) v(serie, txt, na)
where parse_brl(v.txt) is not null or btrim(coalesce(v.na, '')) = '-'
on conflict do nothing;

-- kit incompleto: o valor antigo valia para todas as séries
insert into reajustes_precos (reajuste_id, tipo_kit, serie, valor)
select r.id, 'incompleto', s.serie, parse_brl(r.reaj_incompleto)
from contratos_reajustes r
cross join (values ('inf2'),('inf3'),('inf4'),('inf5'),('1ano'),('2ano'),('3ano'),('4ano'),('5ano')) s(serie)
where parse_brl(r.reaj_incompleto) is not null
on conflict do nothing;

insert into reajustes_pagamento (reajuste_id, parcelamento, num_parcelas, primeira_parcela, primeira_parcela_obs, vencimento, valor_parcela, valor_contrato)
select r.id, r.parcelamentos, nullif(substring(r.parcelamentos from '^(\d+)x'), '')::int,
       parse_data_br(r.data_primeira_parcela),
       case when parse_data_br(r.data_primeira_parcela) is null then r.data_primeira_parcela end,
       r.vencimento, parse_brl(r.valor_parcela), parse_brl(r.valor_contrato)
from contratos_reajustes r
on conflict do nothing;

insert into reajustes_aditivo (reajuste_id, email, enviado)
select r.id, r.email_aditivo, case lower(btrim(coalesce(r.aditivo_enviado, ''))) when 'sim' then true when 'não' then false when 'nao' then false end
from contratos_reajustes r
on conflict do nothing;

-- ───────────── visões para a planilha geral, o dashboard e o BI
create or replace view reajustes_geral with (security_invoker = true) as
select
  r.id, r.ordem, r.escola, r.categoria, r.modelo, r.escola_id, r.observacoes,
  coalesce(a.infantil, 0)     as alunos_infantil,
  coalesce(a.fundamental, 0)  as alunos_fundamental,
  coalesce(a.total, 0)        as alunos_total,
  coalesce(v.valor_estimado, 0)    as valor_estimado,
  coalesce(v.series_sem_preco, 0)  as series_sem_preco,
  p.parcelamento, p.num_parcelas, p.primeira_parcela, p.vencimento, p.valor_parcela, p.valor_contrato,
  d.email as email_aditivo, d.enviado as aditivo_enviado, d.data_envio as aditivo_data_envio
from contratos_reajustes r
left join (
  select reajuste_id,
         sum(quantidade) filter (where serie like 'inf%')     as infantil,
         sum(quantidade) filter (where serie not like 'inf%') as fundamental,
         sum(quantidade) as total
  from reajustes_alunos group by reajuste_id
) a on a.reajuste_id = r.id
left join (
  select al.reajuste_id,
         sum(al.quantidade * pr.valor) as valor_estimado,
         count(*) filter (where al.quantidade > 0 and pr.valor is null and not coalesce(pr.nao_se_aplica, false)) as series_sem_preco
  from reajustes_alunos al
  left join reajustes_precos pr on pr.reajuste_id = al.reajuste_id and pr.serie = al.serie and pr.tipo_kit = 'completo'
  group by al.reajuste_id
) v on v.reajuste_id = r.id
left join reajustes_pagamento p on p.reajuste_id = r.id
left join reajustes_aditivo   d on d.reajuste_id = r.id;

create or replace view reajustes_resumo_series with (security_invoker = true) as
select al.serie,
       count(distinct al.reajuste_id) filter (where al.quantidade > 0) as escolas,
       sum(al.quantidade) as alunos,
       sum(al.quantidade * pr.valor) as valor_estimado
from reajustes_alunos al
left join reajustes_precos pr on pr.reajuste_id = al.reajuste_id and pr.serie = al.serie and pr.tipo_kit = 'completo'
group by al.serie;

grant select on reajustes_geral, reajustes_resumo_series to authenticated;
