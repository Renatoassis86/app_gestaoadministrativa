// Rodar: npm run test:vendas   (Node 22.18+/24 executa TypeScript direto)
import test from 'node:test'
import assert from 'node:assert/strict'
import { statusParcela, resumir, porMes, porEscola, filtrar, FILTROS_VAZIOS, hojeBrasilia, fmtMes } from '../src/lib/vendas-b2b.ts'

const ac = (codigo, escola, valor, extra = {}) => ({ codigo, escola, ciclo: 2027, status_acordo: 'active', alunos_previstos: 10, alunos_realizados: 0, valor_contratado: valor, valor_realizado: 0, pedido_numero: null, pedido_status: 'payment-pending', fonte: 'carga', atualizado_em: null, ...extra })
const pc = (acordo_codigo, numero, vencimento, valor_previsto, valor_pago = 0, extra = {}) => ({ acordo_codigo, numero, vencimento, valor_previsto, valor_pago, pago_em: null, cancelada: false, ...extra })

test('status da parcela', () => {
  assert.equal(statusParcela(pc('A', 1, '2027-01-11', 100), '2026-12-31'), 'a_vencer')
  assert.equal(statusParcela(pc('A', 1, '2027-01-11', 100), '2027-01-12'), 'atrasada')
  assert.equal(statusParcela(pc('A', 1, '2027-01-11', 100, 100), '2027-02-01'), 'paga')
  assert.equal(statusParcela(pc('A', 1, '2027-02-11', 100, 40), '2027-01-01'), 'parcial')
  assert.equal(statusParcela(pc('A', 1, '2027-01-11', 100, 0, { cancelada: true }), '2027-02-01'), 'cancelada')
})

test('resumo: nada venceu, realizado zero, sem base de aderência', () => {
  const a = [ac('A', 'Escola A', 200)]
  const p = [pc('A', 1, '2027-01-11', 100), pc('A', 2, '2027-02-10', 100)]
  const r = resumir(a, p, '2026-12-31')
  assert.equal(r.contratado, 200); assert.equal(r.realizado, 0); assert.equal(r.previstoAteHoje, 0)
  assert.equal(r.aderencia, null); assert.equal(r.aReceber, 200); assert.equal(r.aVencer30, 100); assert.equal(r.emAtraso, 0)
})

test('resumo: previsto x realizado e atraso', () => {
  const a = [ac('A', 'Escola A', 300)]
  const p = [pc('A', 1, '2027-01-11', 100, 100), pc('A', 2, '2027-02-10', 100, 0), pc('A', 3, '2027-03-10', 100, 0)]
  const r = resumir(a, p, '2027-02-20')
  assert.equal(r.previstoAteHoje, 200); assert.equal(r.realizado, 100); assert.equal(r.aderencia, 0.5)
  assert.equal(r.emAtraso, 100); assert.equal(r.parcelasAtrasadas, 1); assert.equal(r.parcelasPagas, 1)
})

test('por mês acumula previsto e realizado', () => {
  const p = [pc('A', 1, '2027-01-11', 100, 100), pc('A', 2, '2027-02-10', 100, 50), pc('B', 1, '2027-01-15', 50)]
  const m = porMes(p)
  assert.deepEqual(m.map(x => x.mes), ['2027-01', '2027-02'])
  assert.equal(m[0].previsto, 150); assert.equal(m[0].realizado, 100); assert.equal(m[1].previstoAcum, 250); assert.equal(m[1].realizadoAcum, 150)
  assert.equal(fmtMes('2027-01'), 'jan/27')
})

test('por escola: situação', () => {
  const a = [ac('A', 'A', 100), ac('B', 'B', 100, { status_acordo: 'pending' }), ac('C', 'C', 100)]
  const p = [pc('A', 1, '2027-01-11', 100), pc('C', 1, '2027-01-11', 100, 100)]
  const l = Object.fromEntries(porEscola(a, p, '2027-01-20').map(x => [x.codigo, x.situacao]))
  assert.equal(l.A, 'atrasada'); assert.equal(l.B, 'sem_pedido'); assert.equal(l.C, 'quitada')
  const h = Object.fromEntries(porEscola(a, p, '2026-12-31').map(x => [x.codigo, x.situacao]))
  assert.equal(h.A, 'aguardando')
})

test('filtros: escola, período, status e pendentes', () => {
  const a = [ac('A', 'Colégio Gauss', 100), ac('B', 'Escola Luz', 100, { status_acordo: 'pending' })]
  const p = [pc('A', 1, '2027-01-11', 50), pc('A', 2, '2027-03-10', 50), pc('B', 1, '2027-01-11', 100)]
  assert.equal(filtrar(a, p, FILTROS_VAZIOS, '2026-12-31').acordos.length, 1)
  assert.equal(filtrar(a, p, { ...FILTROS_VAZIOS, incluirPendentes: true }, '2026-12-31').acordos.length, 2)
  assert.equal(filtrar(a, p, { ...FILTROS_VAZIOS, busca: 'gaus' }, '2026-12-31').acordos[0].codigo, 'A')
  assert.equal(filtrar(a, p, { ...FILTROS_VAZIOS, ate: '2027-02-01' }, '2026-12-31').parcelas.length, 1)
  assert.equal(filtrar(a, p, { ...FILTROS_VAZIOS, status: ['atrasada'] }, '2027-02-01').parcelas.length, 1)
})

test('hoje em Brasília', () => {
  assert.equal(hojeBrasilia(new Date('2027-01-01T02:00:00Z')), '2026-12-31')
})

import { validarPayload, alocarRealizado } from '../src/lib/vendas-b2b-sync.ts'

test('sync: validação do corpo', () => {
  const ok = { fonte: 'raspagem', acordos: [{ codigo: 'SAT-46FWC8R', escola: 'A', ciclo: 2027, status_acordo: 'active', alunos_previstos: 1, alunos_realizados: 0, valor_contratado: 100, valor_realizado: 0, pedido_numero: null, pedido_status: null }], parcelas: [{ acordo_codigo: 'SAT-46FWC8R', numero: 1, vencimento: '2027-01-11', valor_previsto: 100, valor_pago: 0, pago_em: null, cancelada: false }] }
  assert.ok('payload' in validarPayload(ok))
  assert.ok('erro' in validarPayload({ ...ok, fonte: 'x' }))
  assert.ok('erro' in validarPayload({ ...ok, parcelas: [{ ...ok.parcelas[0], acordo_codigo: 'SAT-ZZZZZZ9' }] }))
  assert.ok('erro' in validarPayload({ ...ok, parcelas: [{ ...ok.parcelas[0], vencimento: '11/01/2027' }] }))
  assert.ok('erro' in validarPayload({ ...ok, parcelas: [ok.parcelas[0], ok.parcelas[0]] }))
  assert.ok('erro' in validarPayload(null))
})

test('sync: realizado distribuído da parcela mais antiga para a mais nova', () => {
  const ps = [1, 2, 3].map(n => pc('A', n, `2027-0${n}-10`, 100))
  const r = alocarRealizado(ps, 150)
  assert.deepEqual(r.map(p => p.valor_pago), [100, 50, 0])
  assert.deepEqual(alocarRealizado(ps, 0).map(p => p.valor_pago), [0, 0, 0])
  assert.deepEqual(alocarRealizado(ps, 999).map(p => p.valor_pago), [100, 100, 100])
})

import { montarPayload } from '../src/lib/eskolare-vendas-api.ts'

test('API: monta acordos e parcelas a partir das respostas da Eskolare', () => {
  const e = {
    acordos: [
      { code: 'SAT-AAAAAA1', cycle: 2027, status: 'active', type: 'b2b', plannedStudents: 10, plannedSales: '1000.00', performedStudents: 0, performedSales: '250.00', partnership: { institution: { displayName: 'Escola A' } } },
      { code: 'SAT-BBBBBB2', cycle: 2027, status: 'pending', type: 'b2b', plannedStudents: 5, plannedSales: '500.00', performedStudents: 0, performedSales: '0.00', partnership: { displayName: 'Escola B' } },
      { code: 'SAT-CCCCCC3', cycle: 2027, status: 'active', type: 'b2c', plannedStudents: 5, plannedSales: '9.00', performedStudents: 0, performedSales: '0.00', partnership: { displayName: 'B2C' } },
    ],
    pedidosPorAcordo: { 'SAT-AAAAAA1': [{ orderNumber: '1-01', orderTotal: '46000.00', status: 'canceled' }, { orderNumber: '2-01', orderTotal: '1000.00', status: 'payment-pending' }] },
    contratos: [{ orderNumber: '2-01', templateLabel: 'MODELO A' }],
    modelos: [{ label: 'MODELO A', paymentTemplates: [{ referenceDate: '2027-03-10T12:00:00-03:00', pricePercent: '0.3333' }, { referenceDate: '2027-01-11T12:00:00-03:00', pricePercent: '0.3333' }, { referenceDate: '2027-02-10T12:00:00-03:00', pricePercent: '0.3334' }] }],
  }
  const p = montarPayload(e, 'api')
  assert.equal(p.acordos.length, 2)
  assert.equal(p.acordos[0].pedido_numero, '2-01')
  assert.deepEqual(p.parcelas.map(x => x.vencimento), ['2027-01-11', '2027-02-10', '2027-03-10'])
  assert.equal(p.parcelas.reduce((s, x) => s + x.valor_previsto, 0).toFixed(2), '1000.00')
  assert.equal(p.parcelas[0].valor_pago, 250)
  assert.equal(p.parcelas[1].valor_pago, 0)
  assert.ok('payload' in validarPayload(p))
})
