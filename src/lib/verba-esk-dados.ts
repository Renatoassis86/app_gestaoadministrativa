import type { createClient } from '@/lib/supabase/server'
import type { Retrato } from '@/lib/verba-esk'
import { todas } from '@/lib/vendas-esk-dados'

type Cliente = Awaited<ReturnType<typeof createClient>>

export async function carregarVerba(supabase: Cliente): Promise<{ erro: string | null; retratos: Retrato[] }> {
  const r = await todas<Record<string, unknown>>((de, ate) =>
    supabase.from('verba_retratos').select('coletado_em, origem, escopo, quadro, chave, metrica, valor').order('coletado_em', { ascending: true }).range(de, ate))
  if (r.erro) return { erro: r.erro, retratos: [] }
  return {
    erro: null,
    retratos: r.linhas.map(x => ({
      coletado_em: String(x.coletado_em), origem: String(x.origem), escopo: String(x.escopo), quadro: String(x.quadro),
      chave: String(x.chave), metrica: String(x.metrica), valor: Number(x.valor),
    })),
  }
}
