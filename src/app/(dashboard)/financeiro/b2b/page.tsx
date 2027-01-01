import { createClient } from '@/lib/supabase/server'
import { carregarVendasB2B } from '@/lib/vendas-b2b-dados'
import { VendasB2BDashboard } from '@/components/financeiro/VendasB2BDashboard'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Financeiro B2B · Cidade Viva Education' }

export default async function FinanceiroB2BPage() {
  const supabase = await createClient()
  const b2b = await carregarVendasB2B(supabase)
  if (b2b.erro) {
    return <p style={{ color: '#991b1b', fontSize: '.88rem' }}>Não foi possível carregar as vendas B2B: {b2b.erro}. Se as tabelas ainda não existem, rode no SQL Editor do Supabase o arquivo <strong>supabase/add_vendas_b2b_eskolare.sql</strong>.</p>
  }
  return <VendasB2BDashboard acordos={b2b.acordos} parcelas={b2b.parcelas} ultimaSync={b2b.ultimaSync} />
}
