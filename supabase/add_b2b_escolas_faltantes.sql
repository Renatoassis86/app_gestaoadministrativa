-- ============================================================
-- Lista do formulário B2B: coloca TODAS as escolas que vão para o B2B (boleto), mesmo as sem dados.
-- Entram: Excelência, Flechas, Cultura Cristã de Lauro de Freitas, Grace e Ânima School.
-- Só cria a escola se ainda não existir na lista. Dados vindos da planilha de reajustes/novas adesões 2027
-- e dos formulários; o que não temos fica em branco (aparece em vermelho no formulário).
-- Execute no SQL Editor do Supabase. Pode rodar mais de uma vez.
-- ============================================================

with novas(chave, escola, cnpj, num_parcelas, primeira, k2, k3, k4, k5, k1, k2a, k3a, k4a, k5a, p_inf, p_1, p_2a5, ini, obs) as (values
  ('excel', 'Colégio Excelência',                         '64.630.476/0001-99', 10, date '2027-01-10', 0, 17, 21, 18, 19, 15, 15, 15, 15, 835.52, 835.52, 1300.00, null::date, 'Migra de loja Eskolare para boleto: falta o distrato (jurídico) antes do novo contrato.'),
  ('flechas', 'Escola Cristã Flechas',                      '61.647.580/0001-06',  4, date '2027-01-10', 5, 9, 7, 6, 0, 0, 0, 0, 0, 1150.00, null, null, null::date, null),
  ('lauro', 'Escola Cultura Cristã de Lauro de Freitas',  '66.274.297/0001-91',  4, date '2027-01-10', 12, 17, 0, 0, 0, 0, 0, 0, 0, 1044.40, null, null, date '2027-01-25', 'Endereço informado pela escola: Rua Aurelino Froes Moreira, nº 291, Buraquinho, Lauro de Freitas-BA, CEP 42.710-500.'),
  ('grace', 'Grace',                                      null,                  4, date '2027-01-10', null, null, null, null, null, null, null, null, null, null, 1350.00, 1350.00, null::date, 'Sem pedido e sem CNPJ ainda: só consta na planilha de novas adesões (kit 1º ao 5º ano a R$ 1.350,00).'),
  ('nima', 'Ânima School',                               null,                  4, date '2027-01-10', null, null, null, null, null, null, null, null, null, 1150.00, 1450.00, 1450.00, null::date, 'Sem pedido e sem CNPJ ainda: só consta na planilha de novas adesões.')
)
insert into b2b_escolas (numero, escola, status, cnpj, num_parcelas, primeira_parcela, forma_pagamento, juros_mes, multa,
                         k_inf2, k_inf3, k_inf4, k_inf5, k_1ano, k_2ano, k_3ano, k_4ano, k_5ano,
                         p_infantil, p_1ano, p_2a5, inicio_ano_letivo, divergencias)
select (select coalesce(max(numero), 0) from b2b_escolas) + row_number() over (), n.escola, 'A validar', n.cnpj, n.num_parcelas, n.primeira, 'Boleto', 1, 2,
       n.k2, n.k3, n.k4, n.k5, n.k1, n.k2a, n.k3a, n.k4a, n.k5a, n.p_inf, n.p_1, n.p_2a5, n.ini, n.obs
from novas n
where not exists (
  select 1 from b2b_escolas b
  where lower(b.escola) like '%' || n.chave || '%' or (n.cnpj is not null and b.cnpj = n.cnpj)
);

select numero, escola, num_parcelas, primeira_parcela from b2b_escolas order by numero;
