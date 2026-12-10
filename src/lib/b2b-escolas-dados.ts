import type { createClient } from '@/lib/supabase/server'
import type { Registro } from '@/lib/b2b-escolas'
import { BUCKET_CONTRATOS } from '@/lib/contratos'

type Cliente = Awaited<ReturnType<typeof createClient>>

/** Escolas B2B com a marca "contrato anexado" (há PDF de contrato no cadastro da escola vinculada). */
export async function carregarB2B(supabase: Cliente): Promise<{ erro: string | null; registros: Registro[] }> {
  const { data, error } = await supabase.from('b2b_escolas').select('*').order('primeira_parcela', { ascending: true, nullsFirst: false }).order('numero')
  if (error) return { erro: error.message, registros: [] }
  const ids = (data ?? []).map(r => r.escola_id).filter(Boolean) as string[]
  const comContrato = new Set<string>()
  if (ids.length) {
    const { data: arqs } = await supabase.from('contratos_arquivos').select('escola_id, categoria, linha').in('escola_id', ids)
    for (const a of arqs ?? []) if ((a.categoria ?? 'contrato') === 'contrato' && (a.linha ?? 'paideia') === 'paideia') comContrato.add(a.escola_id)
  }
  // escolas sem vínculo com o cadastro: o contrato fica guardado direto na ficha (pasta b2b/<id>)
  const diretos: Record<string, { id: string; nome: string; path: string; tipo: string }[]> = {}
  await Promise.all((data ?? []).filter(r => !r.escola_id).map(async r => {
    const { data: l } = await supabase.storage.from(BUCKET_CONTRATOS).list(`b2b/${r.id}`, { limit: 20, sortBy: { column: 'created_at', order: 'desc' } })
    diretos[r.id] = (l ?? []).filter(f => f.name && !f.name.startsWith('.')).map(f => {
      const m = f.name.match(/^(contrato|aditivo|outro)_\d+_(.*)$/)
      return { id: f.id ?? f.name, nome: m ? m[2] : f.name.replace(/^\d+_/, ''), path: `b2b/${r.id}/${f.name}`, tipo: m ? m[1] : 'contrato' }
    })
  }))
  const registros = (data ?? []).map(r => ({ ...r, a_conferir: r.a_conferir ?? [], contratos_diretos: diretos[r.id] ?? [], contrato_anexado: (!!r.escola_id && comContrato.has(r.escola_id)) || (diretos[r.id] ?? []).some(d => d.tipo === 'contrato') })) as Registro[]
  return { erro: null, registros }
}
