'use server'

import { cookies } from 'next/headers'
import { createAdminClient } from '@/lib/supabase/admin'
import { BLOQUEIO_MINUTOS, MAX_TENTATIVAS, SESSAO_HORAS, hashSessao, novaSessao, tokenPlausivel, verificarPin } from '@/lib/eskolare-seguranca'
import { PATH_COOKIE, cadastroDaSessao, editavelPelaEscola, montarPublico, nomeCookie, novaExpiracao, registrar, type CadastroPublico } from '@/lib/cpp-servidor'
import { CURRICULOS, emailValido, limpa, normEmail, novaVazia, pendenciasEnvio, type Pessoa } from '@/lib/cpp'

export interface PubRes { ok: boolean; error?: string; sessaoExpirada?: boolean; dados?: CadastroPublico }

const INVALIDO = 'Link inválido ou desativado. Peça um novo link ao seu contato na Cidade Viva Education.'
const EXPIRADA = 'Sua sessão expirou. Entre novamente com o PIN.'
const LEITURA = 'Este cadastro já foi aplicado na plataforma e não pode mais ser alterado por aqui. Fale com a Cidade Viva Education.'

export async function entrarComPin(token: string, pin: string): Promise<PubRes> {
  if (!tokenPlausivel(token)) return { ok: false, error: INVALIDO }
  const admin = createAdminClient()
  const { data: c } = await admin.from('cpp_cadastros').select('*').eq('token', token).maybeSingle()
  if (!c || c.link_revogado || !c.pin_hash) return { ok: false, error: INVALIDO }
  if (c.bloqueado_ate && new Date(c.bloqueado_ate).getTime() > Date.now()) {
    const min = Math.ceil((new Date(c.bloqueado_ate).getTime() - Date.now()) / 60000)
    return { ok: false, error: `Muitas tentativas. Tente novamente em ${min} minuto(s).` }
  }
  if (!verificarPin(String(pin).trim(), c.pin_hash)) {
    const tentativas = (c.tentativas ?? 0) + 1
    if (tentativas >= MAX_TENTATIVAS) {
      await admin.from('cpp_cadastros').update({ tentativas: 0, bloqueado_ate: new Date(Date.now() + BLOQUEIO_MINUTOS * 60000).toISOString() }).eq('id', c.id)
      await registrar(admin, c.id, 'bloqueado', 'escola', { minutos: BLOQUEIO_MINUTOS })
      return { ok: false, error: `PIN incorreto. Acesso bloqueado por ${BLOQUEIO_MINUTOS} minutos.` }
    }
    await admin.from('cpp_cadastros').update({ tentativas }).eq('id', c.id)
    await registrar(admin, c.id, 'pin_errado', 'escola', { tentativas })
    return { ok: false, error: `PIN incorreto. Restam ${MAX_TENTATIVAS - tentativas} tentativa(s).` }
  }
  const sessao = novaSessao()
  await admin.from('cpp_cadastros').update({ tentativas: 0, bloqueado_ate: null, sessao_hash: hashSessao(sessao), sessao_expira: novaExpiracao(), ultimo_acesso_em: new Date().toISOString() }).eq('id', c.id)
  ;(await cookies()).set(nomeCookie(token), sessao, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: PATH_COOKIE, maxAge: SESSAO_HORAS * 3600,
  })
  await registrar(admin, c.id, 'aberto', 'escola')
  return { ok: true }
}

async function atual(token: string) {
  const admin = createAdminClient()
  const c = await cadastroDaSessao(admin, token)
  return { admin, c }
}

async function tocar(admin: ReturnType<typeof createAdminClient>, c: { id: string; status: string }, extra: Record<string, unknown> = {}) {
  const upd: Record<string, unknown> = { ultimo_acesso_em: new Date().toISOString(), sessao_expira: novaExpiracao(), ...extra }
  if (['enviado', 'respondido'].includes(c.status)) { upd.status = 'em_preenchimento'; upd.respondido_em = null }   // voltou a editar: precisa enviar de novo
  await admin.from('cpp_cadastros').update(upd).eq('id', c.id)
}

async function devolver(admin: ReturnType<typeof createAdminClient>, id: string): Promise<PubRes> {
  const { data: c } = await admin.from('cpp_cadastros').select('*').eq('id', id).maybeSingle()
  return { ok: true, dados: await montarPublico(admin, c) }
}

// Cria uma linha em branco; a escola preenche e cada campo é salvo na hora.
export async function novaLinha(token: string): Promise<PubRes & { id?: string }> {
  const { admin, c } = await atual(token)
  if (!c) return { ok: false, sessaoExpirada: true, error: EXPIRADA }
  if (!editavelPelaEscola(c.status)) return { ok: false, error: LEITURA }
  const { count } = await admin.from('cpp_pessoas').select('id', { count: 'exact', head: true }).eq('cadastro_id', c.id)
  if ((count ?? 0) >= 300) return { ok: false, error: 'Limite de pessoas atingido. Fale com a Cidade Viva Education.' }
  const { data, error } = await admin.from('cpp_pessoas').insert({ cadastro_id: c.id, origem: 'nova' }).select('id').single()
  if (error || !data) return { ok: false, error: 'Não foi possível criar a linha. Tente novamente.' }
  await tocar(admin, c)
  return { ...(await devolver(admin, c.id)), id: data.id }
}

export interface PatchPessoa { nome?: string; email?: string; papel_novo?: string; cargo?: string; serie_turma?: string; curriculos?: string[]; situacao?: 'continua' | 'saiu'; email_novo?: string }

// Autossalvamento: grava só o que mudou. Campos opcionais podem ficar vazios; e-mail, se preenchido, precisa ser válido e único.
export async function salvarPessoa(token: string, pessoaId: string, patch: PatchPessoa): Promise<PubRes> {
  const { admin, c } = await atual(token)
  if (!c) return { ok: false, sessaoExpirada: true, error: EXPIRADA }
  if (!editavelPelaEscola(c.status)) return { ok: false, error: LEITURA }
  const { data: p } = await admin.from('cpp_pessoas').select('*').eq('id', pessoaId).eq('cadastro_id', c.id).maybeSingle()
  if (!p) return { ok: false, error: 'Pessoa não encontrada.' }
  const upd: Record<string, unknown> = {}
  let aviso = ''
  const outros = async () => (await admin.from('cpp_pessoas').select('id, email, email_novo').eq('cadastro_id', c.id).neq('id', p.id)).data ?? []
  const emUso = (lista: { email: string; email_novo: string | null }[], e: string) => lista.some(x => normEmail(x.email) === e || (x.email_novo && normEmail(x.email_novo) === e))
  if (p.origem === 'nova') {
    if (patch.email !== undefined) {
      const e = normEmail(patch.email)
      if (!e) upd.email = ''
      else if (!emailValido(e)) aviso = 'Esse e-mail não parece válido. Confira e corrija.'
      else if (emUso(await outros(), e)) aviso = 'Este e-mail já está na lista. Cada pessoa precisa de um e-mail só dela.'
      else upd.email = e
    }
    if (patch.nome !== undefined) upd.nome = limpa(patch.nome, 120)
    if (patch.papel_novo !== undefined) upd.papel_novo = patch.papel_novo === 'gestor' || patch.papel_novo === 'professor' ? patch.papel_novo : null
  } else {
    // Quem já está cadastrado: a escola edita a própria linha. O sistema deduz a ação (sai, troca de e-mail, muda de acesso).
    let emailNovo: string | null = p.email_novo
    let papelNovo: string | null = p.papel_novo
    if (patch.email_novo !== undefined) {
      const e = normEmail(patch.email_novo)
      if (!e || e === normEmail(p.email)) emailNovo = null
      else if (!emailValido(e)) aviso = 'Esse e-mail não parece válido. Confira e corrija.'
      else if (emUso(await outros(), e)) aviso = 'Este e-mail já está na lista. Cada pessoa precisa de um e-mail só dela.'
      else emailNovo = e
    }
    if (patch.papel_novo !== undefined) papelNovo = (patch.papel_novo === 'gestor' || patch.papel_novo === 'professor') && patch.papel_novo !== p.papel_atual ? patch.papel_novo : null
    const sai = patch.situacao !== undefined ? patch.situacao === 'saiu' : p.decisao === 'desligar'
    upd.email_novo = emailNovo; upd.papel_novo = papelNovo
    upd.decisao = sai ? 'desligar' : emailNovo ? 'trocar_email' : papelNovo ? 'mudar_papel' : 'manter'
  }
  if (patch.cargo !== undefined) upd.cargo = limpa(patch.cargo, 80) || null
  if (patch.serie_turma !== undefined) upd.serie_turma = limpa(patch.serie_turma, 80) || null
  if (patch.curriculos !== undefined) upd.curriculos = patch.curriculos.filter(x => CURRICULOS.includes(x)).join(', ') || null
  if (Object.keys(upd).length) {
    const { error } = await admin.from('cpp_pessoas').update(upd).eq('id', p.id)
    if (error) return { ok: false, error: 'Não foi possível salvar. Tente novamente.' }
    await tocar(admin, c)
  }
  if (aviso) return { ...(await devolver(admin, c.id)), ok: false, error: aviso }
  return devolver(admin, c.id)
}

export async function removerPessoaNova(token: string, pessoaId: string): Promise<PubRes> {
  const { admin, c } = await atual(token)
  if (!c) return { ok: false, sessaoExpirada: true, error: EXPIRADA }
  if (!editavelPelaEscola(c.status)) return { ok: false, error: LEITURA }
  await admin.from('cpp_pessoas').delete().eq('id', pessoaId).eq('cadastro_id', c.id).eq('origem', 'nova')
  await tocar(admin, c)
  await registrar(admin, c.id, 'pessoa_removida', 'escola')
  return devolver(admin, c.id)
}

export async function salvarRespondente(token: string, nome: string, cargo: string): Promise<PubRes> {
  const { admin, c } = await atual(token)
  if (!c) return { ok: false, sessaoExpirada: true, error: EXPIRADA }
  if (!editavelPelaEscola(c.status)) return { ok: false, error: LEITURA }
  await tocar(admin, c, { respondente_nome: limpa(nome, 120) || null, respondente_cargo: limpa(cargo, 80) || null })
  return { ok: true }
}

export async function enviarCadastro(token: string): Promise<PubRes> {
  const { admin, c } = await atual(token)
  if (!c) return { ok: false, sessaoExpirada: true, error: EXPIRADA }
  if (c.status === 'respondido') return devolver(admin, c.id)
  if (!editavelPelaEscola(c.status)) return { ok: true }
  const { data: ps } = await admin.from('cpp_pessoas').select('*').eq('cadastro_id', c.id)
  const vazias = ((ps ?? []) as Pessoa[]).filter(novaVazia).map(p => p.id)
  if (vazias.length) await admin.from('cpp_pessoas').delete().in('id', vazias)
  const falta = pendenciasEnvio(((ps ?? []) as Pessoa[]).filter(p => !vazias.includes(p.id)))
  if (falta.length) return { ok: false, error: falta.join(' ') }
  const { data: ok } = await admin.from('cpp_cadastros')
    .update({ status: 'respondido', respondido_em: new Date().toISOString() }).eq('id', c.id).in('status', ['rascunho', 'enviado', 'em_preenchimento']).select('id')
  if (ok?.length) await registrar(admin, c.id, 'respondido', 'escola')
  return devolver(admin, c.id)
}

export async function sairDoCadastro(token: string) {
  ;(await cookies()).delete({ name: nomeCookie(token), path: PATH_COOKIE })
}
