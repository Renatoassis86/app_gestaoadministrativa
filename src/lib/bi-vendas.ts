// BI de vendas Eskolare (B2B + B2C): monta o modelo da tela a partir dos dados já carregados. Funções puras (testadas em tests/bi-vendas.test.mjs).
import type { Acordo, Parcela } from './vendas-b2b.ts'
import { porMes, resumir } from './vendas-b2b.ts'
import type { Carrinho, Pedido } from './vendas-esk.ts'
import { ehVenda, idadeCarrinhos, porEscolaEsk, porMeio, porParcelas, resumirEsk } from './vendas-esk.ts'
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
  if (fam.size) out.push({ tom: 'info', titulo: 'Famílias', texto: `${fam.size} famílias compraram. ${[...fam.values()].filter(v => v > 1).length} delas fizeram mais de um pedido. Os nomes dos responsáveis e a relação com cada aluno ficam na aba Famílias do Financeiro B2C, restrita a gerente e supervisor, e no Excel exportável.` })
  if (b.b2b.previsto > 0) out.push({ tom: 'atencao', titulo: 'Carteira B2B', texto: `${brl(contratadoB2B)} contratados e ${b.b2b.vendido > 0 ? `${brl(b.b2b.vendido)} recebidos` : 'nada recebido ainda'}. ${b.b2b.janeiro > 0 ? `Em janeiro vencem ${brl(b.b2b.janeiro)} (${pct1(b.b2b.janeiro / b.b2b.previsto)} da carteira), e os quatro primeiros meses concentram ${pct1(b.b2b.quatroMeses / b.b2b.previsto)}. ` : ''}A cobrança de janeiro é o primeiro teste de adimplência dos ${b.b2b.acordos} acordos.` })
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

