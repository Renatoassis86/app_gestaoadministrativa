// Rodar: npm run test:b2b
import test from 'node:test'
import assert from 'node:assert/strict'
import { calcular, adicionarMeses, impedimentosParaValidar, alertaPrazo, diasAte, erroDeFormato, CAMPO, percentualPreenchido, telefoneValido } from '../src/lib/b2b-escolas.ts'

test('datas das parcelas: mesmo dia dos meses seguintes, sem estourar o mês curto', () => {
  assert.equal(adicionarMeses('2027-01-31', 1), '2027-02-28')
  assert.equal(adicionarMeses('2027-01-10', 12), '2028-01-10')
  assert.deepEqual(calcular({ num_parcelas: 3, primeira_parcela: '2026-12-10' }).datasParcelas, ['2026-12-10', '2027-01-10', '2027-02-10'])
})

test('valor do pedido, diferença para o contrato e parcela', () => {
  const r = { k_inf2: 10, k_inf3: 10, k_1ano: 5, k_2ano: 4, k_3ano: 1, esp_qtd: 2, p_infantil: 1000, p_1ano: 1200, p_2a5: 1100, p_especial: 400, valor_contrato: 30000, num_parcelas: 4 }
  const c = calcular(r)
  assert.equal(c.totalKits, 32)
  assert.equal(c.valorPedido, 20 * 1000 + 5 * 1200 + 5 * 1100 + 2 * 400)
  assert.equal(c.diferenca, c.valorPedido - 30000)
  assert.equal(c.valorParcela, c.valorPedido / 4)
  assert.equal(calcular({ ...r, valor_contrato: c.valorPedido }).diferenca, 0)
  assert.equal(calcular({ k_inf2: 3 }).semPrecoParaKits, true)
})

test('formato: CNPJ, CEP, telefone e e-mail', () => {
  assert.ok(erroDeFormato(CAMPO('cnpj'), '11.222.333/0001-82'))
  assert.equal(erroDeFormato(CAMPO('cnpj'), '11.222.333/0001-81'), null)
  assert.ok(erroDeFormato(CAMPO('cep'), '5703585'))
  assert.equal(erroDeFormato(CAMPO('cep'), '57035-858'), null)
  assert.ok(erroDeFormato(CAMPO('portal_email'), 'sem-arroba'))
  assert.equal(telefoneValido('82993118182'), true)
  assert.equal(telefoneValido('99311818'), false)
  assert.equal(erroDeFormato(CAMPO('cnpj'), ''), null)
})

test('só valida com obrigatórios completos e diferença zero', () => {
  assert.ok(impedimentosParaValidar({}).length > 0)
  const ok = { escola: 'X', cnpj: '11.222.333/0001-81', razao_social: 'X', nome_plataforma: 'X', inscricao_estadual: 'não tem', cep: '57035-858', rua: 'R', numero_end: '1', bairro: 'B', cidade: 'C', uf: 'AL',
    portal_nome: 'A', portal_email: 'a@b.co', portal_telefone: '82993118182', fin_nome: 'F', fin_email: 'f@b.co', fin_telefone: '8233334444', rec_nome: 'R', rec_telefone: '82993118182',
    valor_contrato: 1000, num_parcelas: 4, primeira_parcela: '2027-01-10', forma_pagamento: 'Boleto', k_inf2: 1, p_infantil: 1000, contrato_anexado: true }
  assert.deepEqual(impedimentosParaValidar(ok), [])
  assert.equal(percentualPreenchido(ok), 100)
  assert.ok(impedimentosParaValidar({ ...ok, valor_contrato: 900 }).some(m => m.includes('Diferença')))
  assert.ok(impedimentosParaValidar({ ...ok, contrato_anexado: false }).some(m => m.includes('em branco')))
})

test('alerta quando a 1ª parcela vence em menos de 15 dias e não está validada', () => {
  const hoje = new Date(2026, 11, 3)
  assert.equal(diasAte('2026-12-10', hoje), 7)
  assert.ok(alertaPrazo({ primeira_parcela: '2026-12-10', status: 'A validar' }, hoje))
  assert.equal(alertaPrazo({ primeira_parcela: '2026-12-10', status: 'Validado' }, hoje), null)
  assert.equal(alertaPrazo({ primeira_parcela: '2027-01-10', status: 'A validar' }, hoje), null)
  assert.ok(alertaPrazo({ primeira_parcela: '2026-12-01', status: 'Em validação' }, hoje))
})
