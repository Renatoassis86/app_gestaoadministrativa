// Vendas B2B (Eskolare): previsto x realizado por acordo de venda e por parcela. Funções puras, sem acesso a banco.

export type Acordo = {
  codigo: string                 // código do acordo na Eskolare (SAT-XXXXXXX)
  escola: string
  ciclo: number
  status_acordo: string          // active | pending | canceled
  alunos_previstos: number
  alunos_realizados: number
  valor_contratado: number
  valor_realizado: number
  pedido_numero: string | null
  pedido_status: string | null   // payment-pending, payment-approved, invoiced, canceled...
  fonte: string                  // raspagem | api | carga
  atualizado_em: string | null
}

export type Parcela = {
  acordo_codigo: string
  numero: number
  vencimento: string             // AAAA-MM-DD
  valor_previsto: number
  valor_pago: number
  pago_em: string | null
  cancelada: boolean
}

export type StatusParcela = 'paga' | 'parcial' | 'atrasada' | 'a_vencer' | 'cancelada'

export const ROTULO_STATUS: Record<StatusParcela, string> = {
  paga: 'Paga', parcial: 'Paga em parte', atrasada: 'Em atraso', a_vencer: 'A vencer', cancelada: 'Cancelada',
}

/** Data de hoje no fuso de Brasília, no formato AAAA-MM-DD. */
export function hojeBrasilia(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora)
}

const centavos = (v: number) => Math.round(v * 100)

export function statusParcela(p: Parcela, hoje: string): StatusParcela {
  if (p.cancelada) return 'cancelada'
  const falta = centavos(p.valor_previsto) - centavos(p.valor_pago)
  if (falta <= 0 && centavos(p.valor_pago) > 0) return 'paga'
  if (p.vencimento < hoje) return 'atrasada'
  return centavos(p.valor_pago) > 0 ? 'parcial' : 'a_vencer'
}

export type Filtros = {
  escolas: string[]       // códigos de acordo; vazio = todas
  status: StatusParcela[] // vazio = todos
  de: string              // AAAA-MM-DD ou ''
  ate: string             // AAAA-MM-DD ou ''
  busca: string
  incluirPendentes: boolean // acordos ainda pendentes (sem pedido)
}

export const FILTROS_VAZIOS: Filtros = { escolas: [], status: [], de: '', ate: '', busca: '', incluirPendentes: false }

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function filtrar(acordos: Acordo[], parcelas: Parcela[], f: Filtros, hoje: string) {
  const termo = semAcento(f.busca.trim())
  const ac = acordos.filter(a =>
    (f.incluirPendentes || a.status_acordo === 'active') &&
    (f.escolas.length === 0 || f.escolas.includes(a.codigo)) &&
    (!termo || semAcento(a.escola).includes(termo) || semAcento(a.codigo).includes(termo)))
  const codigos = new Set(ac.map(a => a.codigo))
  const pa = parcelas.filter(p =>
    codigos.has(p.acordo_codigo) &&
    (!f.de || p.vencimento >= f.de) && (!f.ate || p.vencimento <= f.ate) &&
    (f.status.length === 0 || f.status.includes(statusParcela(p, hoje))))
  return { acordos: ac, parcelas: pa }
}

export type Resumo = {
  escolas: number
  alunos: number
  contratado: number
  previstoAteHoje: number      // soma das parcelas já vencidas
  realizado: number            // soma do que foi pago
  aReceber: number             // parcelas não pagas (previsto - pago) nas não canceladas
  emAtraso: number
  aVencer30: number            // próximas parcelas dos próximos 30 dias
  aderencia: number | null     // realizado / previstoAteHoje (null se nada venceu)
  percentualRecebido: number   // realizado / contratado
  ticketAluno: number
  parcelas: number
  parcelasPagas: number
  parcelasAtrasadas: number
}

function somaDias(data: string, dias: number): string {
  const d = new Date(data + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + dias); return d.toISOString().slice(0, 10)
}

export function resumir(acordos: Acordo[], parcelas: Parcela[], hoje: string): Resumo {
  const vivas = parcelas.filter(p => !p.cancelada)
  const contratado = acordos.reduce((s, a) => s + a.valor_contratado, 0)
  const alunos = acordos.reduce((s, a) => s + a.alunos_previstos, 0)
  const previstoAteHoje = vivas.filter(p => p.vencimento <= hoje).reduce((s, p) => s + p.valor_previsto, 0)
  const realizado = vivas.reduce((s, p) => s + p.valor_pago, 0)
  const limite = somaDias(hoje, 30)
  let emAtraso = 0, aVencer30 = 0, aReceber = 0, pagas = 0, atrasadas = 0
  for (const p of vivas) {
    const st = statusParcela(p, hoje)
    const falta = Math.max(p.valor_previsto - p.valor_pago, 0)
    if (st === 'paga') pagas++
    else aReceber += falta
    if (st === 'atrasada') { emAtraso += falta; atrasadas++ }
    if ((st === 'a_vencer' || st === 'parcial') && p.vencimento >= hoje && p.vencimento <= limite) aVencer30 += falta
  }
  const r = (v: number) => Math.round(v * 100) / 100
  return {
    escolas: acordos.length, alunos, contratado: r(contratado), previstoAteHoje: r(previstoAteHoje), realizado: r(realizado),
    aReceber: r(aReceber), emAtraso: r(emAtraso), aVencer30: r(aVencer30),
    aderencia: previstoAteHoje > 0 ? realizado / previstoAteHoje : null,
    percentualRecebido: contratado > 0 ? realizado / contratado : 0,
    ticketAluno: alunos > 0 ? r(contratado / alunos) : 0,
    parcelas: vivas.length, parcelasPagas: pagas, parcelasAtrasadas: atrasadas,
  }
}

export type LinhaMes = { mes: string; previsto: number; realizado: number; previstoAcum: number; realizadoAcum: number }

/** Previsto x realizado por mês de vencimento, com acumulados. O realizado fica no mês de vencimento da parcela paga. */
export function porMes(parcelas: Parcela[]): LinhaMes[] {
  const m = new Map<string, { previsto: number; realizado: number }>()
  for (const p of parcelas) {
    if (p.cancelada) continue
    const k = p.vencimento.slice(0, 7)
    const x = m.get(k) ?? { previsto: 0, realizado: 0 }
    x.previsto += p.valor_previsto; x.realizado += p.valor_pago; m.set(k, x)
  }
  let ap = 0, ar = 0
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([mes, v]) => {
    ap += v.previsto; ar += v.realizado
    const r = (n: number) => Math.round(n * 100) / 100
    return { mes, previsto: r(v.previsto), realizado: r(v.realizado), previstoAcum: r(ap), realizadoAcum: r(ar) }
  })
}

export type LinhaEscola = {
  codigo: string; escola: string; alunos: number; contratado: number; previstoAteHoje: number; realizado: number
  aReceber: number; emAtraso: number; parcelas: number; pagas: number; proximoVencimento: string | null
  percentualRecebido: number; situacao: 'sem_pedido' | 'aguardando' | 'em_dia' | 'atrasada' | 'quitada'
}

export const ROTULO_SITUACAO: Record<LinhaEscola['situacao'], string> = {
  sem_pedido: 'Sem pedido', aguardando: 'Aguardando 1ª parcela', em_dia: 'Em dia', atrasada: 'Em atraso', quitada: 'Quitada',
}

export function porEscola(acordos: Acordo[], parcelas: Parcela[], hoje: string): LinhaEscola[] {
  return acordos.map(a => {
    const ps = parcelas.filter(p => p.acordo_codigo === a.codigo)
    const r = resumir([a], ps, hoje)
    const futuras = ps.filter(p => !p.cancelada && statusParcela(p, hoje) !== 'paga' && p.vencimento >= hoje).map(p => p.vencimento).sort()
    let situacao: LinhaEscola['situacao'] = 'em_dia'
    if (ps.length === 0 || a.status_acordo !== 'active') situacao = 'sem_pedido'
    else if (r.parcelasAtrasadas > 0) situacao = 'atrasada'
    else if (r.parcelasPagas === r.parcelas && r.parcelas > 0) situacao = 'quitada'
    else if (r.realizado === 0 && r.previstoAteHoje === 0) situacao = 'aguardando'
    return {
      codigo: a.codigo, escola: a.escola, alunos: a.alunos_previstos, contratado: a.valor_contratado, previstoAteHoje: r.previstoAteHoje,
      realizado: r.realizado, aReceber: r.aReceber, emAtraso: r.emAtraso, parcelas: r.parcelas, pagas: r.parcelasPagas,
      proximoVencimento: futuras[0] ?? null, percentualRecebido: r.percentualRecebido, situacao,
    }
  }).sort((x, y) => y.contratado - x.contratado)
}

export type FatiaStatus = { status: StatusParcela; quantidade: number; valor: number }

export function porStatus(parcelas: Parcela[], hoje: string): FatiaStatus[] {
  const m = new Map<StatusParcela, FatiaStatus>()
  for (const p of parcelas) {
    const st = statusParcela(p, hoje)
    const x = m.get(st) ?? { status: st, quantidade: 0, valor: 0 }
    x.quantidade++; x.valor += st === 'paga' ? p.valor_pago : Math.max(p.valor_previsto - p.valor_pago, 0); m.set(st, x)
  }
  const ordem: StatusParcela[] = ['paga', 'parcial', 'a_vencer', 'atrasada', 'cancelada']
  return ordem.filter(s => m.has(s)).map(s => ({ ...m.get(s)!, valor: Math.round(m.get(s)!.valor * 100) / 100 }))
}

export const fmtMoeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const fmtMoedaCurta = (v: number) => v >= 1_000_000 ? `R$ ${(v / 1_000_000).toFixed(2).replace('.', ',')} mi` : v >= 1000 ? `R$ ${(v / 1000).toFixed(0)} mil` : fmtMoeda(v)
export const fmtPct = (v: number | null, casas = 1) => v === null ? 'sem base' : `${(v * 100).toFixed(casas).replace('.', ',')}%`
export const fmtData = (iso: string | null) => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : ''
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
export const fmtMes = (aaaamm: string) => `${MESES[+aaaamm.slice(5, 7) - 1]}/${aaaamm.slice(2, 4)}`
