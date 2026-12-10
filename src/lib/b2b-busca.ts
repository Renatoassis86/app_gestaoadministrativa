// Busca de dados já existentes na plataforma para as escolas B2B. Funções puras (sem banco): casamento de nomes e tradução de campos.
import { soDigitos } from './eskolare-validacao.ts'

const SEM_VALOR = new Set(['escola', 'colegio', 'instituto', 'educacional', 'educacao', 'cristao', 'crista', 'classica', 'classico', 'classical', 'christian', 'school', 'scholl', 'center', 'centro', 'complexo', 'reverendo', 'de', 'da', 'do', 'dos', 'das', 'e', 'ltda', 'eireli', 'me', 'the'])

export const normalizar = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
export const tokensDistintivos = (s: unknown) => normalizar(s).split(' ').filter(t => t && !SEM_VALOR.has(t))

/** Dois nomes "casam" quando os termos distintivos de um estão todos no outro (ex.: "Logos" e "Logos Escola Cristã Clássica (Indaiatuba)"). */
export function nomesCasam(a: unknown, b: unknown): boolean {
  const ta = tokensDistintivos(a), tb = tokensDistintivos(b)
  if (!ta.length || !tb.length) return false
  const [menor, maior] = ta.length <= tb.length ? [ta, tb] : [tb, ta]
  return menor.every(t => maior.includes(t))
}

export interface EscolaCand { id: string; nome?: string | null; razao_social?: string | null; nome_fantasia?: string | null; cnpj?: string | null }

/** Acha a escola do CRM de uma escola B2B: primeiro pelo CNPJ, depois pelo nome (só aceita se houver um único candidato). */
export function acharEscola(b2b: { escola: string; cnpj?: string | null; razao_social?: string | null }, escolas: EscolaCand[]): { id: string | null; como: string; ambigua?: string[] } {
  const dig = soDigitos(b2b.cnpj ?? '')
  if (dig.length === 14) {
    const porCnpj = escolas.filter(e => soDigitos(e.cnpj ?? '') === dig)
    if (porCnpj.length === 1) return { id: porCnpj[0].id, como: 'CNPJ' }
  }
  const cands = escolas.filter(e => [e.nome, e.razao_social, e.nome_fantasia].some(n => nomesCasam(b2b.escola, n)))
  if (cands.length === 1) return { id: cands[0].id, como: `nome (“${cands[0].nome}”)` }
  if (cands.length > 1) return { id: null, como: 'ambígua', ambigua: cands.map(c => c.nome ?? c.id) }
  return { id: null, como: 'não encontrada' }
}

const dividirRuaNumero = (t: string): { rua: string; numero: string | null } => {
  const m = t.match(/^(.*?)[,\s]+(\d+[A-Za-z]?|s\/n)\s*$/i)
  return m ? { rua: m[1].replace(/[,\s]+$/, ''), numero: m[2] } : { rua: t, numero: null }
}

/** Traduz o "pré-preenchimento" do Cadastro Eskolare (chaves da ficha) para os campos da ficha B2B. */
export function traduzirParaB2B(v: Record<string, string>, fontes: Record<string, string>): { campo: string; valor: string; fonte: string }[] {
  const out: { campo: string; valor: string; fonte: string }[] = []
  const add = (campo: string, valor: string | undefined, fonte?: string) => { if (valor && String(valor).trim()) out.push({ campo, valor: String(valor).trim(), fonte: fonte ?? 'plataforma' }) }
  const f = (k: string) => fontes[k]
  add('cnpj', v.cnpj, f('cnpj')); add('razao_social', v.razao_social, f('razao_social')); add('nome_plataforma', v.nome_loja, f('nome_loja'))
  add('cep', v.cep, f('cep'))
  if (v.rua_numero) { const r = dividirRuaNumero(v.rua_numero); add('rua', r.rua, f('rua_numero')); add('numero_end', r.numero ?? undefined, f('rua_numero')) }
  add('bairro', v.bairro, f('bairro')); add('complemento', v.complemento, f('complemento'))
  if (v.cidade_uf) { const [c, u] = v.cidade_uf.split('/').map(s => s.trim()); add('cidade', c, f('cidade_uf')); add('uf', u, f('cidade_uf')) }
  // contato de acesso ao portal: administrador da loja, senão o responsável pela parceria
  add('portal_nome', v.adm_nome || v.parc_nome, f(v.adm_nome ? 'adm_nome' : 'parc_nome'))
  add('portal_cargo', v.parc_cargo, f('parc_cargo'))
  add('portal_email', v.adm_email || v.parc_email, f(v.adm_email ? 'adm_email' : 'parc_email'))
  add('portal_telefone', v.parc_whatsapp, f('parc_whatsapp'))
  add('fin_nome', v.fin_nome, f('fin_nome')); add('fin_email', v.fin_email, f('fin_email')); add('fin_telefone', v.fin_whatsapp, f('fin_whatsapp'))
  add('rec_nome', v.ent_nome, f('ent_nome')); add('rec_telefone', v.ent_whatsapp, f('ent_whatsapp'))
  add('legal_nome', v.parc_nome, f('parc_nome')); add('legal_email', v.parc_email, f('parc_email'))
  return out
}
