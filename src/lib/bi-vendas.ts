// BI de vendas Eskolare (B2B + B2C): monta o modelo da tela a partir dos dados já carregados. Funções puras (testadas em tests/bi-vendas.test.mjs).
import type { Acordo, Parcela } from './vendas-b2b.ts'
import type { StatusParcela } from './vendas-b2b.ts'
import { porMes, resumir, statusParcela } from './vendas-b2b.ts'
import type { Carrinho, Pedido } from './vendas-esk.ts'
import { ehVenda, idadeCarrinhos, rotuloMeio, porEscolaEsk, porMeio, porParcelas, resumirEsk } from './vendas-esk.ts'
import type { Retrato } from './verba-esk.ts'
import { tabelaAtual } from './verba-esk.ts'

export const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const r2 = (n: number) => Math.round(n * 100) / 100
const soma = (a: number[]) => a.reduce((s, x) => s + x, 0)
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const pct1 = (v: number) => `${(v * 100).toFixed(1).replace('.', ',')}%`

export type Canal = 'B2B' | 'B2C'
export type LinhaRegua = { escola: string; canal: Canal; alunosPrevistos: number; alunosRealizados: number; previsto: number; vendido: number; pct: number }
export type Tom = 'atencao' | 'oportunidade' | 'info'
export type Insight = { titulo: string; texto: string; tom: Tom }
export type Pendencia = { escola: string; motivo: string }

export type Boleto = { escola: string; codigo: string; numero: number; total: number; vencimento: string; valor: number; pago: number; pagoEm: string | null; status: StatusParcela }
export type BoletosB2B = {
  resumo: { contratado: number; recebido: number; emAtraso: number; aVencer: number; aVencer30: number; pagas: number; atrasadas: number; aVencerQtd: number; total: number }
  meses: { mes: string; previsto: number; pago: number; emAtraso: number; aVencer: number }[]
  escolas: { escola: string; contratado: number; pago: number; emAtraso: number; aVencer: number; proximoVenc: string | null; proximoValor: number; pagas: number; total: number }[]
  lista: Boleto[]
}

export type FamiliaCompra = { responsavel: string; alunos: string; kits: string; pedidos: number; total: number; primeira: string; ultima: string; pagamento: string }
export type FamiliasEscola = { escola: string; familias: FamiliaCompra[]; pedidos: number; total: number }

export type BiVendas = {
  hoje: string
  temAcordosB2C: boolean
  total: { previsto: number; vendido: number; pct: number; falta: number; acordos: number; alunos: number }
  b2b: { previsto: number; vendido: number; pct: number; acordos: number; alunos: number; primeiraParcela: string | null; janeiro: number; quatroMeses: number }
  b2c: { previsto: number; vendido: number; pct: number; acordos: number; alunos: number; alunosComprados: number; pedidos: number; ticket: number | null; familias: number }
  regua: LinhaRegua[]
  funil: { alunosPrevistos: number; alunosComprados: number; pedidos: number; carrinhos: number; valorCarrinhos: number; conversao: number | null }
  idade: { faixa: string; carrinhos: number; valor: number }[]
  dias: { dia: string; valor: number; pedidos: number }[]
  meios: { meio: string; pedidos: number; valor: number; pct: number }[]
  parcelas: { rotulo: string; pedidos: number; pct: number }[]
  kits: { kit: string; quantidade: number }[]
  cancel: { cancelados: number; valor: number; taxa: number | null; recusados: number; reembolsado: number }
  mesesB2B: { mes: string; previsto: number; realizado: number }[]
  boletos: BoletosB2B
  familias: FamiliasEscola[]
  escolasB2C: { escola: string; pedidos: number; valor: number; abandonados: number; valorAbandonado: number; conversao: number | null; cancelados: number; taxaCancelamento: number | null }[]
  insights: Insight[]
}

const ROTULO_KIT = (k: string) => {
  const t = k.replace(/kit paideia/gi, '').trim().toLowerCase()
  const inf = t.match(/infantil\s*(iv|v|i{1,3})\b/), ano = t.match(/(\d)\D{0,3}\s*ano/)
  if (inf) return `Infantil ${inf[1].toUpperCase()}`
  if (ano) return `${ano[1]}º ano`
  return t.replace(/^./, c => c.toUpperCase())
}
const ORDEM_KIT = ['Infantil II', 'Infantil III', 'Infantil IV', 'Infantil V', '1º ano', '2º ano', '3º ano', '4º ano', '5º ano']

export function kitsVendidos(pedidos: Pedido[]) {
  const m = new Map<string, number>()
  for (const p of pedidos.filter(ehVenda)) for (const k of (p.kit ?? '').split('+').map(x => x.trim()).filter(Boolean)) m.set(ROTULO_KIT(k), (m.get(ROTULO_KIT(k)) ?? 0) + 1)
  const ordem = (s: string) => { const i = ORDEM_KIT.indexOf(s); return i < 0 ? 99 : i }
  return [...m.entries()].map(([kit, quantidade]) => ({ kit, quantidade })).sort((x, y) => ordem(x.kit) - ordem(y.kit) || y.quantidade - x.quantidade)
}

/** Acordos de venda por escola vindos da Eskolare (quadro "Acordos por escola" da Verba). */
export function acordosPorEscola(retratos: Retrato[]) {
  const t = tabelaAtual(retratos, 'Acordos por escola')
  return t.linhas.map(l => ({
    escola: l.chave, previsto: l.valores['Vendas previstas'] ?? 0, vendido: l.valores['Vendas realizadas'] ?? 0,
    alunosPrevistos: l.valores['Alunos previstos'] ?? 0, alunosRealizados: l.valores['Alunos realizados'] ?? 0,
  })).filter(l => l.previsto > 0 || l.vendido > 0)
}

/** Boletos do B2B: cada parcela com situação (paga, atrasada, a vencer), por mês e por escola. A baixa vem da coleta da Eskolare (valor pago e data). */
export function montarBoletos(acordos: Acordo[], parcelas: Parcela[], hoje: string): BoletosB2B {
  const nome = new Map(acordos.map(a => [a.codigo, a.escola]))
  const vivas = parcelas.filter(p => !p.cancelada)
  const totalPor = new Map<string, number>(); for (const p of vivas) totalPor.set(p.acordo_codigo, (totalPor.get(p.acordo_codigo) ?? 0) + 1)
  const lista: Boleto[] = vivas.map(p => ({ escola: nome.get(p.acordo_codigo) ?? p.acordo_codigo, codigo: p.acordo_codigo, numero: p.numero, total: totalPor.get(p.acordo_codigo) ?? 0, vencimento: p.vencimento, valor: r2(p.valor_previsto), pago: r2(p.valor_pago), pagoEm: p.pago_em, status: statusParcela(p, hoje) }))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.escola.localeCompare(b.escola))
  const falta = (b: Boleto) => Math.max(b.valor - b.pago, 0)
  const meses = new Map<string, { previsto: number; pago: number; emAtraso: number; aVencer: number }>()
  const escolas = new Map<string, BoletosB2B['escolas'][number]>()
  for (const b of lista) {
    const m = meses.get(b.vencimento.slice(0, 7)) ?? { previsto: 0, pago: 0, emAtraso: 0, aVencer: 0 }
    m.previsto += b.valor; m.pago += b.pago
    if (b.status === 'atrasada') m.emAtraso += falta(b); else if (b.status !== 'paga') m.aVencer += falta(b)
    meses.set(b.vencimento.slice(0, 7), m)
    const e = escolas.get(b.escola) ?? { escola: b.escola, contratado: 0, pago: 0, emAtraso: 0, aVencer: 0, proximoVenc: null, proximoValor: 0, pagas: 0, total: 0 }
    e.contratado += b.valor; e.pago += b.pago; e.total++
    if (b.status === 'paga') e.pagas++
    else if (b.status === 'atrasada') e.emAtraso += falta(b)
    else { e.aVencer += falta(b); if (!e.proximoVenc) { e.proximoVenc = b.vencimento; e.proximoValor = falta(b) } }
    escolas.set(b.escola, e)
  }
  const res = resumir(acordos, parcelas, hoje)
  return {
    resumo: { contratado: res.contratado, recebido: res.realizado, emAtraso: res.emAtraso, aVencer: r2(soma(lista.filter(b => b.status !== 'paga' && b.status !== 'atrasada').map(falta))), aVencer30: res.aVencer30, pagas: res.parcelasPagas, atrasadas: res.parcelasAtrasadas, aVencerQtd: lista.filter(b => b.status === 'a_vencer' || b.status === 'parcial').length, total: lista.length },
    meses: [...meses.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([mes, v]) => ({ mes, previsto: r2(v.previsto), pago: r2(v.pago), emAtraso: r2(v.emAtraso), aVencer: r2(v.aVencer) })),
    escolas: [...escolas.values()].map(e => ({ ...e, contratado: r2(e.contratado), pago: r2(e.pago), emAtraso: r2(e.emAtraso), aVencer: r2(e.aVencer), proximoValor: r2(e.proximoValor) })).sort((a, b) => b.contratado - a.contratado),
    lista,
  }
}

/** Famílias que compraram, por escola (responsável, alunos, kits, valor e datas). Só entra venda válida; a tela é restrita a gerente e supervisor. */
export function familiasPorEscola(pedidos: Pedido[]): FamiliasEscola[] {
  const porEsc = new Map<string, Map<string, Pedido[]>>()
  for (const p of pedidos.filter(ehVenda)) {
    const esc = p.escola || 'Sem escola', fam = (p.responsavel ?? '').trim() || '(sem nome)'
    const m = porEsc.get(esc) ?? new Map<string, Pedido[]>(); const l = m.get(fam.toLowerCase()) ?? []; l.push(p); m.set(fam.toLowerCase(), l); porEsc.set(esc, m)
  }
  const uniq = (a: (string | null)[]) => [...new Set(a.map(x => (x ?? '').trim()).filter(Boolean))]
  return [...porEsc.entries()].map(([escola, m]) => {
    const familias: FamiliaCompra[] = [...m.values()].map(l => {
      const ord = [...l].sort((a, b) => a.criado_em.localeCompare(b.criado_em))
      return { responsavel: (l[0].responsavel ?? '').trim() || '(sem nome)', alunos: uniq(l.map(x => x.aluno)).join(', '), kits: uniq(l.flatMap(x => (x.kit ?? '').split('+'))).map(ROTULO_KIT).join(', '),
        pedidos: l.length, total: r2(soma(l.map(x => x.total))), primeira: ord[0].criado_em.slice(0, 10), ultima: ord[ord.length - 1].criado_em.slice(0, 10), pagamento: uniq(l.map(x => rotuloMeio(x.meio))).join(', ') }
    }).sort((a, b) => a.responsavel.localeCompare(b.responsavel, 'pt-BR'))
    return { escola, familias, pedidos: soma(familias.map(f => f.pedidos)), total: r2(soma(familias.map(f => f.total))) }
  }).sort((a, b) => b.total - a.total)
}

export function montarBi(e: { acordos: Acordo[]; parcelas: Parcela[]; pedidos: Pedido[]; carrinhos: Carrinho[]; retratos: Retrato[]; hoje: string; agora: number; ciclo?: number }): BiVendas {
  const ciclo = e.ciclo ?? 2027
  const ativos = e.acordos.filter(a => a.ciclo === ciclo && a.status_acordo === 'active')
  const idsAtivos = new Set(ativos.map(a => a.codigo))
  const parcelas = e.parcelas.filter(p => idsAtivos.has(p.acordo_codigo))
  const nomesB2B = new Set(ativos.map(a => norm(a.escola)))
  const valoresB2B = ativos.map(a => a.valor_contratado)

  const regB2B: LinhaRegua[] = ativos.map(a => ({
    escola: a.escola, canal: 'B2B', alunosPrevistos: a.alunos_previstos, alunosRealizados: a.alunos_realizados,
    previsto: a.valor_contratado, vendido: a.valor_realizado, pct: a.valor_contratado > 0 ? a.valor_realizado / a.valor_contratado : 0,
  }))
  const regB2C: LinhaRegua[] = acordosPorEscola(e.retratos)
    .filter(l => !nomesB2B.has(norm(l.escola)) && !valoresB2B.some(v => Math.abs(v - l.previsto) < 0.01))
    .map(l => ({ escola: l.escola, canal: 'B2C' as const, alunosPrevistos: l.alunosPrevistos, alunosRealizados: l.alunosRealizados, previsto: l.previsto, vendido: l.vendido, pct: l.previsto > 0 ? l.vendido / l.previsto : 0 }))
  const regua = [...regB2C, ...regB2B].sort((a, b) => b.previsto - a.previsto)

  const sum = (l: LinhaRegua[], k: 'previsto' | 'vendido' | 'alunosPrevistos' | 'alunosRealizados') => soma(l.map(x => x[k]))
  const b2bRes = resumir(ativos, parcelas, e.hoje), meses = porMes(parcelas)
  const primeira = parcelas.filter(p => !p.cancelada).map(p => p.vencimento).sort()[0] ?? null
  const ped = e.pedidos.filter(p => p.ciclo === ciclo), res = resumirEsk(ped, e.carrinhos)
  const vendas = ped.filter(ehVenda)

  const prevTotal = sum(regua, 'previsto'), vendTotal = sum(regua, 'vendido')
  const prevB2C = sum(regB2C, 'previsto'), vendB2C = sum(regB2C, 'vendido'), prevB2B = sum(regB2B, 'previsto'), vendB2B = sum(regB2B, 'vendido')

  const faixas = idadeCarrinhos(e.carrinhos, e.agora)
  const valorFaixa = (f: string) => soma(e.carrinhos.filter(k => {
    const d = (e.agora - Date.parse(k.atualizado_em_eskolare ?? k.criado_em)) / 864e5
    return (d <= 1 ? 'Até 1 dia' : d <= 7 ? '2 a 7 dias' : d <= 30 ? '8 a 30 dias' : 'Mais de 30 dias') === f
  }).map(k => k.total))
  const idade = faixas.map(f => ({ ...f, valor: r2(valorFaixa(f.faixa)) }))

  const porDia = new Map<string, { valor: number; pedidos: number }>()
  for (const p of vendas) { const d = p.criado_em.slice(0, 10), x = porDia.get(d) ?? { valor: 0, pedidos: 0 }; x.valor += p.total; x.pedidos++; porDia.set(d, x) }
  const dias = [...porDia.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([dia, v]) => ({ dia, valor: r2(v.valor), pedidos: v.pedidos }))

  const meiosBrutos = porMeio(ped), totMeio = soma(meiosBrutos.map(m => m.pedidos))
  const meios = meiosBrutos.map(m => ({ ...m, valor: r2(m.valor), pct: totMeio ? m.pedidos / totMeio : 0 }))
  const parc = porParcelas(ped), totParc = soma(parc.map(p => p.pedidos))
  const parcelasMix = parc.map(p => ({ rotulo: p.rotulo, pedidos: p.pedidos, pct: totParc ? p.pedidos / totParc : 0 }))
  const kits = kitsVendidos(ped)
  const escolasB2C = porEscolaEsk(ped, e.carrinhos).map(l => ({
    escola: l.escola, pedidos: l.pedidos, valor: r2(l.valor), abandonados: l.abandonados, valorAbandonado: r2(l.valorAbandonado), conversao: l.conversao, cancelados: l.cancelados, taxaCancelamento: l.taxaCancelamento,
  }))
  const alunosComprados = sum(regB2C, 'alunosRealizados')

  const b: BiVendas = {
    hoje: e.hoje, temAcordosB2C: regB2C.length > 0,
    total: { previsto: r2(prevTotal), vendido: r2(vendTotal), pct: prevTotal > 0 ? vendTotal / prevTotal : 0, falta: r2(Math.max(prevTotal - vendTotal, 0)), acordos: regua.length, alunos: sum(regua, 'alunosPrevistos') },
    b2b: { previsto: r2(prevB2B), vendido: r2(vendB2B), pct: prevB2B > 0 ? vendB2B / prevB2B : 0, acordos: regB2B.length, alunos: sum(regB2B, 'alunosPrevistos'), primeiraParcela: primeira,
      janeiro: r2(soma(parcelas.filter(p => !p.cancelada && p.vencimento.startsWith(`${ciclo}-01`)).map(p => p.valor_previsto))),
      quatroMeses: r2(soma(meses.slice(0, 4).map(m => m.previsto))) },
    b2c: { previsto: r2(prevB2C), vendido: r2(vendB2C), pct: prevB2C > 0 ? vendB2C / prevB2C : 0, acordos: regB2C.length, alunos: sum(regB2C, 'alunosPrevistos'), alunosComprados, pedidos: res.vendas, ticket: res.ticket, familias: res.familias },
    regua,
    funil: { alunosPrevistos: sum(regB2C, 'alunosPrevistos'), alunosComprados, pedidos: res.vendas, carrinhos: res.carrinhosAbandonados, valorCarrinhos: r2(res.valorAbandonado), conversao: res.conversao },
    idade, dias, meios, parcelas: parcelasMix, kits,
    cancel: { cancelados: res.cancelados, valor: r2(res.valorCancelado), taxa: res.taxaCancelamento, recusados: res.recusados, reembolsado: r2(res.reembolsado) },
    boletos: montarBoletos(ativos, parcelas, e.hoje),
    familias: familiasPorEscola(ped),
    mesesB2B: meses.map(m => ({ mes: m.mes, previsto: m.previsto, realizado: m.realizado })),
    escolasB2C, insights: [],
  }
  b.insights = gerarInsights(b, ped, b2bRes.contratado)
  return b
}

function gerarInsights(b: BiVendas, ped: Pedido[], contratadoB2B: number): Insight[] {
  const out: Insight[] = []
  const c = b.regua.filter(l => l.canal === 'B2C')
  const top = [...c].sort((x, y) => y.vendido - x.vendido)
  if (b.b2c.vendido > 0 && top.length) {
    const top3 = soma(top.slice(0, 3).map(l => l.vendido))
    out.push({ tom: 'atencao', titulo: 'Vendas concentradas em poucas escolas', texto: `${top[0].escola} responde por ${pct1(top[0].vendido / b.b2c.vendido)} do vendido no B2C (${brl(top[0].vendido)} de ${brl(b.b2c.vendido)}). As três maiores somam ${pct1(top3 / b.b2c.vendido)}. As demais escolas precisam de ação de mobilização junto às famílias.` })
  }
  const carr = b.funil.carrinhos
  if (carr > 0) {
    const [f1, f2, f3, f4] = b.idade
    const recentes = f1.carrinhos + f2.carrinhos, mornos = f3.carrinhos
    out.push({ tom: 'oportunidade', titulo: 'Carrinhos abertos são a maior oportunidade de curto prazo', texto: `${carr} carrinhos somam ${brl(b.funil.valorCarrinhos)}. Por tempo parado: ${recentes} com até 7 dias (${brl(f1.valor + f2.valor)}), ${mornos} entre 8 e 30 dias (${brl(f3.valor)}) e ${f4.carrinhos} com mais de 30 dias (${brl(f4.valor)}). O contato deve começar pelos mais recentes, por meio das escolas.` })
  }
  const fracas = b.escolasB2C.filter(l => l.abandonados >= 8 && (l.conversao ?? 0) < 0.2 && l.escola.trim() && !/^trinum educacao/i.test(norm(l.escola)))
  if (fracas.length) {
    const valCar = soma(fracas.map(l => l.valorAbandonado)), valVend = soma(fracas.map(l => l.valor))
    out.push({ tom: 'oportunidade', titulo: 'Lojas com muito carrinho e pouca venda', texto: `${fracas.map(l => `${l.escola} (${l.abandonados} carrinhos, ${brl(l.valorAbandonado)}, ${l.pedidos} pedidos)`).join('; ')}. Os carrinhos dessas lojas somam ${brl(valCar)}${valVend > 0 ? `, cerca de ${Math.round(valCar / valVend)} vezes o que venderam` : ', e elas ainda não venderam'}. Vale verificar com cada escola se o entrave é preço, parcelamento, dúvida no cadastro ou divulgação.` })
  }
  const cartao = b.meios.find(m => m.meio === 'Cartão de crédito'), pix = b.meios.find(m => m.meio === 'Pix')
  const modal = [...b.parcelas].sort((x, y) => y.pedidos - x.pedidos)[0]
  if (cartao || pix) out.push({ tom: 'info', titulo: 'Forma de pagamento', texto: `${cartao ? `Cartão de crédito em ${pct1(cartao.pct)} dos pedidos` : ''}${pix ? `, Pix em ${pct1(pix.pct)}` : ''}.${modal ? ` No cartão, ${modal.rotulo} lidera com ${pct1(modal.pct)} dos pedidos.` : ''}${b.b2c.ticket ? ` Ticket médio de ${brl(b.b2c.ticket)} por pedido.` : ''}` })
  if (b.dias.length > 5) {
    const mes = new Map<string, number>(); for (const d of b.dias) mes.set(d.dia.slice(0, 7), (mes.get(d.dia.slice(0, 7)) ?? 0) + d.pedidos)
    const maior = [...mes.entries()].sort((x, y) => y[1] - x[1])[0], pico = [...b.dias].sort((x, y) => y.pedidos - x.pedidos)[0]
    out.push({ tom: 'info', titulo: 'Calendário de compra', texto: `${pct1(maior[1] / soma(b.dias.map(d => d.pedidos)))} dos pedidos saíram em ${maior[0].split('-').reverse().join('/')}, com pico em ${pico.dia.split('-').reverse().slice(0, 2).join('/')} (${pico.pedidos} pedidos). Um lembrete às famílias perto do início das aulas tende a recuperar parte dos carrinhos mornos.` })
  }
  if (b.cancel.cancelados > 0) {
    const pior = [...b.escolasB2C].sort((x, y) => y.cancelados - x.cancelados)[0]
    out.push({ tom: 'atencao', titulo: 'Cancelamentos', texto: `${b.cancel.cancelados} pedidos cancelados (${b.cancel.taxa === null ? '' : pct1(b.cancel.taxa)}, ${brl(b.cancel.valor)}) e ${b.cancel.recusados} pagamentos recusados. ${pior && pior.cancelados > 0 ? `${pior.cancelados} dos cancelamentos são de ${pior.escola}. ` : ''}Reembolsado: ${brl(b.cancel.reembolsado)}. Vale entender o motivo antes de agir.` })
  }
  if (b.kits.length) {
    const totalKits = soma(b.kits.map(k => k.quantidade)), multi = ped.filter(ehVenda).filter(p => (p.kit ?? '').includes('+')).length
    out.push({ tom: 'info', titulo: 'Controle de livros: kits vendidos por série', texto: `${totalKits} kits em ${b.b2c.pedidos} pedidos${multi ? `, sendo ${multi} pedidos com mais de um kit` : ''}. ${b.kits.map(k => `${k.kit} ${k.quantidade}`).join(', ')}. Serve para conferir o pedido à gráfica e o estoque.` })
  }
  const fam = new Map<string, number>(); for (const p of ped.filter(ehVenda)) { const k = (p.responsavel ?? '').trim().toLowerCase(); if (k) fam.set(k, (fam.get(k) ?? 0) + 1) }
  if (fam.size) out.push({ tom: 'info', titulo: 'Famílias', texto: `${fam.size} famílias compraram. ${[...fam.values()].filter(v => v > 1).length} delas fizeram mais de um pedido. A lista com o nome dos responsáveis, o aluno e os kits de cada escola está no quadro “Famílias que compraram”, com Excel por escola.` })
  if (b.b2b.previsto > 0) out.push({ tom: 'atencao', titulo: 'Carteira B2B', texto: `${brl(contratadoB2B)} contratados e ${b.b2b.vendido > 0 ? `${brl(b.b2b.vendido)} recebidos` : 'nada recebido ainda'}. ${b.b2b.janeiro > 0 ? `Em janeiro vencem ${brl(b.b2b.janeiro)} (${pct1(b.b2b.janeiro / b.b2b.previsto)} da carteira), e os quatro primeiros meses concentram ${pct1(b.b2b.quatroMeses / b.b2b.previsto)}. ` : ''}${b.boletos.resumo.atrasadas > 0 ? `Há ${b.boletos.resumo.atrasadas} boletos vencidos e não pagos, somando ${brl(b.boletos.resumo.emAtraso)}. ` : 'Nenhum boleto está vencido em aberto. '}A cobrança de janeiro é o primeiro teste de adimplência dos ${b.b2b.acordos} acordos.` })
  return out
}

// ── Linhas para o Excel ──────────────────────────────────────────────────────
export const linhasRegua = (b: BiVendas) => b.regua.map(l => ({ Escola: l.escola, Canal: l.canal, 'Alunos previstos': l.alunosPrevistos, 'Alunos que compraram': l.alunosRealizados, 'Previsto (R$)': r2(l.previsto), 'Vendido (R$)': r2(l.vendido), '% do previsto': Math.round(l.pct * 1000) / 10 }))
export const linhasCarrinhosIdade = (b: BiVendas) => b.idade.map(i => ({ Faixa: i.faixa, Carrinhos: i.carrinhos, 'Valor (R$)': i.valor }))
export const linhasInsights = (b: BiVendas) => b.insights.map((i, n) => ({ '#': n + 1, Insight: i.titulo, Leitura: i.texto }))
export const linhasMesesB2B = (b: BiVendas) => b.mesesB2B.map(m => ({ Mês: m.mes.slice(5) + '/' + m.mes.slice(0, 4), 'Previsto (R$)': m.previsto, 'Realizado (R$)': m.realizado }))
export const linhasKits = (b: BiVendas) => b.kits.map(k => ({ Kit: k.kit, Quantidade: k.quantidade }))
export const linhasPagamento = (b: BiVendas) => [...b.meios.map(m => ({ Tipo: 'Meio', Item: m.meio, Pedidos: m.pedidos, '%': Math.round(m.pct * 1000) / 10 })), ...b.parcelas.map(p => ({ Tipo: 'Parcelas no cartão', Item: p.rotulo, Pedidos: p.pedidos, '%': Math.round(p.pct * 1000) / 10 }))]
export const linhasEscolasB2C = (b: BiVendas) => b.escolasB2C.map(l => ({ Escola: l.escola, Pedidos: l.pedidos, 'Vendido (R$)': l.valor, 'Carrinhos abertos': l.abandonados, 'Valor em carrinhos (R$)': l.valorAbandonado, 'Conversão %': l.conversao === null ? '' : Math.round(l.conversao * 1000) / 10, Cancelados: l.cancelados }))


export const linhasBoletos = (b: BiVendas) => b.boletos.lista.map(x => ({ Escola: x.escola, Parcela: `${x.numero}/${x.total}`, Vencimento: x.vencimento.split('-').reverse().join('/'), 'Valor (R$)': x.valor, 'Pago (R$)': x.pago, 'Pago em': x.pagoEm ? x.pagoEm.slice(0, 10).split('-').reverse().join('/') : '', Situação: { paga: 'Pago', parcial: 'Pago em parte', atrasada: 'Vencido', a_vencer: 'A vencer', cancelada: 'Cancelado' }[x.status] }))
export const linhasBoletosEscola = (b: BiVendas) => b.boletos.escolas.map(e => ({ Escola: e.escola, 'Contratado (R$)': e.contratado, 'Pago (R$)': e.pago, 'Vencido (R$)': e.emAtraso, 'A vencer (R$)': e.aVencer, 'Próximo vencimento': e.proximoVenc ? e.proximoVenc.split('-').reverse().join('/') : '', 'Valor do próximo (R$)': e.proximoValor, 'Parcelas pagas': `${e.pagas}/${e.total}` }))
export const linhasBoletosMes = (b: BiVendas) => b.boletos.meses.map(m => ({ Mês: m.mes.slice(5) + '/' + m.mes.slice(0, 4), 'Previsto (R$)': m.previsto, 'Pago (R$)': m.pago, 'Vencido (R$)': m.emAtraso, 'A vencer (R$)': m.aVencer }))

const dataBr = (iso: string) => iso.split('-').reverse().join('/')
export const linhasFamiliasEscola = (f: FamiliasEscola) => f.familias.map(x => ({ Escola: f.escola, Responsável: x.responsavel, Aluno: x.alunos, Kits: x.kits, Pedidos: x.pedidos, 'Total (R$)': x.total, 'Primeira compra': dataBr(x.primeira), 'Última compra': dataBr(x.ultima), Pagamento: x.pagamento }))
export const linhasFamilias = (b: BiVendas) => b.familias.flatMap(linhasFamiliasEscola)
