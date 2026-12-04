import { createClient } from '@/lib/supabase/server'
import { carregarReajustes } from '@/lib/reajustes-dados'
import { ReajustesClient, type ColunaExtra } from '@/components/contratos/ReajustesClient'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Reajustes 2027 · Contratos Education' }

export default async function ReajustesPage() {
  const supabase = await createClient()
  const [{ erro, linhas }, { data: cols }] = await Promise.all([
    carregarReajustes(supabase),
    supabase.from('contratos_reajustes_colunas').select('*').order('ordem'),   // sem a tabela (SQL ainda não rodado) = sem colunas extras
  ])
  if (erro) {
    return <p style={{ color: '#991b1b', fontSize: '.88rem' }}>
      Não foi possível carregar a tabela: {erro}. Se as tabelas ainda não existem, rode no SQL Editor do Supabase, nesta ordem, os arquivos <strong>supabase/add_contratos_reajustes.sql</strong> e <strong>supabase/add_reajustes_normalizado.sql</strong>.
    </p>
  }
  return <ReajustesClient linhas={linhas} colunasExtras={(cols ?? []) as ColunaExtra[]} />
}
