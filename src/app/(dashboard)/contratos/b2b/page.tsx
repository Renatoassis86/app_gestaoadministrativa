import { createClient } from '@/lib/supabase/server'
import { carregarB2B } from '@/lib/b2b-escolas-dados'
import { B2BPlanilha, type ContratoArq } from '@/components/contratos/B2BPlanilha'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Escolas B2B · Eskolare 2027 · Contratos Education' }

export default async function B2BPage() {
  const supabase = await createClient()
  const { erro, registros } = await carregarB2B(supabase)
  if (erro) return <p style={{ color: '#991b1b', fontSize: '.88rem' }}>Não foi possível carregar: {erro}. Se as tabelas ainda não existem, rode no SQL Editor do Supabase os arquivos <strong>supabase/add_escolas_b2b.sql</strong> e depois <strong>supabase/add_escolas_b2b_carga.sql</strong>.</p>
  const ids = registros.map(r => r.escola_id).filter(Boolean) as string[]
  const contratos: Record<string, ContratoArq[]> = {}
  if (ids.length) {
    const { data } = await supabase.from('contratos_arquivos').select('id, nome, path, escola_id, categoria, linha, created_at').in('escola_id', ids).order('created_at', { ascending: false })
    for (const a of data ?? []) if ((a.categoria ?? 'contrato') === 'contrato' && (a.linha ?? 'paideia') === 'paideia') (contratos[a.escola_id] ??= []).push({ id: a.id, nome: a.nome, path: a.path })
  }
  return <B2BPlanilha registros={registros} contratos={contratos} />
}
