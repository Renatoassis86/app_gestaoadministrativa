import { createClient } from '@/lib/supabase/server'
import { podeVerFamilias, carregarVendasEsk } from '@/lib/vendas-esk-dados'
import { carregarVendasB2B } from '@/lib/vendas-b2b-dados'
import { carregarVerba } from '@/lib/verba-esk-dados'
import { hojeBrasilia } from '@/lib/vendas-b2b'
import { montarBi } from '@/lib/bi-vendas'
import { PENDENCIAS, PENDENCIAS_POSICAO } from '@/lib/bi-vendas-pendencias'
import { BiVendasDashboard } from '@/components/financeiro/BiVendasDashboard'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Gestão financeira · BI de vendas · Cidade Viva Education' }

const aviso = (texto: React.ReactNode) => <p style={{ color: '#991b1b', fontSize: '.88rem' }}>{texto}</p>
const dataHora = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : null)

// Relógio fora do render para manter o componente puro.
const agoraMs = () => Date.now()

export default async function FinanceiroBiPage() {
  const supabase = await createClient()
  // Traz carrinhos, pagamentos e saldo: só gerente e supervisor veem.
  if (!(await podeVerFamilias(supabase))) return aviso('Esta página mostra vendas por escola e é restrita a gerente e supervisor.')
  const [b2b, esk, verba] = await Promise.all([carregarVendasB2B(supabase), carregarVendasEsk(supabase), carregarVerba(supabase)])
  const erro = b2b.erro ?? esk.erro
  if (erro) return aviso(<>Não foi possível carregar os dados: {erro}. Se as tabelas ainda não existem, rode no SQL Editor do Supabase os arquivos <strong>supabase/add_vendas_b2b_eskolare.sql</strong> e <strong>supabase/add_vendas_eskolare_b2c.sql</strong>.</>)
  // A Verba é opcional: sem ela o BI mostra só o B2B e os pedidos, e avisa que faltam os acordos B2C.
  const bi = montarBi({ acordos: b2b.acordos, parcelas: b2b.parcelas, pedidos: esk.pedidos, carrinhos: esk.carrinhos, retratos: verba.erro ? [] : verba.retratos, hoje: hojeBrasilia(), agora: agoraMs() })
  return <BiVendasDashboard bi={bi} pendencias={PENDENCIAS} pendenciasPosicao={PENDENCIAS_POSICAO} atualizadoB2C={dataHora(esk.atualizadoEm)} atualizadoB2B={dataHora(b2b.ultimaSync?.iniciado_em ?? null)} />
}
