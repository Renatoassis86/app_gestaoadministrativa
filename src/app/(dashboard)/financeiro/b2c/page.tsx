import { createClient } from '@/lib/supabase/server'
import { carregarVendasEsk, podeVerFamilias } from '@/lib/vendas-esk-dados'
import { LojasEskolareDashboard } from '@/components/financeiro/LojasEskolareDashboard'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Financeiro B2C · Lojas das escolas · Cidade Viva Education' }

const aviso = (texto: React.ReactNode) => <p style={{ color: '#991b1b', fontSize: '.88rem' }}>{texto}</p>

export default async function FinanceiroB2CPage() {
  const supabase = await createClient()
  // Nome de responsável e de aluno: só gerente e supervisor veem.
  if (!(await podeVerFamilias(supabase))) {
    return aviso('Esta página mostra nomes de famílias e é restrita a gerente e supervisor. Os contratos B2B estão em Financeiro B2B.')
  }
  const esk = await carregarVendasEsk(supabase)
  if (esk.erro) {
    return aviso(<>Não foi possível carregar as lojas das escolas: {esk.erro}. Se as tabelas ainda não existem, rode no SQL Editor do Supabase o arquivo <strong>supabase/add_vendas_eskolare_b2c.sql</strong>.</>)
  }
  return <LojasEskolareDashboard pedidos={esk.pedidos} carrinhos={esk.carrinhos} meta={esk.meta} atualizadoEm={esk.atualizadoEm} />
}
