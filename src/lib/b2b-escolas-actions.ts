'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { carregarB2B } from '@/lib/b2b-escolas-dados'
import { soDigitos } from '@/lib/eskolare-validacao'
import {
  CAMPO, CHAVES_GRAVAVEIS, SITUACOES_APOS_VALIDACAO,
  fmtCep, fmtCnpj, fmtTel, impedimentosParaValidar, type Campo,
} from '@/lib/b2b-escolas'

type R = Promise<{ ok: boolean; error?: string; valor?: unknown; status?: string }>

function converter(c: Campo, bruto: string): { ok: true; v: string | number | boolean | null } | { ok: false; error: string } {
  const t = bruto.trim()
  if (!t) return { ok: true, v: null }
  switch (c.tipo) {
    case 'cnpj': return { ok: true, v: fmtCnpj(t) }
    case 'cep': return { ok: true, v: fmtCep(t) }
    case 'tel': return { ok: true, v: fmtTel(t) }
    case 'email': return { ok: true, v: t.toLowerCase() }
    case 'uf': return { ok: true, v: t.toUpperCase() }
    case 'int': { const n = Math.round(Number(soDigitos(t))); return Number.isFinite(n) ? { ok: true, v: n } : { ok: false, error: 'Informe um número' } }
    case 'moeda': case 'pct': {
      const s = t.replace(/[^0-9.,-]/g, '')
      const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s)
      return Number.isFinite(n) && n >= 0 ? { ok: true, v: n } : { ok: false, error: 'Informe um valor numérico' }
    }
    case 'data': return /^\d{4}-\d{2}-\d{2}$/.test(t) ? { ok: true, v: t } : { ok: false, error: 'Data inválida' }
    case 'simnao': return t === 'sim' ? { ok: true, v: true } : t === 'não' ? { ok: true, v: false } : { ok: true, v: null }
    case 'sel': return c.opcoes?.includes(t) ? { ok: true, v: t } : { ok: false, error: 'Opção inválida' }
    default: return { ok: true, v: t }
  }
}
const txt = (v: unknown) => (v == null ? null : v === true ? 'sim' : v === false ? 'não' : String(v))

async function contexto() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  let nome: string | null = null
  if (user) {
    const { data: p } = await supabase.from('profiles').select('full_name, email').eq('id', user.id).maybeSingle()
    nome = (p as any)?.full_name ?? (p as any)?.email ?? user.email ?? null
  }
  return { supabase, user, nome }
}
async function registrar(supabase: Awaited<ReturnType<typeof createClient>>, id: string, linhas: { campo: string; antes: unknown; depois: unknown }[], userId: string, nome: string | null) {
  if (!linhas.length) return
  await supabase.from('b2b_escolas_historico').insert(linhas.map(l => ({
    b2b_escola_id: id, campo: l.campo, valor_anterior: txt(l.antes), valor_novo: txt(l.depois), usuario_id: userId, usuario_nome: nome,
  })))
}
const rev = () => { revalidatePath('/contratos/b2b'); revalidatePath('/contratos/b2b/pendencias') }

export async function criarB2B(nome: string): R {
  const { supabase, user } = await contexto()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  if (!nome.trim()) return { ok: false, error: 'Informe o nome da escola' }
  const { data: ult } = await supabase.from('b2b_escolas').select('numero').order('numero', { ascending: false, nullsFirst: false }).limit(1)
  const { error } = await supabase.from('b2b_escolas').insert({ escola: nome.trim(), numero: (ult?.[0]?.numero ?? 0) + 1, updated_by: user.id })
  if (error) return { ok: false, error: error.message }
  rev(); return { ok: true }
}

/** Grava um campo. Editar já confirma o campo (sai de "a conferir"). Guarda quem alterou, quando e o valor anterior. */
export async function salvarCampoB2B(id: string, chave: string, bruto: string): R {
  const c = CAMPO(chave)
  if (!c || !CHAVES_GRAVAVEIS.has(chave)) return { ok: false, error: 'Campo inválido' }
  const { supabase, user, nome } = await contexto()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  const conv = converter(c, bruto)
  if (!conv.ok) return conv
  if (chave === 'escola' && conv.v === null) return { ok: false, error: 'A escola não pode ficar sem nome' }

  const { data: atual, error: e1 } = await supabase.from('b2b_escolas').select('*').eq('id', id).single()
  if (e1 || !atual) return { ok: false, error: e1?.message ?? 'Escola não encontrada' }

  const upd: Record<string, unknown> = { [chave]: conv.v }
  const hist = [{ campo: chave, antes: atual[chave], depois: conv.v }]
  const a_conferir = (atual.a_conferir ?? []).filter((k: string) => k !== chave)
  const proximo = { ...atual, [chave]: conv.v }

  if (chave === 'status' && conv.v === 'Validado') {
    const { registros } = await carregarB2B(supabase)
    const rc = registros.find(r => r.id === id)
    const imp = impedimentosParaValidar({ ...proximo, contrato_anexado: rc?.contrato_anexado })
    if (imp.length) return { ok: false, error: `Não é possível validar: ${imp.join(' · ')}` }
  }
  if (chave === 'situacao' && conv.v && SITUACOES_APOS_VALIDACAO.includes(String(conv.v)) && atual.status !== 'Validado')
    return { ok: false, error: 'O pedido e os boletos só são gerados (pelo Renato) depois do status "Validado".' }
  if (chave === 'status' && conv.v !== 'Validado' && SITUACOES_APOS_VALIDACAO.includes(String(atual.situacao)))
    return { ok: false, error: 'Esta escola já tem pedido gerado na Eskolare; ajuste a situação antes de tirar a validação.' }

  // editou um campo de uma escola validada e ela deixou de atender às regras: volta para "Com pendência"
  if (chave !== 'status' && atual.status === 'Validado') {
    const { registros } = await carregarB2B(supabase)
    const rc = registros.find(r => r.id === id)
    if (impedimentosParaValidar({ ...proximo, contrato_anexado: rc?.contrato_anexado }).length) {
      upd.status = 'Com pendência'; hist.push({ campo: 'status', antes: 'Validado', depois: 'Com pendência' })
    }
  }
  const { data, error } = await supabase.from('b2b_escolas')
    .update({ ...upd, a_conferir, updated_at: new Date().toISOString(), updated_by: user.id }).eq('id', id).select('id')
  if (error) return { ok: false, error: error.message }
  if (!data?.length) return { ok: false, error: 'Sem permissão para editar (o banco não gravou a alteração).' }
  if (conv.v !== atual[chave]) await registrar(supabase, id, hist, user.id, nome)
  else if ((atual.a_conferir ?? []).includes(chave)) await registrar(supabase, id, [{ campo: chave, antes: 'a conferir', depois: 'confirmado' }], user.id, nome)
  rev()
  return { ok: true, valor: conv.v, status: (upd.status as string) ?? atual.status }
}

/** Confirma campos da carga inicial sem alterar o valor. */
export async function confirmarCamposB2B(id: string, chaves: string[]): R {
  const { supabase, user, nome } = await contexto()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  const { data: atual, error: e1 } = await supabase.from('b2b_escolas').select('a_conferir').eq('id', id).single()
  if (e1 || !atual) return { ok: false, error: e1?.message ?? 'Escola não encontrada' }
  const pend: string[] = atual.a_conferir ?? []
  const confirmar = chaves.filter(k => pend.includes(k))
  if (!confirmar.length) return { ok: true }
  const { data, error } = await supabase.from('b2b_escolas').update({ a_conferir: pend.filter(k => !confirmar.includes(k)), updated_at: new Date().toISOString(), updated_by: user.id }).eq('id', id).select('id')
  if (error) return { ok: false, error: error.message }
  if (!data?.length) return { ok: false, error: 'Sem permissão para editar (o banco não gravou a alteração).' }
  await registrar(supabase, id, confirmar.map(k => ({ campo: k, antes: 'a conferir', depois: 'confirmado' })), user.id, nome)
  rev(); return { ok: true }
}

export async function removerB2B(id: string): R {
  const { supabase, user } = await contexto()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  const { data, error } = await supabase.from('b2b_escolas').delete().eq('id', id).select('id')
  if (error) return { ok: false, error: error.message }
  if (!data?.length) return { ok: false, error: 'Sem permissão para remover.' }
  rev(); return { ok: true }
}
