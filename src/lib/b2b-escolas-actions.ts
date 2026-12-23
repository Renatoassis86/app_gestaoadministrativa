'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { carregarB2B } from '@/lib/b2b-escolas-dados'
import { soDigitos, validarCnpj } from '@/lib/eskolare-validacao'
import {
  BLOCOS, CAMPO, CHAVES_GRAVAVEIS, SITUACOES_APOS_VALIDACAO,
  erroDeFormato, fmtCep, fmtCnpj, fmtTel, impedimentosParaValidar, type Campo,
} from '@/lib/b2b-escolas'
import { createAdminClient } from '@/lib/supabase/admin'
import { exigirEquipe } from '@/lib/eskolare-servidor'
import { montarPrefill } from '@/lib/eskolare-prefill'
import { lerContratoComIA, CAMPOS_CONTRATO } from '@/lib/b2b-contrato-ia'
import { BUCKET_CONTRATOS } from '@/lib/contratos'
import { acharEscola, nomesCasam, traduzirParaB2B } from '@/lib/b2b-busca'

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

export interface RelatorioBusca { escola: string; vinculo: string; preenchidos: { campo: string; valor: string; fonte: string }[]; ignorados: string[] }

/** Procura na plataforma (escola, contrato, formulários, previsão de pedidos, ficha Eskolare, contatos) o que já se sabe de cada escola B2B
 *  e preenche SÓ os campos em branco. Nada que já esteja preenchido é alterado. O que entra fica "a conferir" (amarelo) e todos os campos seguem editáveis. */
export async function buscarDadosNaPlataforma(): Promise<{ ok: boolean; error?: string; relatorio?: RelatorioBusca[] }> {
  const u = await exigirEquipe()
  if (!u) return { ok: false, error: 'Sem permissão (equipe do Hub).' }
  const { supabase, user, nome } = await contexto()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  const admin = createAdminClient()

  const [{ data: b2b, error: e1 }, { data: escolas }, { data: reaj }] = await Promise.all([
    supabase.from('b2b_escolas').select('*').order('numero'),
    admin.from('escolas').select('id, nome, razao_social, nome_fantasia, cnpj').limit(5000),
    admin.from('contratos_reajustes').select('escola, escola_id').not('escola_id', 'is', null),
  ])
  if (e1) return { ok: false, error: e1.message }
  const relatorio: RelatorioBusca[] = []

  for (const r of b2b ?? []) {
    const rel: RelatorioBusca = { escola: r.escola, vinculo: '', preenchidos: [], ignorados: [] }
    let escolaId: string | null = r.escola_id ?? null
    const upd: Record<string, unknown> = {}
    if (escolaId) rel.vinculo = 'já vinculada'
    else {
      const a = acharEscola(r, (escolas ?? []) as any)
      escolaId = a.id
      if (!escolaId) {
        const lr = (reaj ?? []).find(x => nomesCasam(r.escola, x.escola))
        if (lr?.escola_id) { escolaId = lr.escola_id; a.como = `tabela de reajustes (“${lr.escola}”)` }
      }
      rel.vinculo = escolaId ? `vinculada agora por ${a.como}` : `sem vínculo (${a.como}${a.ambigua ? ': ' + a.ambigua.join(' / ') : ''})`
      if (escolaId) upd.escola_id = escolaId
    }
    if (escolaId) {
      const { valores, fontes } = await montarPrefill(admin, escolaId, 2027)
      // respostas da própria escola na ficha Eskolare valem mais que o pré-preenchimento
      const { data: ficha } = await admin.from('eskolare_fichas').select('dados').eq('escola_id', escolaId).eq('ciclo', 2027).maybeSingle()
      for (const [k, v] of Object.entries((ficha?.dados ?? {}) as Record<string, unknown>)) if (v != null && String(v).trim() !== '') { valores[k] = String(v); fontes[k] = 'Ficha Eskolare (respostas da escola)' }
      const novos: string[] = []
      for (const t of traduzirParaB2B(valores, fontes)) {
        const c = CAMPO(t.campo)
        if (!c || !CHAVES_GRAVAVEIS.has(t.campo)) continue
        if (r[t.campo] != null && String(r[t.campo]).trim() !== '') continue          // já tem valor: não mexe
        if (upd[t.campo] !== undefined) continue
        const conv = converter(c, t.valor)
        if (!conv.ok || conv.v == null) { rel.ignorados.push(`${c.rotulo}: ${t.valor} (formato não aceito)`); continue }
        const fe = erroDeFormato(c, String(conv.v))
        if (fe) { rel.ignorados.push(`${c.rotulo}: ${t.valor} (${fe})`); continue }
        upd[t.campo] = conv.v; novos.push(t.campo)
        rel.preenchidos.push({ campo: c.rotulo, valor: String(conv.v), fonte: t.fonte })
      }
      if (novos.length) upd.a_conferir = Array.from(new Set([...(r.a_conferir ?? []), ...novos]))
      if (Object.keys(upd).length) {
        const { error } = await supabase.from('b2b_escolas').update({ ...upd, updated_at: new Date().toISOString(), updated_by: user.id }).eq('id', r.id)
        if (error) { rel.ignorados.push(`Erro ao gravar: ${error.message}`); relatorio.push(rel); continue }
        const hist = [...(novos.map(k => ({ campo: k, antes: null, depois: upd[k] }))), ...(upd.escola_id ? [{ campo: 'escola_id', antes: null, depois: upd.escola_id }] : [])]
        await registrar(supabase, r.id, hist, user.id, nome ? `${nome} (busca na plataforma)` : 'busca na plataforma')
      }
    }
    relatorio.push(rel)
  }
  rev(); revalidatePath('/contratos/b2b/cadastro')
  return { ok: true, relatorio }
}

const BUCKET_LOGOS = 'eskolare-logos'   // bucket privado do Cadastro Eskolare (PNG até 5 MB)
const caminhoLogo = (id: string) => `b2b/${id}/logo.png`

/** Anexa a logo da escola (PNG até 5 MB) e marca "Logo enviada". Guardada no bucket privado do Cadastro Eskolare. */
export async function enviarLogoB2B(id: string, fd: FormData): R {
  const u = await exigirEquipe(); if (!u) return { ok: false, error: 'Sem permissão (equipe do Hub).' }
  const { supabase, user, nome } = await contexto()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  const f = fd.get('arquivo')
  if (!(f instanceof File) || !f.size) return { ok: false, error: 'Escolha um arquivo.' }
  if (f.size > 5 * 1024 * 1024) return { ok: false, error: 'A logo deve ter até 5 MB.' }
  const buf = Buffer.from(await f.arrayBuffer())
  if (!(buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))) return { ok: false, error: 'A Eskolare pede a logo em PNG. Converta o arquivo e envie de novo.' }
  const up = await createAdminClient().storage.from(BUCKET_LOGOS).upload(caminhoLogo(id), buf, { contentType: 'image/png', upsert: true })
  if (up.error) return { ok: false, error: up.error.message }
  const { data: atual } = await supabase.from('b2b_escolas').select('logo_enviada').eq('id', id).single()
  const { error } = await supabase.from('b2b_escolas').update({ logo_enviada: true, updated_at: new Date().toISOString(), updated_by: user.id }).eq('id', id)
  if (error) return { ok: false, error: error.message }
  await registrar(supabase, id, [{ campo: 'logo_enviada', antes: atual?.logo_enviada ?? null, depois: 'logo anexada (PNG)' }], user.id, nome)
  rev(); revalidatePath('/contratos/b2b/cadastro'); return { ok: true }
}

/** Link temporário (2 min) para abrir a logo anexada. */
export async function urlLogoB2B(id: string): Promise<{ ok: boolean; url?: string; error?: string }> {
  const u = await exigirEquipe(); if (!u) return { ok: false, error: 'Sem permissão.' }
  const { data, error } = await createAdminClient().storage.from(BUCKET_LOGOS).createSignedUrl(caminhoLogo(id), 120)
  if (error || !data) return { ok: false, error: 'Logo não encontrada no armazenamento (marcada como enviada, mas sem arquivo).' }
  return { ok: true, url: data.signedUrl }
}

export interface PropostaContrato { chave: string; rotulo: string; ficha: string; contrato: string }
const rotuloComBloco = (c: Campo) => { const b = BLOCOS.find(x => x.campos.some(k => k.chave === c.chave)); return b ? `${b.titulo.replace(/^\d+\.\s*/, '')} · ${c.rotulo.replace(/ \(.*/, '')}` : c.rotulo }
const igual = (c: Campo, a: unknown, b: unknown) => {
  const dig = (x: unknown) => soDigitos(String(x ?? ''))
  if (['cnpj', 'cep', 'tel'].includes(c.tipo)) return dig(a) === dig(b)
  if (['int', 'moeda', 'pct'].includes(c.tipo)) return Number(a) === Number(b)
  return String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase()
}

/** Lê o contrato anexado (PDF/imagem) com IA e DEVOLVE UMA PROPOSTA. Nada é gravado: a pessoa revê o resumo e confirma (aplicarContratoB2B). */
export async function extrairContratoB2B(id: string, path: string): Promise<{ ok: boolean; error?: string; naoEhDaEscola?: { mensagem: string; cnpjContrato?: string }; novos?: PropostaContrato[]; diferentes?: PropostaContrato[]; nada?: boolean }> {
  const u = await exigirEquipe(); if (!u) return { ok: false, error: 'Sem permissão (equipe do Hub).' }
  const { supabase, user, nome } = await contexto()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  const { data: r, error: e1 } = await supabase.from('b2b_escolas').select('*').eq('id', id).single()
  if (e1 || !r) return { ok: false, error: e1?.message ?? 'Escola não encontrada' }
  // só lê arquivos desta escola (pasta da ficha ou pasta da escola vinculada)
  if (!(path.startsWith(`b2b/${id}/`) || (r.escola_id && path.startsWith(`${r.escola_id}/`))) || path.includes('..')) return { ok: false, error: 'Arquivo não pertence a esta escola.' }
  const dl = await supabase.storage.from(BUCKET_CONTRATOS).download(path)
  if (dl.error || !dl.data) return { ok: false, error: dl.error?.message ?? 'Não consegui abrir o arquivo do contrato.' }
  const buf = Buffer.from(await dl.data.arrayBuffer())
  if (buf.length > 30 * 1024 * 1024) return { ok: false, error: 'Arquivo grande demais para leitura (máx. 30 MB).' }
  const lido = await lerContratoComIA(buf, path.split('.').pop() ?? '')
  if (!lido.ok) return { ok: false, error: lido.error }

  // o contrato é desta escola? (CNPJ; se faltar, pelo nome). Se não for, nada é preenchido.
  const d = lido.dados as Record<string, any>
  const cnpjC = soDigitos(String(d.cnpj ?? '')), cnpjF = soDigitos(String(r.cnpj ?? ''))
  const nomeC = String(d.razao_social ?? d.nome_plataforma ?? '')
  if (cnpjC.length === 14 && cnpjF.length === 14 && cnpjC !== cnpjF) {
    const { data: outra } = await supabase.from('b2b_escolas').select('escola, cnpj').neq('id', id)
    const dona = (outra ?? []).find(o => soDigitos(o.cnpj ?? '') === cnpjC)
    return { ok: true, naoEhDaEscola: { cnpjContrato: fmtCnpj(cnpjC), mensagem: `Este contrato não é da escola ${r.escola}. O CNPJ do contrato (${fmtCnpj(cnpjC)}${nomeC ? ', ' + nomeC : ''}) é diferente do CNPJ da ficha (${r.cnpj})${dona ? `; ele pertence à escola “${dona.escola}”` : ''}. Nada foi preenchido.` } }
  }
  if (!(cnpjC.length === 14 && cnpjF.length === 14) && nomeC && ![r.escola, r.razao_social, r.nome_plataforma].some(n => n && nomesCasam(nomeC, n)))
    return { ok: true, naoEhDaEscola: { cnpjContrato: cnpjC.length === 14 ? fmtCnpj(cnpjC) : undefined, mensagem: `Este contrato não parece ser da escola ${r.escola}: ele fala de “${nomeC}”. Nada foi preenchido.` } }

  // proposta (nada é gravado aqui): campos em branco que o contrato preenche e campos em que o contrato diz outra coisa
  const novos: PropostaContrato[] = [], diferentes: PropostaContrato[] = []
  for (const chave of Object.keys(CAMPOS_CONTRATO)) {
    const bruto = (lido.dados as Record<string, unknown>)[chave]
    const c = CAMPO(chave)
    if (!c || !CHAVES_GRAVAVEIS.has(chave) || bruto == null || String(bruto).trim() === '') continue
    const conv = converter(c, String(bruto))
    if (!conv.ok || conv.v == null || erroDeFormato(c, String(conv.v))) continue
    const atual = r[chave]
    const item = { chave, rotulo: rotuloComBloco(c), ficha: atual == null || String(atual).trim() === '' ? '' : String(atual), contrato: String(conv.v) }
    if (item.ficha === '') novos.push(item)
    else if (!igual(c, atual, conv.v)) diferentes.push(item)
  }
  return { ok: true, novos, diferentes, nada: !novos.length && !diferentes.length }
}

/** Grava os campos que a pessoa marcou no resumo do contrato (confirmação). Cada valor é validado de novo aqui. */
export async function aplicarContratoB2B(id: string, itens: { chave: string; valor: string }[]): Promise<{ ok: boolean; error?: string; aplicados?: number }> {
  const u = await exigirEquipe(); if (!u) return { ok: false, error: 'Sem permissão (equipe do Hub).' }
  const { supabase, user, nome } = await contexto()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  const { data: r, error: e1 } = await supabase.from('b2b_escolas').select('*').eq('id', id).single()
  if (e1 || !r) return { ok: false, error: e1?.message ?? 'Escola não encontrada' }
  const upd: Record<string, unknown> = {}
  const hist: { campo: string; antes: unknown; depois: unknown }[] = []
  for (const it of itens) {
    const c = CAMPO(it.chave)
    if (!c || !CHAVES_GRAVAVEIS.has(it.chave) || it.chave === 'status' || it.chave === 'situacao') continue
    const conv = converter(c, it.valor)
    if (!conv.ok || conv.v == null || erroDeFormato(c, String(conv.v))) continue
    upd[it.chave] = conv.v; hist.push({ campo: it.chave, antes: r[it.chave], depois: conv.v })
  }
  if (!hist.length) return { ok: true, aplicados: 0 }
  const a_conferir = (r.a_conferir ?? []).filter((k: string) => !(k in upd))
  const { error } = await supabase.from('b2b_escolas').update({ ...upd, a_conferir, updated_at: new Date().toISOString(), updated_by: user.id }).eq('id', id)
  if (error) return { ok: false, error: error.message }
  await registrar(supabase, id, hist, user.id, nome ? `${nome} (contrato confirmado)` : 'contrato confirmado')
  rev(); revalidatePath('/contratos/b2b'); return { ok: true, aplicados: hist.length }
}

// ───────────── arquivos da escola B2B (contratos, aditivos e outros): o servidor libera o envio, porque gravar no bucket exige perfil supervisor
async function caminhoDaEscola(supabase: Awaited<ReturnType<typeof createClient>>, id: string, path: string): Promise<boolean> {
  const { data: r } = await supabase.from('b2b_escolas').select('escola_id').eq('id', id).maybeSingle()
  if (!r || path.includes('..')) return false
  return path.startsWith(`b2b/${id}/`) || (!!r.escola_id && path.startsWith(`${r.escola_id}/`))
}

/** Gera a autorização para o navegador enviar o arquivo direto ao armazenamento (sem limite de 6 MB do servidor). */
export async function prepararUploadB2B(id: string, path: string): Promise<{ ok: boolean; token?: string; error?: string }> {
  const u = await exigirEquipe(); if (!u) return { ok: false, error: 'Sem permissão (equipe do Hub).' }
  const { supabase, user } = await contexto()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  if (!(await caminhoDaEscola(supabase, id, path))) return { ok: false, error: 'Caminho inválido para esta escola.' }
  const { data, error } = await createAdminClient().storage.from(BUCKET_CONTRATOS).createSignedUploadUrl(path)
  if (error || !data) return { ok: false, error: error?.message ?? 'Não foi possível preparar o envio.' }
  // rastreio: quem enviou o arquivo (login), quando e qual
  await registrar(supabase, id, [{ campo: 'arquivo', antes: null, depois: `anexou: ${path.split('/').pop()}` }], user.id, `${u.nome || user.email} <${user.email}>`)
  return { ok: true, token: data.token }
}

const nomeSeguro = (n: string) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-120)

/** Passo 1 do anexo: garante o vínculo da ficha com a escola do cadastro (CRM) e autoriza o envio.
 *  Com o vínculo, o arquivo entra em contratos_arquivos e aparece sozinho em Escolas e contratos Paideia, Repositório e nesta ficha (um anexo só). */
export async function iniciarAnexoB2B(id: string, tipo: string, nomeArquivo: string): Promise<{ ok: boolean; path?: string; token?: string; escolaId?: string | null; error?: string }> {
  const u = await exigirEquipe(); if (!u) return { ok: false, error: 'Sem permissão (equipe do Hub).' }
  const { supabase, user } = await contexto()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  const admin = createAdminClient()
  const { data: r } = await supabase.from('b2b_escolas').select('id, escola, cnpj, razao_social, escola_id').eq('id', id).maybeSingle()
  if (!r) return { ok: false, error: 'Escola não encontrada.' }
  let escolaId: string | null = r.escola_id ?? null
  if (!escolaId) {
    const { data: escolas } = await admin.from('escolas').select('id, nome, razao_social, nome_fantasia, cnpj').limit(5000)
    escolaId = acharEscola(r, (escolas ?? []) as any).id
    const dig = soDigitos(r.cnpj ?? '')
    if (!escolaId && validarCnpj(dig)) {
      const { data: nova } = await admin.from('escolas').insert({ nome: r.escola, cnpj: dig, created_by: user.id }).select('id').single()
      escolaId = nova?.id ?? null
    }
    if (escolaId) await admin.from('b2b_escolas').update({ escola_id: escolaId }).eq('id', id)
  }
  const path = escolaId ? `${escolaId}/${Date.now()}_${nomeSeguro(nomeArquivo)}` : `b2b/${id}/${tipo}_${Date.now()}_${nomeSeguro(nomeArquivo)}`
  const { data, error } = await admin.storage.from(BUCKET_CONTRATOS).createSignedUploadUrl(path)
  if (error || !data) return { ok: false, error: error?.message ?? 'Não foi possível preparar o envio.' }
  return { ok: true, path, token: data.token, escolaId }
}

/** Passo 2 do anexo: registra o arquivo enviado (contratos_arquivos, quando a escola tem vínculo) e anota no histórico. */
export async function concluirAnexoB2B(id: string, path: string, nome: string, tamanho: number, mime: string, tipo: string): Promise<{ ok: boolean; error?: string; id?: string; data?: string }> {
  const u = await exigirEquipe(); if (!u) return { ok: false, error: 'Sem permissão (equipe do Hub).' }
  const { supabase, user } = await contexto()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  if (!(await caminhoDaEscola(supabase, id, path))) return { ok: false, error: 'Caminho inválido para esta escola.' }
  const admin = createAdminClient()
  const { data: r } = await supabase.from('b2b_escolas').select('escola_id').eq('id', id).maybeSingle()
  let novoId = path, data: string | undefined
  if (r?.escola_id && path.startsWith(`${r.escola_id}/`)) {
    const ins = await admin.from('contratos_arquivos').insert({ escola_id: r.escola_id, nome, path, tamanho, tipo: mime, categoria: tipo, created_by: user.id }).select('id, created_at').single()
    if (ins.error || !ins.data) { await admin.storage.from(BUCKET_CONTRATOS).remove([path]); return { ok: false, error: ins.error?.message ?? 'Erro ao registrar o arquivo.' } }
    novoId = ins.data.id; data = String(ins.data.created_at).slice(0, 10)
  }
  await registrar(supabase, id, [{ campo: 'arquivo', antes: null, depois: `anexou: ${nome}` }], user.id, `${u.nome || user.email} <${user.email}>`)
  rev(); revalidatePath('/contratos', 'layout')
  return { ok: true, id: novoId, data }
}

/** Remove o arquivo do armazenamento e, se houver, o registro em contratos_arquivos. */
export async function removerArquivoB2B(id: string, path: string, arquivoId?: string | null): Promise<{ ok: boolean; error?: string }> {
  const u = await exigirEquipe(); if (!u) return { ok: false, error: 'Sem permissão (equipe do Hub).' }
  const { supabase, user } = await contexto()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  if (!(await caminhoDaEscola(supabase, id, path))) return { ok: false, error: 'Arquivo não pertence a esta escola.' }
  const admin = createAdminClient()
  if (arquivoId) { const { error } = await admin.from('contratos_arquivos').delete().eq('id', arquivoId).eq('path', path); if (error) return { ok: false, error: error.message } }
  const { error } = await admin.storage.from(BUCKET_CONTRATOS).remove([path])
  if (error) return { ok: false, error: error.message }
  await registrar(supabase, id, [{ campo: 'arquivo', antes: `anexo: ${path.split('/').pop()}`, depois: 'removido' }], user.id, `${u.nome || user.email} <${user.email}>`)
  rev(); revalidatePath('/contratos/b2b'); return { ok: true }
}

/** Cadastro guiado de escola nova: só nome e CNPJ. O resto vem do contrato anexado em seguida. Liga ao cadastro do Comercial pelo CNPJ, se existir. */
export async function criarB2BGuiado(nome: string, cnpj: string): Promise<{ ok: boolean; error?: string; registro?: Record<string, any> }> {
  const u = await exigirEquipe(); if (!u) return { ok: false, error: 'Sem permissão (equipe do Hub).' }
  const { supabase, user } = await contexto()
  if (!user) return { ok: false, error: 'Sessão expirada. Entre novamente.' }
  const n = nome.trim(); const dig = soDigitos(cnpj)
  if (!n) return { ok: false, error: 'Informe o nome da escola.' }
  if (!validarCnpj(dig)) return { ok: false, error: 'CNPJ inválido: confira os 14 números.' }
  const { data: todas, error: e0 } = await supabase.from('b2b_escolas').select('numero, escola, cnpj')
  if (e0) return { ok: false, error: e0.message }
  const igual = (todas ?? []).find(x => soDigitos(x.cnpj ?? '') === dig)
  if (igual) return { ok: false, error: `Este CNPJ já está cadastrado na escola “${igual.escola}”. Procure-a na lista.` }
  const { data: cands } = await createAdminClient().from('escolas').select('id, cnpj').limit(5000)
  const donas = (cands ?? []).filter(e => soDigitos(e.cnpj ?? '') === dig)
  const numero = Math.max(0, ...(todas ?? []).map(x => Number(x.numero) || 0)) + 1
  // Se a escola ainda não existe no CRM, cadastra lá também (assim aparece em Cadastro Eskolare e nas outras listas).
  let escolaCrmId: string | null = donas.length === 1 ? donas[0].id : null
  if (donas.length === 0) {
    const { data: nova } = await createAdminClient().from('escolas').insert({ nome: n, cnpj: dig, created_by: user.id }).select('id').single()
    if (nova) escolaCrmId = nova.id   // se falhar, segue só no B2B (não impede o cadastro)
  }
  const { data, error } = await supabase.from('b2b_escolas').insert({ escola: n, cnpj: fmtCnpj(dig), numero, escola_id: escolaCrmId, updated_by: user.id }).select('*').single()
  if (error || !data) return { ok: false, error: error?.message ?? 'Não foi possível criar a escola.' }
  rev(); revalidatePath('/contratos/b2b')
  return { ok: true, registro: { ...data, a_conferir: [], contrato_anexado: false, contratos_diretos: [] } }
}
