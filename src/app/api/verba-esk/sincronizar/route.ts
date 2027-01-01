import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { podeVerFamilias } from '@/lib/vendas-esk-dados'
import { validarPayloadVerba } from '@/lib/verba-esk'

// Recebe retratos dos indicadores financeiros (coletor na aba da Eskolare ou relatório importado na tela).
// Só acrescenta linhas: a série histórica nunca é sobrescrita. Quem chama: x-sync-token (VENDAS_SYNC_TOKEN) ou gerente/supervisor logado.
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

export async function POST(req: NextRequest) {
  const headers = cors(req)
  const resp = (corpo: object, status = 200) => NextResponse.json(corpo, { status, headers })

  let autorizado = tokenConfere(req.headers.get('x-sync-token'))
  if (!autorizado) autorizado = await podeVerFamilias(await createClient())
  if (!autorizado) return resp({ error: 'Não autorizado' }, 401)

  let corpo: unknown
  try { corpo = await req.json() } catch { return resp({ error: 'JSON inválido' }, 400) }
  const v = validarPayloadVerba(corpo)
  if ('erro' in v) return resp({ error: v.erro }, 400)
  const { payload } = v

  const agora = new Date().toISOString()
  const linhas = payload.linhas.map(l => ({
    coletado_em: l.coletado_em ?? agora, origem: payload.origem, escopo: l.escopo ?? payload.escopo,
    quadro: l.quadro.trim(), chave: l.chave.trim(), metrica: l.metrica.trim(), valor: l.valor,
  }))
  const admin = createAdminClient()
  for (let i = 0; i < linhas.length; i += 500) {
    const { error } = await admin.from('verba_retratos').insert(linhas.slice(i, i + 500))
    if (error) return resp({ error: error.message }, 500)
  }
  return resp({ ok: true, linhas: linhas.length })
}
