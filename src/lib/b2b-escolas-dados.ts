import type { createClient } from '@/lib/supabase/server'
import type { Registro } from '@/lib/b2b-escolas'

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
  const registros = (data ?? []).map(r => ({ ...r, a_conferir: r.a_conferir ?? [], contrato_anexado: !!r.escola_id && comContrato.has(r.escola_id) })) as Registro[]
  return { erro: null, registros }
}
