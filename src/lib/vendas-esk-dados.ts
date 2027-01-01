import type { createClient } from '@/lib/supabase/server'
import type { Carrinho, MetaEsk, Pedido } from '@/lib/vendas-esk'

type Cliente = Awaited<ReturnType<typeof createClient>>
const num = (v: unknown) => Number(v ?? 0)

/** Perfis que podem ver dados de famílias (nome do responsável e do aluno). */
export const PERFIS_FAMILIAS = ['gerente', 'supervisor']

export async function podeVerFamilias(supabase: Cliente): Promise<boolean> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false
  const { data } = await supabase.from('profiles').select('role, is_active').eq('id', user.id).single()
  return !!data && data.is_active !== false && PERFIS_FAMILIAS.includes(String(data.role))
}

export async function todas<T>(consulta: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const saida: T[] = []
  for (let de = 0; de < 50000; de += 1000) {
    const { data, error } = await consulta(de, de + 999)
    if (error) return { erro: error.message, linhas: [] as T[] }
    saida.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  return { erro: null as string | null, linhas: saida }
}

export async function carregarVendasEsk(supabase: Cliente): Promise<{ erro: string | null; pedidos: Pedido[]; carrinhos: Carrinho[]; meta: MetaEsk | null; atualizadoEm: string | null }> {
  const [p, k, m] = await Promise.all([
    todas<Record<string, unknown>>((de, ate) => supabase.from('vendas_esk_pedidos').select('*').order('criado_em', { ascending: false }).range(de, ate)),
    todas<Record<string, unknown>>((de, ate) => supabase.from('vendas_esk_carrinhos').select('*').order('criado_em', { ascending: false }).range(de, ate)),
    supabase.from('vendas_esk_meta').select('chave, valor, atualizado_em'),
  ])
  const erro = p.erro ?? k.erro ?? m.error?.message ?? null
  if (erro) return { erro, pedidos: [], carrinhos: [], meta: null, atualizadoEm: null }
  const pedidos = p.linhas.map(r => ({
    numero: String(r.numero), ciclo: num(r.ciclo), status: String(r.status), total: num(r.total), criado_em: String(r.criado_em), escola: String(r.escola),
    responsavel: (r.responsavel as string | null) ?? null, aluno: (r.aluno as string | null) ?? null, kit: (r.kit as string | null) ?? null,
    meio: (r.meio as string | null) ?? null, parcelas: r.parcelas === null || r.parcelas === undefined ? null : num(r.parcelas),
    status_pagamento: (r.status_pagamento as string | null) ?? null, reembolsado: num(r.reembolsado),
  })) as Pedido[]
  const carrinhos = k.linhas.map(r => ({
    uid: String(r.uid), total: num(r.total), criado_em: String(r.criado_em), atualizado_em_eskolare: (r.atualizado_em_eskolare as string | null) ?? null,
    escola: (r.escola as string | null) ?? null, responsavel: (r.responsavel as string | null) ?? null, itens: num(r.itens),
  })) as Carrinho[]
  const linhaMeta = (m.data ?? []).find(x => x.chave === 'resumo')
  return { erro: null, pedidos, carrinhos, meta: (linhaMeta?.valor as MetaEsk | undefined) ?? null, atualizadoEm: linhaMeta?.atualizado_em ?? null }
}
