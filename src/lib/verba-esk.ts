// Financeiro · Verba: retratos dos indicadores financeiros (Eskolare ou relatório importado) e série histórica.
// Formato longo: uma linha = quadro + chave (mês, escola ou '-') + métrica + valor, numa data de coleta.

export type Escopo = 'geral' | 'b2b' | 'b2c'
export type Retrato = { coletado_em: string; origem: string; escopo: string; quadro: string; chave: string; metrica: string; valor: number }
export type LinhaVerba = { quadro: string; chave: string; metrica: string; valor: number; escopo?: Escopo; coletado_em?: string }
export type PayloadVerba = { origem: 'tela' | 'importacao'; escopo: Escopo; linhas: LinhaVerba[] }

/** Quadros conhecidos, na ordem da tela. Quadros novos vindos de importação aparecem depois. */
export const QUADROS = [
  'Saldo', 'Saldo a receber', 'Comissões', 'Fluxo de caixa', 'Pagamentos aprovados',
  'Geral', 'Vendas por mês', 'Pagamentos por meio', 'Pagamentos por parcelas', 'Pagamentos por bandeira', 'Aprovação de pagamentos', 'Conversão por escola',
  'Inadimplência B2B', 'Risco de inadimplência B2B', 'Acordos de vendas', 'Acordos por escola', 'Acordos por série', 'Acordos por produto', 'Reembolsos e contestações',
  'Carrinhos abandonados', 'Carrinhos por situação', 'Informe anual', 'Aprovações de comissionamento', 'Avaliações', 'Avaliações por escola', 'Suporte (Eskolare Desk)',
] as const

const ESCOPOS: Escopo[] = ['geral', 'b2b', 'b2c']

export function validarPayloadVerba(corpo: unknown): { erro: string } | { payload: PayloadVerba } {
  const c = corpo as Partial<PayloadVerba> | null
  if (!c || typeof c !== 'object') return { erro: 'Corpo inválido' }
  if (c.origem !== 'tela' && c.origem !== 'importacao') return { erro: 'origem deve ser "tela" ou "importacao"' }
  const escopo = c.escopo ?? 'geral'
  if (!ESCOPOS.includes(escopo)) return { erro: 'escopo inválido' }
  if (!Array.isArray(c.linhas) || c.linhas.length === 0) return { erro: 'linhas vazio' }
  if (c.linhas.length > 5000) return { erro: 'linhas demais (máx. 5000)' }
  for (const [i, l] of c.linhas.entries()) {
    const n = i + 1
    if (!l || typeof l.quadro !== 'string' || !l.quadro.trim() || l.quadro.length > 80) return { erro: `quadro inválido na linha ${n}` }
    if (typeof l.metrica !== 'string' || !l.metrica.trim() || l.metrica.length > 80) return { erro: `métrica inválida na linha ${n}` }
    if (typeof l.chave !== 'string' || !l.chave.trim() || l.chave.length > 160) return { erro: `chave inválida na linha ${n}` }
    if (typeof l.valor !== 'number' || !Number.isFinite(l.valor) || Math.abs(l.valor) > 1e12) return { erro: `valor inválido na linha ${n}` }
    if (l.escopo !== undefined && !ESCOPOS.includes(l.escopo)) return { erro: `escopo inválido na linha ${n}` }
    if (l.coletado_em !== undefined && (typeof l.coletado_em !== 'string' || Number.isNaN(Date.parse(l.coletado_em)))) return { erro: `data inválida na linha ${n}` }
  }
  return { payload: { origem: c.origem, escopo, linhas: c.linhas } }
}

// ── Importação de relatório (CSV ou Excel já lido em linhas) ─────────────────

/** Aceita 1234.56, "1.234,56" e "R$ 1.234,56". Devolve null se não for número. */
export function lerNumeroBR(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v !== 'string') return null
  let s = v.replace(/R\$/gi, '').replace(/%/g, '').replace(/\s/g, '')
  if (!s) return null
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  else if ((s.match(/\./g) ?? []).length > 1) s = s.replace(/\./g, '')
  const n = Number(s)
  return /^-?\d+(\.\d+)?$/.test(s) && Number.isFinite(n) ? n : null
}

/** dd/mm/aaaa ou aaaa-mm-dd -> ISO ao meio-dia (evita virar o dia anterior por fuso). */
export function lerData(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate(), 12)).toISOString()
  if (typeof v !== 'string') return null
  const m = v.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/) ?? v.trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return null
  const [a, b, c] = m[0].includes('/') ? [m[3], m[2], m[1]] : [m[1], m[2], m[3]]
  const d = new Date(Date.UTC(Number(a), Number(b) - 1, Number(c), 12))
  return Number.isNaN(d.getTime()) || d.getUTCMonth() !== Number(b) - 1 ? null : d.toISOString()
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const CAMPOS: Record<string, string[]> = {
  quadro: ['quadro', 'indicador', 'painel', 'relatorio'],
  chave: ['chave', 'mes', 'periodo', 'escola', 'instituicao', 'linha'],
  metrica: ['metrica', 'medida', 'coluna', 'tipo'],
  valor: ['valor', 'total', 'montante'],
  data: ['data', 'data da coleta', 'data de referencia', 'coletado em'],
  escopo: ['escopo', 'canal'],
}

/** Colunas esperadas: Quadro, Chave (mês ou escola), Métrica, Valor. Opcionais: Data, Escopo. */
export function lerImportacao(linhasBrutas: Record<string, unknown>[], escopoPadrao: Escopo = 'geral'): { linhas: LinhaVerba[]; erros: string[] } {
  const linhas: LinhaVerba[] = []
  const erros: string[] = []
  linhasBrutas.forEach((bruta, i) => {
    const mapa: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(bruta)) {
      const campo = Object.keys(CAMPOS).find(c => CAMPOS[c].includes(norm(k)))
      if (campo && mapa[campo] === undefined) mapa[campo] = v
    }
    const n = i + 2 // linha na planilha (cabeçalho é a 1)
    const quadro = String(mapa.quadro ?? '').trim(), metrica = String(mapa.metrica ?? '').trim()
    const chave = String(mapa.chave ?? '').trim() || '-'
    const valor = lerNumeroBR(mapa.valor)
    if (!quadro || !metrica || valor === null) { erros.push(`Linha ${n}: precisa de Quadro, Métrica e Valor numérico`); return }
    const l: LinhaVerba = { quadro, chave, metrica, valor, escopo: escopoPadrao }
    if (mapa.escopo !== undefined && String(mapa.escopo).trim()) {
      const e = norm(String(mapa.escopo)) as Escopo
      if (!ESCOPOS.includes(e)) { erros.push(`Linha ${n}: escopo deve ser geral, b2b ou b2c`); return }
      l.escopo = e
    }
    if (mapa.data !== undefined && String(mapa.data).trim()) {
      const d = lerData(mapa.data)
      if (!d) { erros.push(`Linha ${n}: data inválida (use dd/mm/aaaa)`); return }
      l.coletado_em = d
    }
    linhas.push(l)
  })
  return { linhas, erros }
}

// ── Leitura: posição atual e série histórica ─────────────────────────────────

const chaveDe = (r: Pick<Retrato, 'quadro' | 'chave' | 'metrica' | 'escopo'>) => `${r.escopo}\u0000${r.quadro}\u0000${r.chave}\u0000${r.metrica}`

export function nomesDeQuadros(retratos: Retrato[]): string[] {
  const vistos = new Set(retratos.map(r => r.quadro))
  const conhecidos = QUADROS.filter(q => vistos.has(q))
  return [...conhecidos, ...[...vistos].filter(q => !(QUADROS as readonly string[]).includes(q)).sort()]
}

/** Valor mais recente de cada (escopo, chave, métrica) do quadro. */
export function posicaoAtual(retratos: Retrato[], quadro: string): Retrato[] {
  const ultimo = new Map<string, Retrato>()
  for (const r of retratos) {
    if (r.quadro !== quadro) continue
    const k = chaveDe(r), atual = ultimo.get(k)
    if (!atual || r.coletado_em > atual.coletado_em) ultimo.set(k, r)
  }
  return [...ultimo.values()]
}

/** Uma linha por chave e uma coluna por métrica, com o valor mais recente. Para a tela e para o Excel. */
export function tabelaAtual(retratos: Retrato[], quadro: string): { metricas: string[]; linhas: { chave: string; valores: Record<string, number> }[] } {
  const atual = posicaoAtual(retratos, quadro)
  const metricas = [...new Set(atual.map(r => r.metrica))]
  const porChave = new Map<string, Record<string, number>>()
  for (const r of atual) { const v = porChave.get(r.chave) ?? {}; v[r.metrica] = r.valor; porChave.set(r.chave, v) }
  const linhas = [...porChave.entries()].map(([chave, valores]) => ({ chave, valores })).sort((a, b) => a.chave.localeCompare(b.chave, 'pt-BR'))
  return { metricas, linhas }
}

/** Valores de uma métrica ao longo das coletas (para o gráfico). Uma coleta por dia: vale a última do dia. */
export function serieHistorica(retratos: Retrato[], quadro: string, metrica: string, chave: string): { data: string; valor: number }[] {
  const porDia = new Map<string, Retrato>()
  for (const r of retratos) {
    if (r.quadro !== quadro || r.metrica !== metrica || r.chave !== chave) continue
    const dia = r.coletado_em.slice(0, 10), atual = porDia.get(dia)
    if (!atual || r.coletado_em > atual.coletado_em) porDia.set(dia, r)
  }
  return [...porDia.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([data, r]) => ({ data, valor: r.valor }))
}

const dataBR = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

/** Excel do quadro, aba "Posição atual". */
export function linhasPosicao(retratos: Retrato[], quadro: string): Record<string, string | number>[] {
  const { metricas, linhas } = tabelaAtual(retratos, quadro)
  return linhas.map(l => ({ Item: l.chave, ...Object.fromEntries(metricas.map(m => [m, l.valores[m] ?? ''])) }))
}

/** Excel do quadro, aba "Série histórica": toda coleta guardada, uma linha por valor. */
export function linhasSerie(retratos: Retrato[], quadro: string): Record<string, string | number>[] {
  return retratos
    .filter(r => r.quadro === quadro)
    .sort((a, b) => a.coletado_em.localeCompare(b.coletado_em) || a.chave.localeCompare(b.chave, 'pt-BR') || a.metrica.localeCompare(b.metrica))
    .map(r => ({ 'Data da coleta': dataBR(r.coletado_em), Item: r.chave, Métrica: r.metrica, Valor: r.valor, Origem: r.origem === 'importacao' ? 'Importação' : 'Tela da Eskolare', Escopo: r.escopo }))
}

/** Valor mais recente de um item do quadro (ou undefined se nunca foi coletado). */
export function valorAtual(retratos: Retrato[], quadro: string, chave: string, metrica: string): number | undefined {
  return posicaoAtual(retratos, quadro).find(r => r.chave === chave && r.metrica === metrica)?.valor
}

/** Soma de uma métrica em todos os itens do quadro (posição atual). */
export function somaMetrica(retratos: Retrato[], quadro: string, metrica: string): number | undefined {
  const v = posicaoAtual(retratos, quadro).filter(r => r.metrica === metrica)
  return v.length ? v.reduce((t, r) => t + r.valor, 0) : undefined
}

/** Itens do quadro para uma métrica, do maior para o menor (gráfico de barras). Cortado em `limite`. */
export function ranking(retratos: Retrato[], quadro: string, metrica: string, limite = 8): { chave: string; valor: number }[] {
  return posicaoAtual(retratos, quadro).filter(r => r.metrica === metrica).map(r => ({ chave: r.chave, valor: r.valor }))
    .sort((a, b) => b.valor - a.valor).slice(0, limite)
}

/** Itens do quadro em ordem de chave (meses em ordem cronológica), para uma métrica. */
export function porChave(retratos: Retrato[], quadro: string, metrica: string): { chave: string; valor: number }[] {
  return posicaoAtual(retratos, quadro).filter(r => r.metrica === metrica).map(r => ({ chave: r.chave, valor: r.valor }))
    .sort((a, b) => a.chave.localeCompare(b.chave))
}

/** Ciclo mais recente presente num quadro cuja chave é o ano (ex.: Geral, Acordos de vendas). */
export function cicloAtual(retratos: Retrato[], quadro: string): string | undefined {
  const anos = posicaoAtual(retratos, quadro).map(r => r.chave).filter(c => /^\d{4}$/.test(c)).sort()
  return anos[anos.length - 1]
}
