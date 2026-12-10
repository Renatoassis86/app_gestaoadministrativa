import { createClient } from '@/lib/supabase/server'
import { carregarB2B } from '@/lib/b2b-escolas-dados'
import { B2BLista } from '@/components/contratos/B2BLista'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Cadastro Eskolare · boletos · Contratos Education' }

export default async function B2BPage() {
  const supabase = await createClient()
  const { erro, registros } = await carregarB2B(supabase)
  if (erro) return <p style={{ color: '#991b1b', fontSize: '.88rem' }}>Não foi possível carregar: {erro}. Se as tabelas ainda não existem, rode no SQL Editor do Supabase os arquivos <strong>supabase/add_escolas_b2b.sql</strong> e depois <strong>supabase/add_escolas_b2b_carga.sql</strong>.</p>
  return <B2BLista registros={registros} />
}
