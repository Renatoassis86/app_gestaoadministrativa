'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { brl, SERIE_IDS, TIPO_IDS } from '@/lib/reajustes-campos'

type R = Promise<{ ok: boolean; error?: string }>
const SEM_PERMISSAO = 'Sem permissão para editar esta tabela (o banco não gravou a alteração).'
const CAMPOS_NUCLEO = ['categoria', 'modelo', 'escola', 'observacoes'] as const

async function usuario() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return { supabase, user }
}

/** Núcleo da escola: nome, categoria, modelo e observações. */
export async function salvarCampoReajuste(id: string, campo: string, valor: string | null): R {
  if (!(CAMPOS_NUCLEO as readonly string[]).includes(campo)) return { ok: false, error: 'Campo inválido' }
  const { supabase, user } = await usuario()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  const v = valor?.trim() ? valor.trim() : null
  if (campo === 'escola' && v === null) return { ok: false, error: 'A escola não pode ficar em branco' }
  const { data, error } = await supabase.from('contratos_reajustes').update({ [campo]: v, updated_at: new Date().toISOString() }).eq('id', id).select('id')
  if (error) return { ok: false, error: error.message }
  if (!data?.length) return { ok: false, error: SEM_PERMISSAO }
  return { ok: true }
}

/** Alunos de uma série. Vazio apaga a linha. */
export async function salvarAluno(reajusteId: string, serie: string, valor: string | null): R {
  if (!SERIE_IDS.includes(serie)) return { ok: false, error: 'Série inválida' }
  const { supabase, user } = await usuario()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  const t = valor?.trim() ?? ''
  if (!t) {
    const { error } = await supabase.from('reajustes_alunos').delete().eq('reajuste_id', reajusteId).eq('serie', serie)
    return error ? { ok: false, error: error.message } : { ok: true }
  }
  const n = Math.round(Number(t))
  if (!Number.isFinite(n) || n < 0) return { ok: false, error: 'Informe um número' }
  const { data, error } = await supabase.from('reajustes_alunos').upsert({ reajuste_id: reajusteId, serie, quantidade: n, updated_at: new Date().toISOString() }).select('reajuste_id')
  if (error) return { ok: false, error: error.message }
  return data?.length ? { ok: true } : { ok: false, error: SEM_PERMISSAO }
}

type LinhaPreco = { reajuste_id: string; tipo_kit: string; serie: string; valor: number | null; nao_se_aplica: boolean; updated_at: string }
function linhaPreco(id: string, tipo: string, serie: string, texto: string): LinhaPreco | 'apagar' | null {
  const t = texto.trim()
  if (!t) return 'apagar'
  const agora = new Date().toISOString()
  if (t === '-') return { reajuste_id: id, tipo_kit: tipo, serie, valor: null, nao_se_aplica: true, updated_at: agora }
  const v = brl(t)
  if (v == null) return null
  return { reajuste_id: id, tipo_kit: tipo, serie, valor: v, nao_se_aplica: false, updated_at: agora }
}

/** Preço de um tipo de kit numa série. "-" = a escola não compra; vazio apaga. */
export async function salvarPreco(reajusteId: string, tipo: string, serie: string, texto: string | null): R {
  if (!TIPO_IDS.includes(tipo) || !SERIE_IDS.includes(serie)) return { ok: false, error: 'Campo inválido' }
  const { supabase, user } = await usuario()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  const l = linhaPreco(reajusteId, tipo, serie, texto ?? '')
  if (l === null) return { ok: false, error: 'Informe um valor em reais (ex.: 1044,40) ou "-"' }
  if (l === 'apagar') {
    const { error } = await supabase.from('reajustes_precos').delete().eq('reajuste_id', reajusteId).eq('tipo_kit', tipo).eq('serie', serie)
    return error ? { ok: false, error: error.message } : { ok: true }
  }
  const { data, error } = await supabase.from('reajustes_precos').upsert(l).select('reajuste_id')
  if (error) return { ok: false, error: error.message }
  return data?.length ? { ok: true } : { ok: false, error: SEM_PERMISSAO }
}

/** Mesmo preço em várias séries de várias escolas, numa única gravação. */
export async function salvarPrecosLote(ids: string[], tipo: string, series: string[], texto: string): R {
  if (!ids.length || !series.length) return { ok: false, error: 'Nada a preencher' }
  if (!TIPO_IDS.includes(tipo) || series.some(s => !SERIE_IDS.includes(s))) return { ok: false, error: 'Campo inválido' }
  const { supabase, user } = await usuario()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  const linhas: LinhaPreco[] = []
  for (const id of ids) for (const s of series) {
    const l = linhaPreco(id, tipo, s, texto)
    if (l === null || l === 'apagar') return { ok: false, error: 'Informe um valor em reais (ex.: 1044,40) ou "-"' }
    linhas.push(l)
  }
  const { data, error } = await supabase.from('reajustes_precos').upsert(linhas).select('reajuste_id')
  if (error) return { ok: false, error: error.message }
  return data?.length ? { ok: true } : { ok: false, error: SEM_PERMISSAO }
}

const CAMPOS_PAGTO = ['parcelamento', 'primeira_parcela', 'vencimento', 'valor_parcela', 'valor_contrato'] as const
/** Condições de pagamento (uma linha por escola). */
export async function salvarPagamento(reajusteId: string, campo: string, valor: string | null): R {
  if (!(CAMPOS_PAGTO as readonly string[]).includes(campo)) return { ok: false, error: 'Campo inválido' }
  const { supabase, user } = await usuario()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  const t = valor?.trim() ?? ''
  const linha: Record<string, unknown> = { reajuste_id: reajusteId, updated_at: new Date().toISOString() }
  if (campo === 'valor_parcela' || campo === 'valor_contrato') {
    if (t && brl(t) == null) return { ok: false, error: 'Informe um valor em reais' }
    linha[campo] = t ? brl(t) : null
  } else if (campo === 'primeira_parcela') {
    if (t && !/^\d{4}-\d{2}-\d{2}$/.test(t)) return { ok: false, error: 'Data inválida' }
    linha.primeira_parcela = t || null
    linha.primeira_parcela_obs = null
  } else if (campo === 'parcelamento') {
    linha.parcelamento = t || null
    const m = /^(\d+)\s*x/i.exec(t)
    linha.num_parcelas = m ? Number(m[1]) : null
  } else linha[campo] = t || null
  const { data, error } = await supabase.from('reajustes_pagamento').upsert(linha).select('reajuste_id')
  if (error) return { ok: false, error: error.message }
  return data?.length ? { ok: true } : { ok: false, error: SEM_PERMISSAO }
}

const CAMPOS_ADITIVO = ['email', 'enviado', 'data_envio'] as const
/** Envio do aditivo (uma linha por escola). `enviado` aceita "sim" / "não" / vazio. */
export async function salvarAditivo(reajusteId: string, campo: string, valor: string | null): R {
  if (!(CAMPOS_ADITIVO as readonly string[]).includes(campo)) return { ok: false, error: 'Campo inválido' }
  const { supabase, user } = await usuario()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  const t = valor?.trim() ?? ''
  const linha: Record<string, unknown> = { reajuste_id: reajusteId, updated_at: new Date().toISOString() }
  if (campo === 'enviado') linha.enviado = t === 'sim' ? true : t === 'não' ? false : null
  else if (campo === 'data_envio') { if (t && !/^\d{4}-\d{2}-\d{2}$/.test(t)) return { ok: false, error: 'Data inválida' }; linha.data_envio = t || null }
  else linha.email = t || null
  const { data, error } = await supabase.from('reajustes_aditivo').upsert(linha).select('reajuste_id')
  if (error) return { ok: false, error: error.message }
  return data?.length ? { ok: true } : { ok: false, error: SEM_PERMISSAO }
}

export async function adicionarReajuste(nome?: string): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient()
  const { data: ult } = await supabase.from('contratos_reajustes').select('ordem').order('ordem', { ascending: false }).limit(1)
  const { error } = await supabase.from('contratos_reajustes').insert({ escola: nome?.trim() || 'Nova escola', ordem: (ult?.[0]?.ordem ?? 0) + 1 })
  if (error) return { ok: false, error: error.message }
  revalidatePath('/contratos/reajustes'); revalidatePath('/contratos/escolas')
  return { ok: true }
}

/** Cria a linha da escola (cadastro guiado) e devolve o id; o restante é gravado campo a campo pelas outras ações. */
export async function criarReajusteGuiado(nome: string): Promise<{ ok: boolean; error?: string; id?: string }> {
  const n = nome.trim()
  if (!n) return { ok: false, error: 'Informe o nome da escola' }
  const { supabase, user } = await usuario()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  const { data: ult } = await supabase.from('contratos_reajustes').select('ordem').order('ordem', { ascending: false }).limit(1)
  const { data, error } = await supabase.from('contratos_reajustes').insert({ escola: n, ordem: (ult?.[0]?.ordem ?? 0) + 1 }).select('id').single()
  if (error || !data) return { ok: false, error: error?.message ?? SEM_PERMISSAO }
  revalidatePath('/contratos/reajustes'); revalidatePath('/contratos/escolas')
  return { ok: true, id: data.id as string }
}

export async function removerReajuste(id: string): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('contratos_reajustes').delete().eq('id', id).select('id')
  if (error) return { ok: false, error: error.message }
  if (!data?.length) return { ok: false, error: 'Sem permissão para remover (o banco não apagou a linha).' }
  revalidatePath('/contratos/reajustes'); revalidatePath('/contratos/escolas')
  return { ok: true }
}

export async function vincularEscolaReajuste(id: string, escolaId: string | null): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('contratos_reajustes').update({ escola_id: escolaId || null }).eq('id', id).select('id')
  if (error) return { ok: false, error: error.message }
  if (!data?.length) return { ok: false, error: 'Sem permissão para vincular.' }
  revalidatePath('/contratos/escolas')
  return { ok: true }
}

const TIPOS = ['texto', 'numero', 'data', 'lista']

export async function adicionarColunaReajuste(rotulo: string, tipo: string, opcoes: string[]): R {
  if (!rotulo.trim()) return { ok: false, error: 'Informe o nome da coluna' }
  if (!TIPOS.includes(tipo)) return { ok: false, error: 'Tipo inválido' }
  const supabase = await createClient()
  const { data: ult } = await supabase.from('contratos_reajustes_colunas').select('ordem').order('ordem', { ascending: false }).limit(1)
  const { error } = await supabase.from('contratos_reajustes_colunas').insert({
    rotulo: rotulo.trim(), tipo, opcoes: tipo === 'lista' ? opcoes.map(o => o.trim()).filter(Boolean) : [], ordem: (ult?.[0]?.ordem ?? 0) + 1,
  })
  if (error) return { ok: false, error: error.message }
  revalidatePath('/contratos/reajustes')
  return { ok: true }
}

export async function editarColunaReajuste(id: string, rotulo: string, opcoes: string[] | null): R {
  if (!rotulo.trim()) return { ok: false, error: 'Informe o nome da coluna' }
  const supabase = await createClient()
  const upd: Record<string, unknown> = { rotulo: rotulo.trim() }
  if (opcoes) upd.opcoes = opcoes.map(o => o.trim()).filter(Boolean)
  const { data, error } = await supabase.from('contratos_reajustes_colunas').update(upd).eq('id', id).select('id')
  if (error) return { ok: false, error: error.message }
  if (!data?.length) return { ok: false, error: 'Sem permissão para editar a coluna.' }
  revalidatePath('/contratos/reajustes')
  return { ok: true }
}

export async function removerColunaReajuste(id: string): R {
  const supabase = await createClient()
  const { data, error } = await supabase.from('contratos_reajustes_colunas').delete().eq('id', id).select('id')
  if (error) return { ok: false, error: error.message }
  if (!data?.length) return { ok: false, error: 'Sem permissão para remover a coluna.' }
  revalidatePath('/contratos/reajustes')
  return { ok: true }
}

type Cliente = Awaited<ReturnType<typeof createClient>>
/** Altera só as chaves pedidas dos extras de uma linha. Se outra pessoa gravar a mesma linha no meio (updated_at mudou), lê de novo e repete. */
async function mutarExtras(supabase: Cliente, id: string, alterar: (extras: Record<string, string>) => void): R {
  for (let tentativa = 0; tentativa < 6; tentativa++) {
    const { data: atual, error: e1 } = await supabase.from('contratos_reajustes').select('extras, updated_at').eq('id', id).single()
    if (e1) return { ok: false, error: e1.message }
    const extras = { ...((atual?.extras as Record<string, string>) ?? {}) }
    alterar(extras)
    let q = supabase.from('contratos_reajustes').update({ extras, updated_at: new Date().toISOString() }).eq('id', id)
    q = atual?.updated_at ? q.eq('updated_at', atual.updated_at) : q.is('updated_at', null)
    const { data, error } = await q.select('id')
    if (error) return { ok: false, error: error.message }
    if (data?.length) return { ok: true }
    // 0 linhas: alguém gravou antes (ou sem permissão). Confere se a linha ainda existe e tenta de novo.
    const { data: ainda } = await supabase.from('contratos_reajustes').select('id, updated_at').eq('id', id)
    if (!ainda?.length) return { ok: false, error: 'Sem permissão para editar esta tabela (o banco não gravou a alteração).' }
    if (ainda[0].updated_at === atual?.updated_at) return { ok: false, error: 'Sem permissão para editar esta tabela (o banco não gravou a alteração).' }
  }
  return { ok: false, error: 'Outra pessoa estava editando a mesma escola. Tente de novo.' }
}

export async function salvarExtraReajuste(id: string, colunaId: string, valor: string | null): R {
  const supabase = await createClient()
  return mutarExtras(supabase, id, extras => { if (valor && valor.trim()) extras[colunaId] = valor.trim(); else delete extras[colunaId] })
}
