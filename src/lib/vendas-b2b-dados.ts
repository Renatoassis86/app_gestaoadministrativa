import type { createClient } from '@/lib/supabase/server'
import type { Acordo, Parcela } from '@/lib/vendas-b2b'

type Cliente = Awaited<ReturnType<typeof createClient>>

export type UltimaSync = { fonte: string; iniciado_em: string; ok: boolean; erro: string | null } | null

const num = (v: unknown) => Number(v ?? 0)

export async function carregarVendasB2B(supabase: Cliente): Promise<{ erro: string | null; acordos: Acordo[]; parcelas: Parcela[]; ultimaSync: UltimaSync }> {
  const [a, p, s] = await Promise.all([
    supabase.from('vendas_b2b_acordos').select('*').order('valor_contratado', { ascending: false }),
    supabase.from('vendas_b2b_parcelas').select('*').order('vencimento', { ascending: true }).limit(5000),
    supabase.from('vendas_b2b_sincronizacoes').select('fonte, iniciado_em, ok, erro').order('iniciado_em', { ascending: false }).limit(1),
  ])
  const erro = a.error?.message ?? p.error?.message ?? null
  if (erro) return { erro, acordos: [], parcelas: [], ultimaSync: null }
  const acordos = (a.data ?? []).map(r => ({
    codigo: r.codigo, escola: r.escola, ciclo: r.ciclo, status_acordo: r.status_acordo, alunos_previstos: r.alunos_previstos, alunos_realizados: r.alunos_realizados,
    valor_contratado: num(r.valor_contratado), valor_realizado: num(r.valor_realizado), pedido_numero: r.pedido_numero, pedido_status: r.pedido_status, fonte: r.fonte, atualizado_em: r.atualizado_em,
  })) as Acordo[]
  const parcelas = (p.data ?? []).map(r => ({
    acordo_codigo: r.acordo_codigo, numero: r.numero, vencimento: r.vencimento, valor_previsto: num(r.valor_previsto), valor_pago: num(r.valor_pago), pago_em: r.pago_em, cancelada: !!r.cancelada,
  })) as Parcela[]
  return { erro: null, acordos, parcelas, ultimaSync: (s.data?.[0] as UltimaSync) ?? null }
}
