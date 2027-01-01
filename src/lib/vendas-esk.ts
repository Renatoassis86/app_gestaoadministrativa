// Vendas das lojas Eskolare (B2C): tipos, validação da carga e indicadores por escola. Funções puras (testadas em tests/vendas-esk.test.mjs).

export type Pedido = {
  numero: string; ciclo: number; status: string; total: number; criado_em: string; escola: string
  responsavel: string | null; aluno: string | null; kit: string | null
  meio: string | null; parcelas: number | null; status_pagamento: string | null; reembolsado: number
}
export type Carrinho = { uid: string; total: number; criado_em: string; atualizado_em_eskolare: string | null; escola: string | null; responsavel: string | null; itens: number }
export type MetaEsk = { carrinhosEnviados: number; carrinhosAbertos: number; saldo: { disponivel: number; aReceber: number; bloqueado: number } | null }
export type PayloadEsk = { fonte: 'raspagem' | 'api'; pedidos: Pedido[]; carrinhos: Carrinho[]; meta: MetaEsk }

export const ROTULO_PEDIDO: Record<string, string> = {
  delivered: 'Entregue', invoiced: 'Faturado', 'payment-pending': 'Aguardando pagamento', 'payment-denied': 'Pagamento recusado', canceled: 'Cancelado', reversed: 'Estornado',
}
export const ROTULO_MEIO: Record<string, string> = { pix: 'Pix', creditCard: 'Cartão de crédito', billingNote: 'Boleto', debitCard: 'Cartão de débito' }
export const rotuloMeio = (m: string | null) => (m ? ROTULO_MEIO[m] ?? m : 'Sem pagamento')

/** Pedido que virou venda: não foi cancelado, estornado nem recusado. */
export const ehVenda = (p: Pedido) => !['canceled', 'reversed', 'payment-denied'].includes(p.status)
export const ehConfirmado = (p: Pedido) => p.status === 'delivered' || p.status === 'invoiced'
export const ehCancelado = (p: Pedido) => p.status === 'canceled' || p.status === 'reversed'

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const txt = (v: unknown) => typeof v === 'string'

export function validarPayloadEsk(corpo: unknown): { erro: string } | { payload: PayloadEsk } {
  const c = corpo as Partial<PayloadEsk> | null
  if (!c || typeof c !== 'object') return { erro: 'Corpo inválido' }
  if (c.fonte !== 'raspagem' && c.fonte !== 'api') return { erro: 'fonte deve ser "raspagem" ou "api"' }
  if (!Array.isArray(c.pedidos) || c.pedidos.length === 0 || c.pedidos.length > 20000) return { erro: 'pedidos vazio ou acima de 20000' }
  if (!Array.isArray(c.carrinhos) || c.carrinhos.length > 20000) return { erro: 'carrinhos inválidos' }
  const m = c.meta
  if (!m || !num(m.carrinhosEnviados) || !num(m.carrinhosAbertos)) return { erro: 'meta inválida' }
  const vistos = new Set<string>()
  for (const p of c.pedidos) {
    if (!p || !txt(p.numero) || !p.numero) return { erro: 'pedido sem número' }
    if (vistos.has(p.numero)) return { erro: `pedido repetido ${p.numero}` }
    vistos.add(p.numero)
    if (!Number.isInteger(p.ciclo) || !txt(p.status) || !txt(p.escola) || !p.escola.trim()) return { erro: `pedido ${p.numero} incompleto` }
    if (!num(p.total) || !num(p.reembolsado) || Number.isNaN(Date.parse(p.criado_em))) return { erro: `valor ou data inválido no pedido ${p.numero}` }
  }
  const uids = new Set<string>()
  for (const k of c.carrinhos) {
    if (!k || !txt(k.uid) || uids.has(k.uid)) return { erro: 'carrinho inválido ou repetido' }
    uids.add(k.uid)
    if (!num(k.total) || !num(k.itens) || Number.isNaN(Date.parse(k.criado_em))) return { erro: `carrinho ${k.uid} inválido` }
  }
  return { payload: c as PayloadEsk }
}

// ---------------- Filtros e indicadores ----------------
export type FiltroEsk = { ciclo: number | 0; escolas: string[]; de: string; ate: string; busca: string }
export const FILTRO_ESK_VAZIO: FiltroEsk = { ciclo: 2027, escolas: [], de: '', ate: '', busca: '' }

const dia = (iso: string) => iso.slice(0, 10)

export function filtrarEsk(pedidos: Pedido[], carrinhos: Carrinho[], f: FiltroEsk) {
  const b = f.busca.trim().toLowerCase()
  const okData = (iso: string) => (!f.de || dia(iso) >= f.de) && (!f.ate || dia(iso) <= f.ate)
  const okEscola = (e: string | null) => !f.escolas.length || (!!e && f.escolas.includes(e))
  const ped = pedidos.filter(p => (!f.ciclo || p.ciclo === f.ciclo) && okEscola(p.escola) && okData(p.criado_em)
    && (!b || `${p.escola} ${p.responsavel ?? ''} ${p.aluno ?? ''} ${p.numero}`.toLowerCase().includes(b)))
  // carrinho não tem ciclo: respeita escola, período e busca
  const car = carrinhos.filter(k => okEscola(k.escola) && okData(k.criado_em) && (!b || `${k.escola ?? ''} ${k.responsavel ?? ''}`.toLowerCase().includes(b)))
  return { pedidos: ped, carrinhos: car }
}

const soma = (a: number[]) => a.reduce((s, x) => s + x, 0)
const div = (a: number, b: number) => (b > 0 ? a / b : null)

export type ResumoEsk = {
  pedidos: number; vendas: number; valorVendas: number; confirmadoValor: number; pendenteValor: number; ticket: number | null
  cancelados: number; valorCancelado: number; taxaCancelamento: number | null; recusados: number; valorRecusado: number
  reembolsado: number; carrinhosAbandonados: number; valorAbandonado: number; conversao: number | null; escolas: number; familias: number
}

export function resumirEsk(pedidos: Pedido[], carrinhos: Carrinho[]): ResumoEsk {
  const vendas = pedidos.filter(ehVenda), canc = pedidos.filter(ehCancelado), rec = pedidos.filter(p => p.status === 'payment-denied')
  const valorVendas = soma(vendas.map(p => p.total))
  return {
    pedidos: pedidos.length, vendas: vendas.length, valorVendas,
    confirmadoValor: soma(pedidos.filter(ehConfirmado).map(p => p.total)), pendenteValor: soma(pedidos.filter(p => p.status === 'payment-pending').map(p => p.total)),
    ticket: div(valorVendas, vendas.length),
    cancelados: canc.length, valorCancelado: soma(canc.map(p => p.total)), taxaCancelamento: div(canc.length, pedidos.length),
    recusados: rec.length, valorRecusado: soma(rec.map(p => p.total)), reembolsado: soma(pedidos.map(p => p.reembolsado)),
    carrinhosAbandonados: carrinhos.length, valorAbandonado: soma(carrinhos.map(k => k.total)),
    conversao: div(vendas.length, vendas.length + carrinhos.length),
    escolas: new Set(pedidos.map(p => p.escola)).size, familias: new Set(vendas.map(p => (p.responsavel ?? '').trim().toLowerCase()).filter(Boolean)).size,
  }
}

export type LinhaEscolaEsk = {
  escola: string; pedidos: number; vendas: number; valor: number; ticket: number | null
  cancelados: number; taxaCancelamento: number | null; recusados: number
  abandonados: number; valorAbandonado: number; conversao: number | null; pixPct: number | null; cartaoPct: number | null; familias: number
}

export function porEscolaEsk(pedidos: Pedido[], carrinhos: Carrinho[]): LinhaEscolaEsk[] {
  const nomes = new Set<string>([...pedidos.map(p => p.escola), ...carrinhos.map(k => k.escola ?? '').filter(Boolean)])
  return [...nomes].map(escola => {
    const P = pedidos.filter(p => p.escola === escola), K = carrinhos.filter(k => k.escola === escola), V = P.filter(ehVenda)
    const canc = P.filter(ehCancelado)
    const pagos = V.filter(p => p.meio)
    const valor = soma(V.map(p => p.total))
    return {
      escola, pedidos: P.length, vendas: V.length, valor, ticket: div(valor, V.length),
      cancelados: canc.length, taxaCancelamento: div(canc.length, P.length), recusados: P.filter(p => p.status === 'payment-denied').length,
      abandonados: K.length, valorAbandonado: soma(K.map(k => k.total)), conversao: div(V.length, V.length + K.length),
      pixPct: div(pagos.filter(p => p.meio === 'pix').length, pagos.length), cartaoPct: div(pagos.filter(p => p.meio === 'creditCard').length, pagos.length),
      familias: new Set(V.map(p => (p.responsavel ?? '').trim().toLowerCase()).filter(Boolean)).size,
    }
  }).sort((a, b) => b.valor - a.valor || b.abandonados - a.abandonados)
}

export function porMesEsk(pedidos: Pedido[]) {
  const m = new Map<string, { mes: string; pedidos: number; valor: number; cancelados: number }>()
  for (const p of pedidos) {
    const k = p.criado_em.slice(0, 7), e = m.get(k) ?? { mes: k, pedidos: 0, valor: 0, cancelados: 0 }
    e.pedidos++; if (ehVenda(p)) e.valor += p.total; if (ehCancelado(p)) e.cancelados++
    m.set(k, e)
  }
  return [...m.values()].sort((a, b) => a.mes.localeCompare(b.mes))
}

export function porMeio(pedidos: Pedido[]) {
  const m = new Map<string, { meio: string; pedidos: number; valor: number }>()
  for (const p of pedidos.filter(x => ehVenda(x) && x.meio)) {
    const k = rotuloMeio(p.meio), e = m.get(k) ?? { meio: k, pedidos: 0, valor: 0 }
    e.pedidos++; e.valor += p.total; m.set(k, e)
  }
  return [...m.values()].sort((a, b) => b.valor - a.valor)
}

export function porParcelas(pedidos: Pedido[]) {
  const m = new Map<number, number>()
  for (const p of pedidos) if (ehVenda(p) && p.meio === 'creditCard' && p.parcelas) m.set(p.parcelas, (m.get(p.parcelas) ?? 0) + 1)
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([parcelas, pedidos]) => ({ parcelas, rotulo: `${parcelas}x`, pedidos }))
}

export function porStatusPedido(pedidos: Pedido[]) {
  const m = new Map<string, { status: string; rotulo: string; pedidos: number; valor: number }>()
  for (const p of pedidos) { const e = m.get(p.status) ?? { status: p.status, rotulo: ROTULO_PEDIDO[p.status] ?? p.status, pedidos: 0, valor: 0 }; e.pedidos++; e.valor += p.total; m.set(p.status, e) }
  return [...m.values()].sort((a, b) => b.pedidos - a.pedidos)
}

/** Idade do carrinho abandonado em faixas, a partir da última atividade. */
export function idadeCarrinhos(carrinhos: Carrinho[], agora: number) {
  const f = { 'Até 1 dia': 0, '2 a 7 dias': 0, '8 a 30 dias': 0, 'Mais de 30 dias': 0 }
  for (const k of carrinhos) {
    const d = (agora - Date.parse(k.atualizado_em_eskolare ?? k.criado_em)) / 864e5
    f[d <= 1 ? 'Até 1 dia' : d <= 7 ? '2 a 7 dias' : d <= 30 ? '8 a 30 dias' : 'Mais de 30 dias']++
  }
  return Object.entries(f).map(([faixa, carrinhos]) => ({ faixa, carrinhos }))
}

// ---------------- Linhas para Excel (cada quadro da tela baixa o que mostra) ----------------
const brl = (n: number) => Math.round(n * 100) / 100
const pct = (n: number | null) => (n === null ? '' : Math.round(n * 1000) / 10)
const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '')

export const linhasFamilias = (pedidos: Pedido[]) => pedidos.filter(ehVenda)
  .sort((a, b) => a.escola.localeCompare(b.escola, 'pt-BR') || (a.responsavel ?? '').localeCompare(b.responsavel ?? '', 'pt-BR'))
  .map(p => ({ Escola: p.escola, Responsável: p.responsavel ?? '', Aluno: p.aluno ?? '', Kit: p.kit ?? '', Pedido: p.numero, Data: data(p.criado_em), Valor: brl(p.total), Pagamento: rotuloMeio(p.meio), Parcelas: p.parcelas ?? '', Situação: ROTULO_PEDIDO[p.status] ?? p.status }))

export const linhasEscolas = (l: LinhaEscolaEsk[]) => l.map(e => ({
  Escola: e.escola, Pedidos: e.pedidos, Vendas: e.vendas, 'Valor (R$)': brl(e.valor), 'Ticket médio (R$)': e.ticket === null ? '' : brl(e.ticket), Famílias: e.familias,
  Cancelados: e.cancelados, 'Cancelamento (%)': pct(e.taxaCancelamento), Recusados: e.recusados,
  'Carrinhos abandonados': e.abandonados, 'Valor abandonado (R$)': brl(e.valorAbandonado), 'Conversão (%)': pct(e.conversao), 'Pix (%)': pct(e.pixPct), 'Cartão (%)': pct(e.cartaoPct),
}))

export const linhasCancelamentos = (pedidos: Pedido[]) => pedidos.filter(p => ehCancelado(p) || p.status === 'payment-denied' || p.reembolsado > 0)
  .sort((a, b) => a.escola.localeCompare(b.escola, 'pt-BR') || b.criado_em.localeCompare(a.criado_em))
  .map(p => ({ Escola: p.escola, Responsável: p.responsavel ?? '', Aluno: p.aluno ?? '', Pedido: p.numero, Data: data(p.criado_em), Valor: brl(p.total), Situação: ROTULO_PEDIDO[p.status] ?? p.status, Pagamento: rotuloMeio(p.meio), 'Reembolsado (R$)': brl(p.reembolsado) }))

export const linhasCarrinhos = (car: Carrinho[], agora: number) => [...car].sort((a, b) => (a.escola ?? '').localeCompare(b.escola ?? '', 'pt-BR') || b.total - a.total)
  .map(k => ({ Escola: k.escola ?? '', Responsável: k.responsavel ?? '', Itens: k.itens, 'Valor (R$)': brl(k.total), Criado: data(k.criado_em), 'Última atividade': data(k.atualizado_em_eskolare ?? k.criado_em),
    'Dias parado': Math.max(0, Math.floor((agora - Date.parse(k.atualizado_em_eskolare ?? k.criado_em)) / 864e5)) }))

export const linhasPagamentos = (pedidos: Pedido[]) => pedidos.filter(p => p.meio)
  .sort((a, b) => a.escola.localeCompare(b.escola, 'pt-BR') || b.criado_em.localeCompare(a.criado_em))
  .map(p => ({ Escola: p.escola, Pedido: p.numero, Data: data(p.criado_em), Valor: brl(p.total), Meio: rotuloMeio(p.meio), Parcelas: p.parcelas ?? '', 'Status do pagamento': p.status_pagamento ?? '', Situação: ROTULO_PEDIDO[p.status] ?? p.status, 'Reembolsado (R$)': brl(p.reembolsado) }))

export const linhasMeses = (pedidos: Pedido[]) => porMesEsk(pedidos).map(m => ({ Mês: m.mes, Pedidos: m.pedidos, 'Valor (R$)': brl(m.valor), Cancelados: m.cancelados }))
