import test from 'node:test'
import assert from 'node:assert/strict'
import {
  validarPayloadEsk, filtrarEsk, resumirEsk, porEscolaEsk, porMesEsk, porMeio, porParcelas, idadeCarrinhos,
  linhasFamilias, linhasCancelamentos, linhasCarrinhos, linhasEscolas, FILTRO_ESK_VAZIO,
} from '../src/lib/vendas-esk.ts'

const ped = (o = {}) => ({ numero: 'A1', ciclo: 2027, status: 'delivered', total: 1000, criado_em: '2026-12-10T12:00:00-03:00', escola: 'Escola X', responsavel: 'Maria Silva', aluno: 'Joao Silva', kit: 'Kit 1', meio: 'creditCard', parcelas: 6, status_pagamento: 'authorized', reembolsado: 0, ...o })
const car = (o = {}) => ({ uid: 'c1', total: 500, criado_em: '2026-12-01T10:00:00-03:00', atualizado_em_eskolare: '2026-12-01T10:00:00-03:00', escola: 'Escola X', responsavel: 'Ana', itens: 1, ...o })
const meta = { carrinhosEnviados: 10, carrinhosAbertos: 1, saldo: null }

test('valida payload, rejeita pedido repetido e meta ausente', () => {
  assert.ok('payload' in validarPayloadEsk({ fonte: 'raspagem', pedidos: [ped()], carrinhos: [car()], meta }))
  assert.match(validarPayloadEsk({ fonte: 'raspagem', pedidos: [ped(), ped()], carrinhos: [], meta }).erro, /repetido/)
  assert.match(validarPayloadEsk({ fonte: 'raspagem', pedidos: [ped()], carrinhos: [] }).erro, /meta/)
  assert.match(validarPayloadEsk({ fonte: 'x', pedidos: [ped()], carrinhos: [], meta }).erro, /fonte/)
})

test('resumo separa venda, cancelado, recusado e carrinho abandonado', () => {
  const P = [ped({ numero: '1' }), ped({ numero: '2', status: 'canceled' }), ped({ numero: '3', status: 'payment-denied' }), ped({ numero: '4', status: 'payment-pending', total: 500 })]
  const r = resumirEsk(P, [car()])
  assert.equal(r.pedidos, 4); assert.equal(r.vendas, 2); assert.equal(r.valorVendas, 1500)
  assert.equal(r.confirmadoValor, 1000); assert.equal(r.pendenteValor, 500)
  assert.equal(r.cancelados, 1); assert.equal(r.recusados, 1); assert.equal(r.taxaCancelamento, 0.25)
  assert.equal(r.conversao, 2 / 3); assert.equal(r.valorAbandonado, 500)
})

test('resumo vazio não divide por zero', () => {
  const r = resumirEsk([], [])
  assert.equal(r.ticket, null); assert.equal(r.conversao, null); assert.equal(r.taxaCancelamento, null)
})

test('por escola: ticket, cancelamento, conversão e meios', () => {
  const P = [ped({ numero: '1', meio: 'pix' }), ped({ numero: '2', total: 2000 }), ped({ numero: '3', status: 'canceled', total: 300 }), ped({ numero: '4', escola: 'Escola Y', meio: 'pix' })]
  const L = porEscolaEsk(P, [car(), car({ uid: 'c2', escola: 'Escola Z', total: 50 })])
  const x = L.find(e => e.escola === 'Escola X')
  assert.equal(x.valor, 3000); assert.equal(x.ticket, 1500); assert.equal(x.cancelados, 1); assert.equal(x.taxaCancelamento, 1 / 3)
  assert.equal(x.abandonados, 1); assert.equal(x.conversao, 2 / 3); assert.equal(x.pixPct, 1 / 2) // só vendas válidas entram no mix de meios
  assert.equal(L.find(e => e.escola === 'Escola Z').vendas, 0)
  assert.equal(L[0].escola, 'Escola X') // ordena por valor
})

test('filtros: ciclo, escola, período e busca por família', () => {
  const P = [ped({ numero: '1' }), ped({ numero: '2', ciclo: 2026 }), ped({ numero: '3', escola: 'Escola Y', responsavel: 'Carlos' }), ped({ numero: '4', criado_em: '2026-11-01T10:00:00-03:00' })]
  const C = [car(), car({ uid: 'c2', escola: 'Escola Y' })]
  assert.equal(filtrarEsk(P, C, FILTRO_ESK_VAZIO).pedidos.length, 3)
  assert.equal(filtrarEsk(P, C, { ...FILTRO_ESK_VAZIO, ciclo: 0 }).pedidos.length, 4)
  assert.equal(filtrarEsk(P, C, { ...FILTRO_ESK_VAZIO, escolas: ['Escola Y'] }).carrinhos.length, 1)
  assert.equal(filtrarEsk(P, C, { ...FILTRO_ESK_VAZIO, de: '2026-12-01' }).pedidos.length, 2)
  assert.equal(filtrarEsk(P, C, { ...FILTRO_ESK_VAZIO, busca: 'carlos' }).pedidos.length, 1)
})

test('mês, meio de pagamento e parcelas', () => {
  const P = [ped({ numero: '1' }), ped({ numero: '2', meio: 'pix', parcelas: 1 }), ped({ numero: '3', criado_em: '2026-11-05T10:00:00-03:00', parcelas: 12 })]
  assert.deepEqual(porMesEsk(P).map(m => [m.mes, m.pedidos]), [['2026-11', 1], ['2026-12', 2]])
  assert.deepEqual(porMeio(P).map(m => m.meio), ['Cartão de crédito', 'Pix'])
  assert.deepEqual(porParcelas(P).map(p => p.rotulo), ['6x', '12x'])
})

test('idade dos carrinhos por faixa', () => {
  const agora = Date.parse('2026-12-31T12:00:00-03:00')
  const f = idadeCarrinhos([car({ atualizado_em_eskolare: '2026-12-31T08:00:00-03:00' }), car({ uid: 'b', atualizado_em_eskolare: '2026-12-25T08:00:00-03:00' }), car({ uid: 'c', atualizado_em_eskolare: '2026-10-01T08:00:00-03:00' })], agora)
  assert.deepEqual(f.map(x => x.carrinhos), [1, 1, 0, 1])
})

test('linhas do Excel trazem nome da família só nas listas de famílias, cancelamentos e carrinhos', () => {
  const P = [ped(), ped({ numero: '2', status: 'canceled' })]
  assert.equal(linhasFamilias(P).length, 1); assert.equal(linhasFamilias(P)[0].Responsável, 'Maria Silva')
  assert.equal(linhasCancelamentos(P).length, 1)
  assert.equal(linhasCarrinhos([car()], Date.parse('2026-12-31T12:00:00-03:00'))[0]['Dias parado'], 30)
  assert.ok(!('Responsável' in linhasEscolas(porEscolaEsk(P, []))[0]))
})
