import test from 'node:test'
import assert from 'node:assert/strict'
import { validarPayloadVerba, lerNumeroBR, lerData, lerImportacao, posicaoAtual, tabelaAtual, serieHistorica, linhasPosicao, linhasSerie, nomesDeQuadros } from '../src/lib/verba-esk.ts'

const R = (coletado_em, quadro, chave, metrica, valor, extra = {}) => ({ coletado_em, origem: 'tela', escopo: 'geral', quadro, chave, metrica, valor, ...extra })
const base = [
  R('2027-01-01T10:00:00Z', 'Saldo', '-', 'Disponível', 23031.59),
  R('2027-01-08T10:00:00Z', 'Saldo', '-', 'Disponível', 30000),
  R('2027-01-08T09:00:00Z', 'Saldo', '-', 'Disponível', 29000),
  R('2027-01-08T10:00:00Z', 'Comissões', 'Escola A', 'Futura', 100),
  R('2027-01-08T10:00:00Z', 'Comissões', 'Escola A', 'Consolidada', 10),
  R('2027-01-08T10:00:00Z', 'Comissões', 'Escola B', 'Futura', 50),
  R('2027-01-08T10:00:00Z', 'Outro quadro', '-', 'X', 1),
]

test('valida payload e recusa valores e datas inválidos', () => {
  assert.ok('payload' in validarPayloadVerba({ origem: 'tela', escopo: 'geral', linhas: [{ quadro: 'Saldo', chave: '-', metrica: 'Disponível', valor: 1 }] }))
  assert.match(validarPayloadVerba({ origem: 'x', linhas: [] }).erro, /origem/)
  assert.match(validarPayloadVerba({ origem: 'tela', linhas: [] }).erro, /vazio/)
  assert.match(validarPayloadVerba({ origem: 'tela', linhas: [{ quadro: 'Saldo', chave: '-', metrica: 'M', valor: NaN }] }).erro, /valor/)
  assert.match(validarPayloadVerba({ origem: 'tela', linhas: [{ quadro: 'Saldo', chave: '-', metrica: 'M', valor: 1, coletado_em: 'ontem' }] }).erro, /data/)
  assert.match(validarPayloadVerba({ origem: 'tela', escopo: 'zzz', linhas: [{}] }).erro, /escopo/)
})

test('lê números no formato brasileiro', () => {
  assert.equal(lerNumeroBR('R$ 1.234,56'), 1234.56)
  assert.equal(lerNumeroBR('1234.56'), 1234.56)
  assert.equal(lerNumeroBR('1.234.567'), 1234567)
  assert.equal(lerNumeroBR('20,9%'), 20.9)
  assert.equal(lerNumeroBR(7), 7)
  assert.equal(lerNumeroBR('abc'), null)
  assert.equal(lerNumeroBR(''), null)
})

test('lê datas dd/mm/aaaa e ISO, e recusa datas impossíveis', () => {
  assert.equal(lerData('08/01/2027').slice(0, 10), '2027-01-08')
  assert.equal(lerData('2027-01-08').slice(0, 10), '2027-01-08')
  assert.equal(lerData('31/02/2027'), null)
  assert.equal(lerData('amanhã'), null)
})

test('importação mapeia colunas com nomes variados e aponta linhas ruins', () => {
  const { linhas, erros } = lerImportacao([
    { Quadro: 'Comissões', Escola: 'Escola A', 'Métrica': 'Futura', Valor: 'R$ 1.000,50', Data: '05/01/2027', Canal: 'B2B' },
    { Quadro: 'Comissões', Escola: 'Escola B', 'Métrica': 'Futura', Valor: 'sem valor' },
    { Quadro: 'Saldo', 'Métrica': 'Disponível', Valor: 5 },
  ])
  assert.equal(linhas.length, 2)
  assert.deepEqual({ ...linhas[0], coletado_em: linhas[0].coletado_em.slice(0, 10) }, { quadro: 'Comissões', chave: 'Escola A', metrica: 'Futura', valor: 1000.5, escopo: 'b2b', coletado_em: '2027-01-05' })
  assert.equal(linhas[1].chave, '-')
  assert.equal(linhas[1].escopo, 'geral')
  assert.equal(erros.length, 1)
  assert.match(erros[0], /Linha 3/)
})

test('importação recusa escopo desconhecido', () => {
  const { linhas, erros } = lerImportacao([{ Quadro: 'Q', 'Métrica': 'M', Valor: 1, Escopo: 'lua' }])
  assert.equal(linhas.length, 0)
  assert.match(erros[0], /escopo/)
})

test('posição atual pega o valor mais recente de cada item', () => {
  const p = posicaoAtual(base, 'Saldo')
  assert.equal(p.length, 1)
  assert.equal(p[0].valor, 30000)
})

test('tabela atual vira uma linha por item e uma coluna por métrica', () => {
  const t = tabelaAtual(base, 'Comissões')
  assert.deepEqual(t.metricas.sort(), ['Consolidada', 'Futura'])
  assert.equal(t.linhas.length, 2)
  assert.deepEqual(t.linhas[0], { chave: 'Escola A', valores: { Futura: 100, Consolidada: 10 } })
  assert.deepEqual(linhasPosicao(base, 'Comissões')[1], { Item: 'Escola B', Futura: 50, Consolidada: '' })
})

test('série histórica guarda a última coleta de cada dia', () => {
  const s = serieHistorica(base, 'Saldo', 'Disponível', '-')
  assert.deepEqual(s, [{ data: '2027-01-01', valor: 23031.59 }, { data: '2027-01-08', valor: 30000 }])
})

test('Excel da série lista toda coleta em ordem de data', () => {
  const l = linhasSerie(base, 'Saldo')
  assert.equal(l.length, 3)
  assert.equal(l[0]['Data da coleta'], '01/01/2027')
  assert.equal(l[2].Valor, 30000)
  assert.equal(l[0].Origem, 'Tela da Eskolare')
})

test('quadros conhecidos vêm na ordem da tela e os novos depois', () => {
  assert.deepEqual(nomesDeQuadros(base), ['Saldo', 'Comissões', 'Outro quadro'])
})

import { valorAtual, somaMetrica, ranking, porChave, cicloAtual } from '../src/lib/verba-esk.ts'

test('leitura para o painel principal: valor, soma, ranking, meses e ciclo', () => {
  assert.equal(valorAtual(base, 'Comissões', 'Escola A', 'Futura'), 100)
  assert.equal(valorAtual(base, 'Comissões', 'Escola Z', 'Futura'), undefined)
  assert.equal(somaMetrica(base, 'Comissões', 'Futura'), 150)
  assert.equal(somaMetrica(base, 'Nada', 'Futura'), undefined)
  assert.deepEqual(ranking(base, 'Comissões', 'Futura', 1), [{ chave: 'Escola A', valor: 100 }])
  const m = [R('2027-01-08T10:00:00Z', 'Vendas por mês', '2027-02', 'V', 2), R('2027-01-08T10:00:00Z', 'Vendas por mês', '2027-01', 'V', 1)]
  assert.deepEqual(porChave(m, 'Vendas por mês', 'V').map(x => x.chave), ['2027-01', '2027-02'])
  const g = [R('2027-01-08T10:00:00Z', 'Geral', '2026', 'V', 1), R('2027-01-08T10:00:00Z', 'Geral', '2027', 'V', 2)]
  assert.equal(cicloAtual(g, 'Geral'), '2027')
  assert.equal(cicloAtual(base, 'Comissões'), undefined)
})
