import { createClient } from '@/lib/supabase/server'
import { podeVerFamilias } from '@/lib/vendas-esk-dados'
import { carregarVerba } from '@/lib/verba-esk-dados'
import { VerbaDashboard } from '@/components/financeiro/VerbaDashboard'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Financeiro · Verba · Cidade Viva Education' }

const aviso = (texto: React.ReactNode) => <p style={{ color: '#991b1b', fontSize: '.88rem' }}>{texto}</p>

export default async function FinanceiroVerbaPage() {
  const supabase = await createClient()
  // Saldo, comissões e fluxo de caixa: só gerente e supervisor veem.
  if (!(await podeVerFamilias(supabase))) return aviso('Esta página mostra saldo e comissões e é restrita a gerente e supervisor.')
  const v = await carregarVerba(supabase)
  if (v.erro) return aviso(<>Não foi possível carregar a verba: {v.erro}. Se a tabela ainda não existe, rode no SQL Editor do Supabase o arquivo <strong>supabase/add_verba_eskolare.sql</strong>.</>)
  return <VerbaDashboard retratos={v.retratos} />
}
