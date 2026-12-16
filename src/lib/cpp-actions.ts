'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { gerarPin, gerarToken, hashPin } from '@/lib/eskolare-seguranca'
import { exigirComercial, linkCadastro, registrar } from '@/lib/cpp-servidor'
import { RESPONSAVEIS, emailValido, limpa, normEmail, type Papel } from '@/lib/cpp'

export interface Res { ok: boolean; error?: string; id?: string; link?: string; pin?: string; importadas?: number; avisos?: string[] }
const NEGADO: Res = { ok: false, error: 'Sessão expirada ou sem permissão. Entre novamente.' }
const LISTA = '/contratos/plataforma-educacional'

export async function criarCadastro(escolaId: string): Promise<Res> {
  const u = await exigirComercial(); if (!u) return NEGADO
  if (!escolaId) return { ok: false, error: 'Escolha a escola.' }
  const admin = createAdminClient()
  // Parceira do quadro que ainda não existe no CRM ("nova:<id do quadro>"): cria a escola no CRM e liga ao quadro.
  if (escolaId.startsWith('nova:')) {
    const rid = escolaId.slice(5)
    const { data: rj } = await admin.from('contratos_reajustes').select('id, escola, escola_id').eq('id', rid).maybeSingle()
    if (!rj) return { ok: false, error: 'Escola parceira não encontrada no quadro.' }
    if (rj.escola_id) { escolaId = rj.escola_id } else {
      const { data: nova, error: eN } = await admin.from('escolas').insert({ nome: limpa(rj.escola, 160), created_by: u.user.id }).select('id').single()
      if (eN || !nova) return { ok: false, error: `Não foi possível criar a escola no CRM: ${eN?.message}` }
      await admin.from('contratos_reajustes').update({ escola_id: nova.id }).eq('id', rid)
      escolaId = nova.id
    }
  }
  const { data: ex } = await admin.from('cpp_cadastros').select('id').eq('escola_id', escolaId).maybeSingle()
  if (ex) return { ok: false, error: 'Esta escola já tem um cadastro.', id: ex.id }
  const { data, error } = await admin.from('cpp_cadastros').insert({ escola_id: escolaId, created_by: u.user.id }).select('id').single()
  if (error || !data) return { ok: false, error: `Não foi possível criar: ${error?.message}` }
  await registrar(admin, data.id, 'criado', 'comercial')
  revalidatePath(LISTA)
  return { ok: true, id: data.id }
}

function lerPapel(t: string): Papel | null {
  const s = t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  if (/gestor|equipe|diret|coorden/.test(s)) return 'gestor'
  if (/prof/.test(s)) return 'professor'
  return null
}

// Cola a lista de quem já está cadastrado na plataforma: uma pessoa por linha, "nome;e-mail;nível" (tab, ; ou ,).
export async function importarExistentes(cadastroId: string, texto: string): Promise<Res> {
  const u = await exigirComercial(); if (!u) return NEGADO
  const admin = createAdminClient()
  const { data: c } = await admin.from('cpp_cadastros').select('id, status').eq('id', cadastroId).maybeSingle()
  if (!c) return { ok: false, error: 'Cadastro não encontrado.' }
  if (['respondido', 'aplicado'].includes(c.status)) return { ok: false, error: 'A escola já respondeu. Reabra o cadastro antes de mudar a lista.' }
  const { data: atuais } = await admin.from('cpp_pessoas').select('email').eq('cadastro_id', cadastroId)
  const jaTem = new Set((atuais ?? []).map(p => normEmail(p.email)))
  const avisos: string[] = [], linhas: Record<string, unknown>[] = []
  for (const [i, bruta] of texto.split(/\r?\n/).entries()) {
    const l = bruta.trim(); if (!l) continue
    const sep = l.includes('\t') ? '\t' : l.includes(';') ? ';' : ','
    const [nome, email, papel] = l.split(sep).map(x => x.trim().replace(/^"|"$/g, ''))
    if (i === 0 && /e-?mail/i.test(email ?? '') && !emailValido(email ?? '')) continue   // cabeçalho
    if (!nome || !emailValido(email ?? '')) { avisos.push(`Linha ${i + 1} ignorada (precisa de nome e e-mail válido).`); continue }
    const e = normEmail(email)
    if (jaTem.has(e)) { avisos.push(`${e} já está na lista.`); continue }
    jaTem.add(e)
    linhas.push({ cadastro_id: cadastroId, origem: 'existente', nome: limpa(nome), email: e, papel_atual: lerPapel(papel ?? '') ?? 'professor' })
  }
  if (linhas.length) {
    const { error } = await admin.from('cpp_pessoas').insert(linhas)
    if (error) return { ok: false, error: error.message }
    await registrar(admin, cadastroId, 'lista_importada', 'comercial', { pessoas: linhas.length })
  }
  revalidatePath(`${LISTA}/${cadastroId}`)
  return { ok: true, importadas: linhas.length, avisos }
}

export async function apagarPessoa(cadastroId: string, pessoaId: string): Promise<Res> {
  const u = await exigirComercial(); if (!u) return NEGADO
  const admin = createAdminClient()
  const { data: c } = await admin.from('cpp_cadastros').select('status').eq('id', cadastroId).maybeSingle()
  if (!c || ['respondido', 'aplicado'].includes(c.status)) return { ok: false, error: 'Reabra o cadastro antes de apagar pessoas.' }
  await admin.from('cpp_pessoas').delete().eq('id', pessoaId).eq('cadastro_id', cadastroId)
  revalidatePath(`${LISTA}/${cadastroId}`)
  return { ok: true }
}

// Gera (ou renova) o acesso. O PIN só aparece aqui, uma vez.
export async function gerarAcesso(id: string, novoLink = false, responsavel = ''): Promise<Res> {
  const u = await exigirComercial(); if (!u) return NEGADO
  if (!(RESPONSAVEIS as readonly string[]).includes(responsavel)) return { ok: false, error: 'Escolha quem está enviando (Emanuel, Renato, Raissa ou Jesse).' }
  const admin = createAdminClient()
  const { data: c } = await admin.from('cpp_cadastros').select('*').eq('id', id).maybeSingle()
  if (!c) return { ok: false, error: 'Cadastro não encontrado.' }
  if (['respondido', 'aplicado'].includes(c.status)) return { ok: false, error: 'A escola já respondeu: reabra antes de gerar novo acesso.' }
  const { count } = await admin.from('cpp_pessoas').select('id', { count: 'exact', head: true }).eq('cadastro_id', id).eq('origem', 'existente')
  const token = novoLink || !c.token || c.link_revogado ? gerarToken() : c.token
  const pin = gerarPin()
  const upd: Record<string, unknown> = { responsavel, enviado_por_id: u.user.id, token, pin_hash: hashPin(pin), tentativas: 0, bloqueado_ate: null, link_revogado: false, sessao_hash: null, sessao_expira: null }
  if (c.status === 'rascunho') { upd.status = 'enviado'; upd.enviado_em = new Date().toISOString() }
  const { error } = await admin.from('cpp_cadastros').update(upd).eq('id', id)
  if (error) return { ok: false, error: error.message }
  await registrar(admin, id, 'acesso_gerado', 'comercial', { novoLink, existentes: count ?? 0, responsavel })
  revalidatePath(`${LISTA}/${id}`); revalidatePath(LISTA)
  return { ok: true, link: linkCadastro(token), pin }
}

export async function revogarAcesso(id: string): Promise<Res> {
  const u = await exigirComercial(); if (!u) return NEGADO
  const admin = createAdminClient()
  const { error } = await admin.from('cpp_cadastros').update({ link_revogado: true, sessao_hash: null, sessao_expira: null }).eq('id', id)
  if (error) return { ok: false, error: error.message }
  await registrar(admin, id, 'revogado', 'comercial')
  revalidatePath(`${LISTA}/${id}`)
  return { ok: true }
}

async function mudar(id: string, para: 'aplicado' | 'em_preenchimento', de: string[], tipo: string): Promise<Res> {
  const u = await exigirComercial(); if (!u) return NEGADO
  const admin = createAdminClient()
  const { data: c } = await admin.from('cpp_cadastros').select('status').eq('id', id).maybeSingle()
  if (!c || !de.includes(c.status)) return { ok: false, error: 'Esta ação não está disponível no status atual.' }
  const upd: Record<string, unknown> = { status: para }
  if (para === 'aplicado') { upd.aplicado_em = new Date().toISOString(); upd.aplicado_por_id = u.user.id }
  else { upd.respondido_em = null; upd.aplicado_em = null }
  const { error } = await admin.from('cpp_cadastros').update(upd).eq('id', id)
  if (error) return { ok: false, error: error.message }
  await registrar(admin, id, tipo, 'comercial')
  revalidatePath(`${LISTA}/${id}`); revalidatePath(LISTA)
  return { ok: true }
}
export async function marcarAplicado(id: string): Promise<Res> { return mudar(id, 'aplicado', ['respondido'], 'aplicado') }
export async function reabrirCadastro(id: string): Promise<Res> { return mudar(id, 'em_preenchimento', ['respondido', 'aplicado'], 'reaberto') }

export async function salvarObs(id: string, obs: string): Promise<Res> {
  const u = await exigirComercial(); if (!u) return NEGADO
  const { error } = await createAdminClient().from('cpp_cadastros').update({ obs_comercial: limpa(obs, 2000) || null }).eq('id', id)
  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function excluirCadastro(id: string): Promise<Res> {
  const u = await exigirComercial(); if (!u) return NEGADO
  if (u.role !== 'gerente' && u.role !== 'supervisor') return { ok: false, error: 'Só gerente ou supervisor pode excluir.' }
  const { error } = await createAdminClient().from('cpp_cadastros').delete().eq('id', id)
  if (error) return { ok: false, error: error.message }
  revalidatePath(LISTA)
  return { ok: true }
}
