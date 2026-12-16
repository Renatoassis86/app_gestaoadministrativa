import { createClient } from '@/lib/supabase/server'
import type { Parceira } from '@/components/contratos/ParceirasCards'

export async function carregarBilingue(): Promise<{ parceiras: Parceira[]; erro?: string }> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('contratos_bilingue_escolas').select('*').order('ordem')
  if (error) return { parceiras: [], erro: error.message }
  const { data: arqs } = await supabase.from('contratos_arquivos').select('*').eq('linha', 'bilinguismo').order('created_at', { ascending: false })
  return {
    parceiras: (data ?? []).map(r => ({
      id: r.id, nome: r.nome, categoria: null, modelo: null, kits: 0, escolaId: r.escola_id, extras: (r.extras ?? {}) as Record<string, any>,
      arquivos: (arqs ?? []).filter(a => a.bilingue_id === r.id || (!a.bilingue_id && r.escola_id && a.escola_id === r.escola_id)).map(a => ({ ...a, categoria: a.categoria ?? 'contrato' })),
    })),
  }
}
