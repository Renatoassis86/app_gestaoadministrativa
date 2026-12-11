-- Sobe o nº de parcelas (planilha de reajustes 2027, Raissa/Isa) para as 14 escolas B2B (boleto) e já deixa o campo
-- como confirmado (sai de "a conferir"). Não mexe na data da 1ª parcela (anos da planilha em dúvida). Seguro para repetir.
with p(chave, parcelas) as (values
  ('%cultura%', 4), ('%alfa 2%', 4), ('%imago%', 4), ('%lumini%', 10), ('%olavo%', 10), ('%logos%', 4), ('%moreh%', 6),
  ('%l_rio%', 4), ('%coram%', 8), ('% luz%', 5), ('%lamad%', 8), ('%florescer%', 12), ('%gauss%', 12), ('%academy%', 12)
), alvo as (
  select b.id, p.parcelas, p.chave from b2b_escolas b join p on b.escola ilike p.chave
), up as (
  update b2b_escolas b set
    num_parcelas = alvo.parcelas,
    a_conferir = array_remove(coalesce(b.a_conferir, '{}'::text[]), 'num_parcelas'),
    updated_at = now()
  from alvo where b.id = alvo.id
  returning b.numero, b.escola, b.num_parcelas, alvo.chave
)
select numero, escola, num_parcelas, chave from up order by numero;
