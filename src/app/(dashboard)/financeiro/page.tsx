import { createClient } from '@/lib/supabase/server'
import { carregarVendasB2B } from '@/lib/vendas-b2b-dados'
import { carregarVendasEsk, podeVerFamilias } from '@/lib/vendas-esk-dados'
import { VendasB2BDashboard } from '@/components/financeiro/VendasB2BDashboard'
import { LojasEskolareDashboard } from '@/components/financeiro/LojasEskolareDashboard'
import { FinanceiroAbas } from '@/components/financeiro/FinanceiroAbas'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Financeiro · Vendas Eskolare · Cidade Viva Education' }

const aviso = (texto: React.ReactNode) => <p style={{ color: '#991b1b', fontSize: '.88rem' }}>{texto}</p>

export default async function FinanceiroPage() {
  const supabase = await createClient()
  const [b2b, verFamilias] = await Promise.all([carregarVendasB2B(supabase), podeVerFamilias(supabase)])
  if (b2b.erro) {
    return aviso(<>Não foi possível carregar as vendas B2B: {b2b.erro}. Se as tabelas ainda não existem, rode no SQL Editor do Supabase o arquivo <strong>supabase/add_vendas_b2b_eskolare.sql</strong>.</>)
  }
  const painelB2B = <VendasB2BDashboard acordos={b2b.acordos} parcelas={b2b.parcelas} ultimaSync={b2b.ultimaSync} />

  // Dados de famílias (nome do responsável e do aluno): só gerente e supervisor veem.
  if (!verFamilias) return painelB2B
  const esk = await carregarVendasEsk(supabase)
  const lojas = esk.erro
    ? aviso(<>Não foi possível carregar as lojas das escolas: {esk.erro}. Se as tabelas ainda não existem, rode no SQL Editor do Supabase o arquivo <strong>supabase/add_vendas_eskolare_b2c.sql</strong>.</>)
    : <LojasEskolareDashboard pedidos={esk.pedidos} carrinhos={esk.carrinhos} meta={esk.meta} atualizadoEm={esk.atualizadoEm} />
  return <FinanceiroAbas b2b={painelB2B} lojas={lojas} />
}
