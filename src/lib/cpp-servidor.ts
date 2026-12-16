// Apoio do servidor para "Cadastro Plataforma Educacional": link, evento e sessão da escola (cookie + hash no banco).
import { cookies } from 'next/headers'
import { createAdminClient } from '@/lib/supabase/admin'
import { SITE_URL, exigirComercial } from '@/lib/eskolare-servidor'
import { hashSessao, tokenPlausivel } from '@/lib/eskolare-seguranca'
import type { Pessoa, SeriesAlunos } from '@/lib/cpp'

export type Admin = ReturnType<typeof createAdminClient>
export { exigirComercial }

export const linkCadastro = (token: string) => `${SITE_URL}/formulario-cadastros/${token}`
export const PATH_COOKIE = '/formulario-cadastros'
export const nomeCookie = (token: string) => `cpp_${token.slice(0, 16)}`
// A escola pode voltar e corrigir a qualquer momento, sempre, com o mesmo link e PIN (várias pessoas da escola podem complementar).
export const editavelPelaEscola = (_s: string) => true

export async function registrar(admin: Admin, cadastroId: string, tipo: string, autor: 'comercial' | 'escola' | 'sistema', detalhe: Record<string, unknown> = {}) {
  await admin.from('cpp_eventos').insert({ cadastro_id: cadastroId, tipo, autor, detalhe })
}

export async function cadastroDaSessao(admin: Admin, token: string) {
  if (!tokenPlausivel(token)) return null
  const { data: c } = await admin.from('cpp_cadastros').select('*').eq('token', token).maybeSingle()
  if (!c || c.link_revogado) return null
  const cookie = (await cookies()).get(nomeCookie(token))?.value
  if (!cookie || !c.sessao_hash || !c.sessao_expira) return null
  if (hashSessao(cookie) !== c.sessao_hash) return null
  if (new Date(c.sessao_expira).getTime() < Date.now()) return null
  return c
}

// Sempre que a escola entra, pede o PIN: a sessão vale só enquanto o navegador estiver aberto e expira após 30 min sem atividade (cada salvamento renova).
export const SESSAO_MINUTOS = 30
export const novaExpiracao = () => new Date(Date.now() + SESSAO_MINUTOS * 60_000).toISOString()

export interface CadastroPublico {
  escolaNome: string
  status: string
  somenteLeitura: boolean
  respondenteNome: string
  respondenteCargo: string
  series: SeriesAlunos
  pessoas: Pessoa[]
}

export async function montarPublico(admin: Admin, c: { id: string; escola_id: string; status: string; respondente_nome: string | null; respondente_cargo: string | null; series_alunos?: SeriesAlunos | null }): Promise<CadastroPublico> {
  const { data: e } = await admin.from('escolas').select('nome').eq('id', c.escola_id).maybeSingle()
  const { data: ps } = await admin.from('cpp_pessoas').select('*').eq('cadastro_id', c.id).order('origem').order('nome')
  return {
    escolaNome: e?.nome ?? 'sua escola', status: c.status, somenteLeitura: !editavelPelaEscola(c.status),
    respondenteNome: c.respondente_nome ?? '', respondenteCargo: c.respondente_cargo ?? '',
    series: c.series_alunos ?? {},
    pessoas: (ps ?? []) as Pessoa[],
  }
}
