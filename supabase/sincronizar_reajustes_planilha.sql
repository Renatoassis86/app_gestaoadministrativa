-- Sincroniza a tabela de Reajustes 2027 com a planilha nova (Raissa/Isa): categoria, modelo, alunos por série, preços, pagamento e aditivo.
-- Casa as escolas pelo nome. Inclui VERUM e VEREDAS (novas). Datas da planilha anteriores a dez/2026 passam para o ano seguinte (ciclo 2027).
-- Não mexe em: colunas adicionais, kit "Só Inglês", e-mail/data do aditivo, valores de parcela/contrato que a planilha deixou em branco.
-- Seguro para repetir. Ao final, mostra a tabela geral para conferência.

create temp table _s (escola text, categoria text, modelo text, inf2 int, inf3 int, inf4 int, inf5 int,
  reaj_infantil text, reaj_1ano text, reaj_incompleto text, valor_contrato text, valor_parcela text, vencimento text,
  adesao_1ano text, adesao_2ano text, adesao_3ano text, adesao_4ano text, adesao_5ano text,
  parcelamentos text, data_primeira_parcela text, aditivo text, ordem int);
insert into _s values
  ('CULTURA CRISTÃ','veterana','Boleto',11,13,0,0,'R$ 1.044,40',null,null,null,null,'10/12/2026','-','-','-','-','-','4x','10/12/2026','sim',1),
  ('ALFA 2','veterana','Boleto',10,10,10,10,'R$ 1.044,40',null,null,null,null,'10/12/2026','-','-','-','-','-','4x','10/12/2026','sim',2),
  ('ROSA DE SARON','veterana','Eskolare',9,15,29,26,'R$ 1.044,40','R$ 1.044,40',null,null,null,'10/12/2026','R$ 1.044,40','-','-','-','-','Eskolare','Eskolare','novo contrato assinado',3),
  ('IMAGO DEI','veterana','Boleto',0,0,12,12,'R$ 1.044,40',null,null,null,null,'10/12/2026','R$ 1.450,00','R$ 1.450,00','R$ 1.450,00','R$ 1.450,00','R$ 1.450,00','4x','10/12/2026','sim',4),
  ('LUMINI DEO','veterana','Boleto',8,6,0,0,'R$ 1.044,40',null,null,null,null,'10/01/2027','R$ 1.450,00','R$ 1.450,00',null,null,null,'10x','15/01/2027',null,5),
  ('REVERENDO OLAVO NUNES','veterana','Boleto',11,16,17,20,'R$ 1.044,40',null,null,null,null,'10/01/2027','R$ 1.450,00','-','-','-','-','10x','10/01/2027','sim',6),
  ('LOGOS DE INDAIATUBA','veterana','Boleto',0,8,15,10,'R$ 1.044,40',null,null,null,null,'10/01/2027','R$ 1.450,00','R$ 1.450,00','R$ 1.450,00','-','-','4x','10/01/2027',null,7),
  ('CRISTÃ SUDOESTE','veterana','Eskolare',0,14,13,9,'R$ 1.044,40','R$ 1.044,40',null,'Eskolare','Eskolare','Eskolare','R$ 1.044,40','R$ 1.450,00','-','-','-','Eskolare','Eskolare',null,8),
  ('ACBV - ACADEMIA CRISTÃ DE BOA VISTA','veterana','Eskolare',24,35,38,42,'R$ 1.042,20',null,null,'Eskolare','Eskolare','Eskolare','-','-','-','-','-','Eskolare','Eskolare',null,9),
  ('TRINUM','veterana','Eskolare',30,42,45,45,'R$ 939,96','R$ 939,96',null,'Eskolare','Eskolare','Eskolare','R$ 939,96','R$ 1.200,00','-','-','-','Eskolare','Eskolare',null,10),
  ('IBEC','veterana','Eskolare',7,10,15,20,'R$ 834,48',null,null,'Eskolare','Eskolare','Eskolare','-','-','-','-','-','Eskolare','Eskolare',null,11),
  ('EXCELÊNCIA','veterana','Boleto',0,20,20,20,'R$ 835,52','R$ 835,52',null,'Eskolare','Eskolare','Eskolare','R$ 835,52','R$ 1.300,00','R$ 1.300,00','R$ 1.300,00','R$ 1.300,00','Eskolare','Eskolare',null,12),
  ('MOREH CHRISTIAN CENTER','veterana','Boleto',10,10,10,0,'R$ 1.044,40',null,null,null,null,'25/01/2027','-','-','-','-','-','6x','25/01**',null,13),
  ('LIRIO DOS VALES','veterana','Boleto',0,22,20,20,'R$ 1.044,40',null,null,null,null,null,'-','-','-','-','-','Eskolare','10/02/2027','novo contrato enviado',14),
  ('CORAM DEO','veterana','Boleto',12,14,14,14,'R$ 939,96',null,null,null,null,'10/01/2027','R$ 1.200,00','-','-','-','-','8x **','10/01/2027',null,15),
  ('FAROL','veterana','Eskolare',11,18,15,7,'R$ 1.044,40','R$ 1.044,40',null,'Eskolare','Eskolare','Eskolare','R$ 1.044,40','R$ 1.450,00','-','-','R$ 1.450,00','Eskolare','Eskolare',null,16),
  ('ZOE','veterana','Eskolare',56,56,40,40,'R$ 731,08',null,null,'Eskolare','Eskolare','Eskolare','R$ 1.150,00','-','-','-','-','Eskolare','Eskolare',null,17),
  ('BATISTA FLUMINENSE','veterana','Eskolare',15,35,45,50,'R$ 1.044,40',null,null,'Eskolare','Eskolare','Eskolare','-','-','-','-','-','Eskolare','Eskolare',null,18),
  ('LUZ','veterana','Boleto',7,11,12,12,'R$ 1.044,40',null,'R$ 365,54','R$ 14.900,00',null,'10/01/2027','-','-','-','-','-','5x','10/01/2027',null,19),
  ('LAMAD','veterana','Boleto',12,20,20,12,'R$ 1.044,40',null,'R$ 887,74','R$ 56.200,00',null,'10/01/2027','-','-','-','-','-','8x','15/01/2027',null,20),
  ('FLORESCER','veterana','Boleto',6,11,7,12,'R$ 1.044,40','R$ 1.044,40',null,null,null,'15/01/2027','R$ 1.044,40','R$ 1.450,00','R$ 1.450,00','R$ 1.450,00','R$ 1.450,00','12x','15/01/2027',null,21),
  ('GAUSS','veterana','Boleto',30,50,50,55,'R$ 1.044,40','R$ 1.044,40',null,null,null,'15/01/2027','R$ 1.044,40','R$ 1.150,00','R$ 1.150,00','R$ 1.150,00','R$ 1.150,00','12x','10/01/2027',null,22),
  ('CIDADE VIVA ACADEMY','veterana','Boleto',30,38,54,50,'R$ 1.044,40','R$ 1.044,40',null,null,null,'15/01/2027','R$ 1.044,40','R$ 1.450,00','R$ 1.450,00','R$ 1.450,00','R$ 1.450,00','12x','10/01/2027',null,23),
  ('VERUM','nova','Boleto',null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,24),
  ('VEREDAS','nova','Eskolare',null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,25);

-- escolas novas na planilha que ainda não existem
insert into contratos_reajustes (escola, categoria, modelo, ordem)
select s.escola, s.categoria, s.modelo, (select coalesce(max(ordem),0) from contratos_reajustes) + s.ordem
from _s s where s.escola in ('VERUM','VEREDAS') and not exists (select 1 from contratos_reajustes r where upper(btrim(r.escola)) = s.escola);

-- escolas da planilha ↔ linhas da tabela (EXCELÊNCIA casa com "Instituto Educacional Excelência")
create temp table _m as
select r.id, s.* from _s s join contratos_reajustes r
  on upper(btrim(r.escola)) = s.escola or (s.escola like 'EXCEL%' and upper(r.escola) like '%EXCEL_NCIA%');

update contratos_reajustes r set categoria = m.categoria, modelo = m.modelo,
  inf2 = m.inf2, inf3 = m.inf3, inf4 = m.inf4, inf5 = m.inf5,
  reaj_infantil = m.reaj_infantil, reaj_1ano = m.reaj_1ano, reaj_incompleto = m.reaj_incompleto,
  adesao_1ano = m.adesao_1ano, adesao_2ano = m.adesao_2ano, adesao_3ano = m.adesao_3ano, adesao_4ano = m.adesao_4ano, adesao_5ano = m.adesao_5ano,
  updated_at = now()
from _m m where r.id = m.id;

-- alunos e preços (kit completo e incompleto) são refeitos a partir da planilha
delete from reajustes_alunos where reajuste_id in (select id from _m);
delete from reajustes_precos where reajuste_id in (select id from _m) and tipo_kit in ('completo','incompleto');

insert into reajustes_alunos (reajuste_id, serie, quantidade)
select m.id, v.serie, v.q from _m m
cross join lateral (values ('inf2', m.inf2), ('inf3', m.inf3), ('inf4', m.inf4), ('inf5', m.inf5)) v(serie, q)
where v.q is not null on conflict do nothing;

insert into reajustes_precos (reajuste_id, tipo_kit, serie, valor, nao_se_aplica)
select m.id, 'completo', v.serie, parse_brl(v.txt), btrim(coalesce(v.na, '')) = '-'
from _m m cross join lateral (values
  ('inf2', m.reaj_infantil, null::text), ('inf3', m.reaj_infantil, null), ('inf4', m.reaj_infantil, null), ('inf5', m.reaj_infantil, null),
  ('1ano', case when parse_brl(m.adesao_1ano) is not null then m.adesao_1ano else m.reaj_1ano end, m.adesao_1ano),
  ('2ano', m.adesao_2ano, m.adesao_2ano), ('3ano', m.adesao_3ano, m.adesao_3ano),
  ('4ano', m.adesao_4ano, m.adesao_4ano), ('5ano', m.adesao_5ano, m.adesao_5ano)) v(serie, txt, na)
where parse_brl(v.txt) is not null or btrim(coalesce(v.na, '')) = '-'
on conflict do nothing;

insert into reajustes_precos (reajuste_id, tipo_kit, serie, valor)
select m.id, 'incompleto', s.serie, parse_brl(m.reaj_incompleto)
from _m m cross join (values ('inf2'),('inf3'),('inf4'),('inf5'),('1ano'),('2ano'),('3ano'),('4ano'),('5ano')) s(serie)
where parse_brl(m.reaj_incompleto) is not null on conflict do nothing;

-- pagamento
insert into reajustes_pagamento (reajuste_id, parcelamento, num_parcelas, primeira_parcela, primeira_parcela_obs, vencimento, valor_parcela, valor_contrato)
select m.id, m.parcelamentos, nullif(substring(m.parcelamentos from '^(\d+)\s*x'), '')::int,
       parse_data_br(m.data_primeira_parcela), case when parse_data_br(m.data_primeira_parcela) is null then m.data_primeira_parcela end,
       m.vencimento, parse_brl(m.valor_parcela), parse_brl(m.valor_contrato)
from _m m
on conflict (reajuste_id) do update set parcelamento = excluded.parcelamento, num_parcelas = excluded.num_parcelas,
  primeira_parcela = excluded.primeira_parcela, primeira_parcela_obs = excluded.primeira_parcela_obs, vencimento = excluded.vencimento,
  valor_parcela = coalesce(excluded.valor_parcela, reajustes_pagamento.valor_parcela),
  valor_contrato = coalesce(excluded.valor_contrato, reajustes_pagamento.valor_contrato), updated_at = now();

-- aditivo: "sim" marca enviado; outros textos da coluna (ex.: "novo contrato assinado") entram em Observações se estiverem vazias
insert into reajustes_aditivo (reajuste_id, enviado)
select id, true from _m where lower(btrim(aditivo)) = 'sim'
on conflict (reajuste_id) do update set enviado = true, updated_at = now();
update contratos_reajustes r set observacoes = coalesce(nullif(r.observacoes, ''), m.aditivo)
from _m m where r.id = m.id and m.aditivo is not null and lower(btrim(m.aditivo)) <> 'sim';

select (select count(*) from _m) as escolas_casadas, (select count(*) from _s) as escolas_na_planilha;
select ordem, escola, categoria, modelo, alunos_total, valor_estimado, parcelamento, primeira_parcela, aditivo_enviado from reajustes_geral order by ordem;
