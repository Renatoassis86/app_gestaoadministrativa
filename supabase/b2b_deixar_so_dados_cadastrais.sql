-- Escolas B2B: deixa só os dados CADASTRAIS (identificação, endereço, contatos). Os dados comerciais da carga antiga
-- (kits, preços, valor, parcelas, forma de pagamento, início do ano letivo) saem da ficha: virão do contrato e dos aditivos
-- (leitura do PDF + confirmação) e da validação da equipe. Faz cópia de segurança antes. Seguro para rodar mais de uma vez.

create table if not exists b2b_escolas_backup_carga as select * from b2b_escolas;

update b2b_escolas set
  valor_contrato = null, num_parcelas = null, primeira_parcela = null, parcelas_mesmo_dia = null, forma_pagamento = null, descontos = null,
  k_inf2 = null, k_inf3 = null, k_inf4 = null, k_inf5 = null, k_1ano = null, k_2ano = null, k_3ano = null, k_4ano = null, k_5ano = null,
  esp_desc = null, esp_qtd = null,
  p_infantil = null, p_1ano = null, p_2a5 = null, p_especial = null,
  inicio_ano_letivo = null,
  a_conferir = coalesce((select array_agg(x) from unnest(a_conferir) x where x <> all (array[
    'valor_contrato','num_parcelas','primeira_parcela','parcelas_mesmo_dia','forma_pagamento','descontos',
    'k_inf2','k_inf3','k_inf4','k_inf5','k_1ano','k_2ano','k_3ano','k_4ano','k_5ano','esp_desc','esp_qtd',
    'p_infantil','p_1ano','p_2a5','p_especial','inicio_ano_letivo'])), '{}'::text[]),
  updated_at = now();

select numero, escola, cnpj, cidade, uf, k_inf2 as kits_inf2, valor_contrato from b2b_escolas order by numero;
