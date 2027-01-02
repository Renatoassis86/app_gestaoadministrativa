import test from 'node:test'
import assert from 'node:assert/strict'
import { montarBi, norm, kitsVendidos, acordosPorEscola } from '../src/lib/bi-vendas.ts'

const R = (chave, metrica, valor) => ({ coletado_em: '2027-01-01T10:00:00Z', origem: 'tela', escopo: 'geral', quadro: 'Acordos por escola', chave, metrica, valor })
const retratos = [
  R('Escola Cristã Trinum', 'Vendas previstas', 1000), R('Escola Cristã Trinum', 'Vendas realizadas', 400), R('Escola Cristã Trinum', 'Alunos previstos', 10), R('Escola Cristã Trinum', 'Alunos realizados', 4),
  R('ESCOLA ZOE', 'Vendas previstas', 500), R('ESCOLA ZOE', 'Vendas realizadas', 0), R('ESCOLA ZOE', 'Alunos previstos', 5), R('ESCOLA ZOE', 'Alunos realizados', 0),
  R('ESCOLA GAUSS', 'Vendas previstas', 2000), R('ESCOLA GAUSS', 'Vendas realizadas', 0), R('ESCOLA GAUSS', 'Alunos previstos', 20), R('ESCOLA GAUSS', 'Alunos realizados', 0),
]
const acordos = [
  { codigo: 'SAT-1', escola: 'Escola Gauss', ciclo: 2027, status_acordo: 'active', alunos_previstos: 20, alunos_realizados: 0, valor_contratado: 2000, valor_realizado: 0, pedido_numero: null, pedido_status: null, fonte: 'api', atualizado_em: null },
  { codigo: 'SAT-2', escola: 'Logos School', ciclo: 2027, status_acordo: 'pending', alunos_previstos: 7, alunos_realizados: 0, valor_contratado: 700, valor_realizado: 0, pedido_numero: null, pedido_status: null, fonte: 'api', atualizado_em: null },
]
const parcelas = [{ acordo_codigo: 'SAT-1', numero: 1, vencimento: '2027-01-11', valor_previsto: 1000, valor_pago: 0, pago_em: null, cancelada: false }, { acordo_codigo: 'SAT-1', numero: 2, vencimento: '2027-02-11', valor_previsto: 1000, valor_pago: 0, pago_em: null, cancelada: false }]
const P = (n, total, extra = {}) => ({ numero: n, ciclo: 2027, status: 'invoiced', total, criado_em: '2026-12-30T10:00:00Z', escola: 'Escola Cristã Trinum', responsavel: 'A', aluno: 'B', kit: 'Kit Paideia Infantil III', meio: 'creditCard', parcelas: 6, status_pagamento: 'authorized', reembolsado: 0, ...extra })
const pedidos = [P('1', 400), P('2', 100, { kit: 'Kit Paideia Infantil IV + Kit Paideia 1º Ano', meio: 'pix', parcelas: 1 }), P('3', 50, { status: 'canceled' })]
const carrinhos = [{ uid: 'c1', total: 300, criado_em: '2026-12-31T10:00:00Z', atualizado_em_eskolare: '2026-12-31T10:00:00Z', escola: 'ESCOLA ZOE', responsavel: 'X', itens: 1 }]
const agora = Date.parse('2027-01-01T12:00:00Z')

test('norm tira acento e caixa', () => assert.equal(norm('Escola Cristã  Trinum'), 'escola crista trinum'))

test('separa B2B de B2C e soma os totais', () => {
  const b = montarBi({ acordos, parcelas, pedidos, carrinhos, retratos, hoje: '2027-01-01', agora })
  assert.equal(b.b2b.acordos, 1); assert.equal(b.b2c.acordos, 2)
  assert.equal(b.b2b.previsto, 2000); assert.equal(b.b2c.previsto, 1500); assert.equal(b.b2c.vendido, 400)
  assert.equal(b.total.previsto, 3500); assert.equal(b.total.vendido, 400); assert.equal(b.total.falta, 3100)
  assert.ok(Math.abs(b.total.pct - 400 / 3500) < 1e-9)
  assert.equal(b.regua[0].escola, 'Escola Gauss')
})

test('acordo pendente fica fora do B2B', () => {
  const b = montarBi({ acordos, parcelas, pedidos, carrinhos, retratos, hoje: '2027-01-01', agora })
  assert.ok(!b.regua.some(l => l.escola === 'Logos School'))
})

test('B2B: janeiro e quatro primeiros meses', () => {
  const b = montarBi({ acordos, parcelas, pedidos, carrinhos, retratos, hoje: '2027-01-01', agora })
  assert.equal(b.b2b.janeiro, 1000); assert.equal(b.b2b.quatroMeses, 2000); assert.equal(b.b2b.primeiraParcela, '2027-01-11')
})

test('kits: separa combos e ordena por série', () => {
  const k = kitsVendidos(pedidos)
  assert.deepEqual(k.map(x => x.kit), ['Infantil III', 'Infantil IV', '1º ano'])
  assert.ok(k.every(x => x.quantidade === 1))
})

test('carrinhos, cancelamento e pagamento', () => {
  const b = montarBi({ acordos, parcelas, pedidos, carrinhos, retratos, hoje: '2027-01-01', agora })
  assert.equal(b.funil.carrinhos, 1); assert.equal(b.funil.valorCarrinhos, 300); assert.equal(b.cancel.cancelados, 1)
  assert.equal(b.meios.find(m => m.meio === 'Pix').pedidos, 1)
  assert.equal(b.idade[1].carrinhos, 1)
  assert.ok(b.insights.length >= 4)
})

test('sem dados de acordos B2C não quebra', () => {
  const b = montarBi({ acordos: [], parcelas: [], pedidos: [], carrinhos: [], retratos: [], hoje: '2027-01-01', agora })
  assert.equal(b.temAcordosB2C, false); assert.equal(b.total.previsto, 0); assert.equal(b.total.pct, 0); assert.deepEqual(acordosPorEscola([]), [])
})

test('boletos B2B: pago, vencido e a vencer por mes e por escola', () => {
  const ac = [{ codigo: 'SAT-1', escola: 'Escola Gauss', ciclo: 2027, status_acordo: 'active', alunos_previstos: 20, alunos_realizados: 0, valor_contratado: 3000, valor_realizado: 1000, pedido_numero: null, pedido_status: null, fonte: 'api', atualizado_em: null }]
  const pa = [
    { acordo_codigo: 'SAT-1', numero: 1, vencimento: '2027-01-11', valor_previsto: 1000, valor_pago: 1000, pago_em: '2027-01-10T10:00:00Z', cancelada: false },
    { acordo_codigo: 'SAT-1', numero: 2, vencimento: '2027-02-11', valor_previsto: 1000, valor_pago: 0, pago_em: null, cancelada: false },
    { acordo_codigo: 'SAT-1', numero: 3, vencimento: '2027-03-11', valor_previsto: 1000, valor_pago: 0, pago_em: null, cancelada: false },
  ]
  const b = montarBi({ acordos: ac, parcelas: pa, pedidos: [], carrinhos: [], retratos: [], hoje: '2027-02-20', agora })
  const r = b.boletos.resumo
  assert.equal(r.contratado, 3000); assert.equal(r.recebido, 1000); assert.equal(r.emAtraso, 1000); assert.equal(r.aVencer, 1000); assert.equal(r.pagas, 1); assert.equal(r.atrasadas, 1)
  assert.equal(b.boletos.meses.length, 3); assert.equal(b.boletos.meses[1].emAtraso, 1000)
  assert.equal(b.boletos.escolas[0].proximoVenc, '2027-03-11'); assert.equal(b.boletos.lista[0].status, 'paga')
})

test('familias que compraram por escola', () => {
  const b = montarBi({ acordos: [], parcelas: [], pedidos, carrinhos: [], retratos, hoje: '2027-01-01', agora })
  assert.equal(b.familias.length, 1); assert.equal(b.familias[0].escola, 'Escola Cristã Trinum')
  assert.equal(b.familias[0].pedidos, 2); assert.equal(b.familias[0].total, 500)
  assert.equal(b.familias[0].familias.length, 1); assert.ok(b.familias[0].familias[0].kits.includes('Infantil III')); assert.equal(b.familias[0].familias[0].pedidos, 2)
})
