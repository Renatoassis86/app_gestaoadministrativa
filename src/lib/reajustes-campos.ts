// Modelo e contas dos Reajustes 2027. Sem 'use server': é usado pelo cliente, pelas páginas e pela exportação.
// Os dados vivem em tabelas por tema (ver supabase/add_reajustes_normalizado.sql); aqui só se montam e se calculam.

export type Serie = 'inf2' | 'inf3' | 'inf4' | 'inf5' | '1ano' | '2ano' | '3ano' | '4ano' | '5ano'
export type TipoKit = 'completo' | 'incompleto' | 'ingles'

export const SERIES: { id: Serie; curto: string; longo: string; infantil: boolean }[] = [
  { id: 'inf2', curto: 'Inf. 2', longo: 'Infantil 2', infantil: true },
  { id: 'inf3', curto: 'Inf. 3', longo: 'Infantil 3', infantil: true },
  { id: 'inf4', curto: 'Inf. 4', longo: 'Infantil 4', infantil: true },
  { id: 'inf5', curto: 'Inf. 5', longo: 'Infantil 5', infantil: true },
  { id: '1ano', curto: '1º ano', longo: '1º ano', infantil: false },
  { id: '2ano', curto: '2º ano', longo: '2º ano', infantil: false },
  { id: '3ano', curto: '3º ano', longo: '3º ano', infantil: false },
  { id: '4ano', curto: '4º ano', longo: '4º ano', infantil: false },
  { id: '5ano', curto: '5º ano', longo: '5º ano', infantil: false },
]
export const TIPOS_KIT: { id: TipoKit; rotulo: string }[] = [
  { id: 'completo', rotulo: 'Kit completo' },
  { id: 'incompleto', rotulo: 'Kit incompleto' },
  { id: 'ingles', rotulo: 'Só Inglês' },
]
export const SERIE_IDS = SERIES.map(s => s.id) as string[]
export const TIPO_IDS = TIPOS_KIT.map(t => t.id) as string[]

export interface PrecoCel { valor: number | null; na: boolean }
export interface LinhaReajuste {
  id: string; ordem: number; escola: string; categoria: string | null; modelo: string | null; escola_id: string | null; observacoes: string | null
  extras: Record<string, string>                                   // colunas criadas pelo usuário
  alunos: Partial<Record<Serie, number>>
  precos: Record<string, PrecoCel>                                 // chave `${tipo}_${serie}`
  pagamento: { parcelamento: string | null; num_parcelas: number | null; primeira_parcela: string | null; primeira_parcela_obs: string | null; vencimento: string | null; valor_parcela: number | null; valor_contrato: number | null }
  aditivo: { email: string | null; enviado: boolean | null; data_envio: string | null }
}
export const chavePreco = (t: TipoKit, s: Serie) => `${t}_${s}`

/** "R$ 1.044,40" -> 1044.4. Texto sem número ("-", "Eskolare", vazio) -> null. */
export function brl(v: string | null | undefined): number | null {
  if (!v) return null
  const m = /(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?/.exec(String(v))
  if (!m) return null
  const n = Number(m[1].replace(/\./g, '') + '.' + (m[2] ?? '0'))
  return Number.isFinite(n) ? n : null
}
export const fmtBRL = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\s/g, ' ')

/** Normaliza o que a pessoa digitou ("1044,4", "R$1.044,40") para "R$ 1.044,40". Se não for número, devolve como veio ("-"). */
export function normalizarPreco(v: string): string {
  const t = v.trim()
  if (!t || t === '-') return t
  const n = brl(t)
  return n == null ? t : fmtBRL(n)
}

export const alunos = (l: LinhaReajuste, s: Serie): number | null => l.alunos[s] ?? null
export const totalAlunos = (l: LinhaReajuste, so?: 'inf' | 'fund') =>
  SERIES.filter(s => !so || (so === 'inf') === s.infantil).reduce((t, s) => t + (alunos(l, s.id) ?? 0), 0)

export const preco = (l: LinhaReajuste, t: TipoKit, s: Serie): number | null => {
  const p = l.precos[chavePreco(t, s)]
  return p && !p.na ? p.valor : null
}
/** Texto do preço na tela: "R$ 1.044,40", "-" (não se aplica) ou vazio. */
export function precoTexto(l: LinhaReajuste, t: TipoKit, s: Serie): string {
  const p = l.precos[chavePreco(t, s)]
  if (!p) return ''
  if (p.na) return '-'
  return p.valor == null ? '' : fmtBRL(p.valor)
}

/** Valor estimado do contrato: alunos × preço do kit completo, série a série. `semPreco` lista as séries com aluno e sem preço. */
export function valorEstimado(l: LinhaReajuste): { total: number; semPreco: Serie[] } {
  let total = 0; const semPreco: Serie[] = []
  for (const s of SERIES) {
    const q = alunos(l, s.id) ?? 0
    if (q <= 0) continue
    const p = l.precos[chavePreco('completo', s.id)]
    if (p?.na) continue                                  // não compra essa série
    if (p?.valor == null) semPreco.push(s.id); else total += q * p.valor
  }
  return { total, semPreco }
}

export type Secao = 'escola' | 'alunos' | 'precos' | 'pagamento' | 'aditivo'
const cheio = (v: unknown) => v != null && String(v).trim() !== ''

/** O que falta preencher em cada parte, para a escola. */
export function pendencias(l: LinhaReajuste): Secao[] {
  const f: Secao[] = []
  if (!cheio(l.categoria) || !cheio(l.modelo)) f.push('escola')
  if (totalAlunos(l) <= 0) f.push('alunos')
  if (totalAlunos(l) <= 0 || valorEstimado(l).semPreco.length > 0) f.push('precos')
  const eskolare = l.modelo === 'Eskolare'
  if (!cheio(l.pagamento.parcelamento) || (!eskolare && !cheio(l.pagamento.primeira_parcela) && !cheio(l.pagamento.primeira_parcela_obs))) f.push('pagamento')
  if (!eskolare && (!cheio(l.aditivo.email) || l.aditivo.enviado == null)) f.push('aditivo')
  return f
}
export const ROTULO_SECAO: Record<Secao, string> = { escola: 'Escola', alunos: 'Alunos', precos: 'Preços', pagamento: 'Pagamento', aditivo: 'Aditivo' }
