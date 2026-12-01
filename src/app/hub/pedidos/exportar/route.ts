import { createClient } from '@/lib/supabase/server'
import { abaDeLinhas, respostaXlsx } from '@/lib/exportar-xlsx'

export const dynamic = 'force-dynamic'

// Todas as previsões de pedidos enviadas pelas escolas, em Excel (uma linha por previsão).
export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return new Response('Não autorizado', { status: 401 })
  const { data, error } = await supabase.from('previsoes_pedidos').select('*').order('created_at', { ascending: false })
  if (error) return new Response(error.message, { status: 500 })
  const ws = abaDeLinhas(data ?? [], ['created_at', 'nome_instituicao', 'cnpj', 'responsavel_nome', 'responsavel_telefone', 'status', 'ano_letivo'])
  return respostaXlsx('Previsoes_de_Pedidos', [{ nome: 'Previsões de pedidos', ws }])
}
