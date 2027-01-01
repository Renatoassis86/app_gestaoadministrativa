import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { validarPayload } from '@/lib/vendas-b2b-sync'

// Recebe a fotografia das vendas B2B (acordos + parcelas) e grava. Quem chama:
//  1) o script de raspagem rodando na aba logada da Eskolare (envia o cabeçalho x-sync-token), ou
//  2) um usuário logado no app (colar o JSON na tela do Financeiro), ou
//  3) no futuro, a coleta pela API da Eskolare (mesma rota, fonte "api").
// Define VENDAS_SYNC_TOKEN no ambiente (Vercel) para liberar o item 1.

const ORIGENS = ['https://www.eskolare.com', 'https://eskolare.com']

function cors(req: NextRequest): Record<string, string> {
  const o = req.headers.get('origin') ?? ''
  return ORIGENS.includes(o)
    ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Headers': 'content-type, x-sync-token', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' }
    : {}
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: cors(req) })
}

function tokenConfere(recebido: string | null) {
  const esperado = (process.env.VENDAS_SYNC_TOKEN ?? '').trim()
  if (!esperado || !recebido) return false
  const a = Buffer.from(recebido.trim()); const b = Buffer.from(esperado)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function POST(req: NextRequest) {
  const headers = cors(req)
  const resp = (corpo: object, status = 200) => NextResponse.json(corpo, { status, headers })

  let autorizado = tokenConfere(req.headers.get('x-sync-token'))
  if (!autorizado) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    autorizado = !!user
  }
  if (!autorizado) return resp({ error: 'Não autorizado' }, 401)

  let corpo: unknown
  try { corpo = await req.json() } catch { return resp({ error: 'JSON inválido' }, 400) }
  const v = validarPayload(corpo)
  if ('erro' in v) return resp({ error: v.erro }, 400)
  const { payload } = v

  const admin = createAdminClient()
  const agora = new Date().toISOString()
  const falha = async (msg: string) => {
    await admin.from('vendas_b2b_sincronizacoes').insert({ fonte: payload.fonte, acordos: payload.acordos.length, parcelas: payload.parcelas.length, ok: false, erro: msg.slice(0, 500) })
    return resp({ error: msg }, 500)
  }

  const { error: e1 } = await admin.from('vendas_b2b_acordos').upsert(
    payload.acordos.map(a => ({ ...a, fonte: payload.fonte, atualizado_em: agora })), { onConflict: 'codigo' })
  if (e1) return falha(e1.message)

  if (payload.parcelas.length) {
    const { error: e2 } = await admin.from('vendas_b2b_parcelas').upsert(
      payload.parcelas.map(p => ({ ...p, fonte: payload.fonte, atualizado_em: agora })), { onConflict: 'acordo_codigo,numero' })
    if (e2) return falha(e2.message)
  }
  await admin.from('vendas_b2b_sincronizacoes').insert({ fonte: payload.fonte, acordos: payload.acordos.length, parcelas: payload.parcelas.length, ok: true })
  return resp({ ok: true, acordos: payload.acordos.length, parcelas: payload.parcelas.length })
}
