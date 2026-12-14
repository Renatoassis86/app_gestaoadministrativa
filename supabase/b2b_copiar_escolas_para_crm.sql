-- Copia para o CRM (tabela escolas) as escolas B2B que ainda não existem lá e liga o escola_id.
-- Resultado: a escola passa a aparecer em Cadastro Eskolare > Nova ficha. Seguro para rodar mais de uma vez.

-- 1) cria no CRM as escolas B2B sem correspondência (compara pelo CNPJ só com números)
insert into public.escolas (nome, cnpj)
select b.escola, regexp_replace(b.cnpj, '\D', '', 'g')
from public.b2b_escolas b
where coalesce(regexp_replace(b.cnpj, '\D', '', 'g'), '') <> ''
  and not exists (select 1 from public.escolas e where regexp_replace(coalesce(e.cnpj, ''), '\D', '', 'g') = regexp_replace(b.cnpj, '\D', '', 'g'))
  and not exists (select 1 from public.escolas e where e.id = b.escola_id);

-- 2) liga cada escola B2B à escola do CRM de mesmo CNPJ (só onde ainda não havia ligação e o CNPJ é único no CRM)
update public.b2b_escolas b
set escola_id = x.id
from (
  select regexp_replace(cnpj, '\D', '', 'g') as dig, min(id::text)::uuid as id, count(*) as n
  from public.escolas where coalesce(cnpj, '') <> '' group by 1
) x
where b.escola_id is null and x.n = 1 and x.dig = regexp_replace(b.cnpj, '\D', '', 'g');

-- 3) conferência: deve listar a Lírio dos Vales com escola_id preenchido
select b.escola, b.cnpj, b.escola_id is not null as no_crm
from public.b2b_escolas b order by b.escola;
