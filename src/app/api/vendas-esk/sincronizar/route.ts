import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { podeVerFamilias } from '@/lib/vendas-esk-dados'
import { validarPayloadEsk } from '@/lib/vendas-esk'

// Recebe a fotografia das lojas Eskolare (pedidos, famílias e carrinhos). Quem chama:
//  1) o script scripts/eskolare-coletar-pedidos.js rodando na aba logada da Eskolare (cabeçalho x-sync-token = VENDAS_SYNC_TOKEN), ou
//  2) gerente ou supervisor logado, colando o JSON na tela (o dado tem nome de famílias), ou
//  3) no futuro, a coleta pela API (mesma rota, fonte "api").
const ORIGENS = ['https://www.eskolare.com', 'https://eskolare.com']

function cors(req: NextRequest): Record<string, string> {
  const o = req.headers.get('origin') ?? ''
  return ORIGENS.includes(o)
    ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Headers': 'content-type, x-sync-token', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' }
    : {}
}
export async function OPTIONS(req: NextRequest) { return new NextResponse(null, { status: 204, headers: cors(req) }) }

function tokenConfere(recebido: string | null) {
  const esperado = (process.env.VENDAS_SYNC_TOKEN ?? '').trim()
  if (!esperado || !recebido) return false
  const a = Buffer.from(recebido.trim()), b = Buffer.from(esperado)
  return a.length === b.length && timingSafeEqual(a, b)
}

const lotes = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n))

export async function POST(req: NextRequest) {
  const headers = cors(req)
  const resp = (corpo: object, status = 200) => NextResponse.json(corpo, { status, headers })

  let autorizado = tokenConfere(req.headers.get('x-sync-token'))
  if (!autorizado) autorizado = await podeVerFamilias(await createClient())
  if (!autorizado) return resp({ error: 'Não autorizado' }, 401)

  let corpo: unknown
  try { corpo = await req.json() } catch { return resp({ error: 'JSON inválido' }, 400) }
  const v = validarPayloadEsk(corpo)
  if ('erro' in v) return resp({ error: v.erro }, 400)
  const { payload } = v

  const admin = createAdminClient()
  const agora = new Date().toISOString()
  const falha = (msg: string) => resp({ error: msg }, 500)

  for (const l of lotes(payload.pedidos, 500)) {
    const { error } = await admin.from('vendas_esk_pedidos').upsert(l.map(p => ({ ...p, atualizado_em: agora })), { onConflict: 'numero' })
    if (error) return falha(error.message)
  }
  // Carrinhos abertos mudam o tempo todo: substitui o conjunto inteiro pelo da coleta atual.
  const { error: eDel } = await admin.from('vendas_esk_carrinhos').delete().neq('uid', '')
  if (eDel) return falha(eDel.message)
  for (const l of lotes(payload.carrinhos, 500)) {
    const { error } = await admin.from('vendas_esk_carrinhos').insert(l.map(k => ({ ...k, atualizado_em: agora })))
    if (error) return falha(error.message)
  }
  const { error: eMeta } = await admin.from('vendas_esk_meta').upsert({ chave: 'resumo', valor: payload.meta, atualizado_em: agora }, { onConflict: 'chave' })
  if (eMeta) return falha(eMeta.message)
  return resp({ ok: true, pedidos: payload.pedidos.length, carrinhos: payload.carrinhos.length })
}
