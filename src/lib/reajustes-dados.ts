import type { createClient } from '@/lib/supabase/server'
import type { LinhaReajuste, Serie } from '@/lib/reajustes-campos'

type Cliente = Awaited<ReturnType<typeof createClient>>

async function lerTudo(supabase: Cliente, tabela: string, ordem: string[]): Promise<{ erro: string | null; linhas: Record<string, any>[] }> {
  const linhas: Record<string, any>[] = []
  for (let de = 0; ; de += 1000) {
    let q = supabase.from(tabela).select('*')
    for (const o of ordem) q = q.order(o)
    const { data, error } = await q.range(de, de + 999)
    if (error) return { erro: `${tabela}: ${error.message}`, linhas }
    linhas.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  return { erro: null, linhas }
}
const num = (v: unknown) => (v == null ? null : Number(v))

/** Junta o núcleo (contratos_reajustes) com as tabelas por tema numa linha por escola. */
export async function carregarReajustes(supabase: Cliente): Promise<{ erro: string | null; linhas: LinhaReajuste[] }> {
  const [n, al, pr, pg, ad] = await Promise.all([
    lerTudo(supabase, 'contratos_reajustes', ['ordem', 'id']),
    lerTudo(supabase, 'reajustes_alunos', ['reajuste_id', 'serie']),
    lerTudo(supabase, 'reajustes_precos', ['reajuste_id', 'tipo_kit', 'serie']),
    lerTudo(supabase, 'reajustes_pagamento', ['reajuste_id']),
    lerTudo(supabase, 'reajustes_aditivo', ['reajuste_id']),
  ])
  const erro = n.erro ?? al.erro ?? pr.erro ?? pg.erro ?? ad.erro
  if (erro) return { erro, linhas: [] }
  const porId = new Map<string, LinhaReajuste>()
  for (const r of n.linhas) {
    porId.set(r.id, {
      id: r.id, ordem: r.ordem, escola: r.escola, categoria: r.categoria, modelo: r.modelo, escola_id: r.escola_id ?? null, observacoes: r.observacoes ?? null,
      extras: (r.extras ?? {}) as Record<string, string>, alunos: {}, precos: {},
      pagamento: { parcelamento: null, num_parcelas: null, primeira_parcela: null, primeira_parcela_obs: null, vencimento: null, valor_parcela: null, valor_contrato: null },
      aditivo: { email: null, enviado: null, data_envio: null },
    })
  }
  for (const a of al.linhas) { const l = porId.get(a.reajuste_id); if (l) l.alunos[a.serie as Serie] = a.quantidade }
  for (const p of pr.linhas) { const l = porId.get(p.reajuste_id); if (l) l.precos[`${p.tipo_kit}_${p.serie}`] = { valor: num(p.valor), na: !!p.nao_se_aplica } }
  for (const p of pg.linhas) {
    const l = porId.get(p.reajuste_id)
    if (l) l.pagamento = { parcelamento: p.parcelamento, num_parcelas: p.num_parcelas, primeira_parcela: p.primeira_parcela, primeira_parcela_obs: p.primeira_parcela_obs, vencimento: p.vencimento, valor_parcela: num(p.valor_parcela), valor_contrato: num(p.valor_contrato) }
  }
  for (const a of ad.linhas) { const l = porId.get(a.reajuste_id); if (l) l.aditivo = { email: a.email, enviado: a.enviado, data_envio: a.data_envio } }
  return { erro: null, linhas: [...porId.values()] }
}
