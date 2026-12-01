import { createClient } from '@/lib/supabase/server'
import { abaDeLinhas, respostaXlsx } from '@/lib/exportar-xlsx'

export const dynamic = 'force-dynamic'

// Todos os formulários de proposta preenchidos pelas escolas (Paideia e Bilinguismo), uma aba para cada.
export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return new Response('Não autorizado', { status: 401 })
  const [p, b] = await Promise.all([
    supabase.from('formularios').select('*').order('data_envio', { ascending: false }),
    supabase.from('formularios_bilinguismo').select('*').order('data_envio', { ascending: false }),
  ])
  if (p.error) return new Response(p.error.message, { status: 500 })
  const pri = ['data_envio', 'nome_escola', 'cnpj', 'email_responsavel']
  return respostaXlsx('Formularios_Preenchidos', [
    { nome: 'Paideia', ws: abaDeLinhas(p.data ?? [], pri) },
    { nome: 'Bilinguismo', ws: abaDeLinhas(b.data ?? [], pri) },
  ])
}
