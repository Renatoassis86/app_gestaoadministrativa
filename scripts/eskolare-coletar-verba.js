/*
 * Coleta dos indicadores financeiros (verba) da Eskolare a partir da aba logada.
 * Como usar: abra https://www.eskolare.com/sellers/fundacao-cidade-viva logado, abra o Console (F12), cole este arquivo e aperte Enter.
 *  - Sem configuração, copia o JSON para a área de transferência (cole em Financeiro B2C > Verba > Atualizar dados).
 *  - Com SYNC_TOKEN (mesmo valor de VENDAS_SYNC_TOKEN no Vercel), envia direto para o app.
 * Só lê dados; não altera nada na Eskolare. Não depende de baixar planilha.
 */
(async () => {
  const APP = 'https://education.arkosintelligence.com'
  const SYNC_TOKEN = '' // opcional
  const ANO = new Date().getFullYear()
  const RAIZ = 'https://api.eskolare.com/api/sellers/fundacao-cidade-viva/'
  const token = localStorage['@eskolare/token']
  if (!token) { console.error('Sem sessão na Eskolare: entre na plataforma e rode de novo.'); return }
  const H = { Authorization: 'Token ' + token }
  const get = async p => { const r = await fetch(RAIZ + p, { headers: H }); if (!r.ok) throw new Error('Eskolare ' + r.status + ' em ' + p); return r.json() }
  const lista = j => Array.isArray(j) ? j : (j.results || [])
  const n = v => Number(v || 0)

  const conta = lista(await get('financial/accounts/'))[0]
  if (!conta) throw new Error('Conta de pagamento não encontrada')
  const A = 'analytics/financial/accounts/' + conta.uid + '/'
  const linhas = []
  const add = (quadro, chave, metrica, valor) => linhas.push({ quadro, chave, metrica, valor: Math.round(n(valor) * 100) / 100 })

  const s = await get(A + 'balance/')
  add('Saldo', '-', 'Disponível', s.available); add('Saldo', '-', 'Consolidado', s.cleared); add('Saldo', '-', 'Pedidos não faturados', s.invoicing)
  add('Saldo', '-', 'Bloqueado', s.blocked); add('Saldo', '-', 'À compensar', s.future); add('Saldo', '-', 'Resgate solicitado', s.requested)

  for (const ano of [ANO, ANO + 1]) {
    lista(await get(A + 'balance/future/?year=' + ano + '&group_by=month&page_size=100')).forEach(m => {
      add('Saldo a receber', m.date, 'Crédito', m.credit); add('Saldo a receber', m.date, 'Débito', m.debit)
      add('Saldo a receber', m.date, 'Saldo', m.balance); add('Saldo a receber', m.date, '% acumulada', m.accumulatedPercentage)
    })
    lista(await get(A + 'cash-flow/?year=' + ano + '&group_by=month&page_size=100')).forEach(m => {
      add('Fluxo de caixa', m.date, 'Autorizado', m.authorized); add('Fluxo de caixa', m.date, 'Disponível', m.available)
    })
  }
  lista(await get(A + 'commission/?year=' + ANO + '&group_by=month')).forEach(c => {
    add('Comissões', c.receiptAccountName, 'Consolidada', c.cleared); add('Comissões', c.receiptAccountName, 'Futura', c.future)
  })
  for (const ciclo of [ANO - 1, ANO]) {
    lista(await get('analytics/charts/payments/?cycle=' + ciclo + '&group_by=month')).forEach(m => {
      add('Pagamentos aprovados', m.date, 'Qtd autorizados', m.countAuthorized); add('Pagamentos aprovados', m.date, 'Qtd não autorizados', m.countNotAuthorized)
      add('Pagamentos aprovados', m.date, 'Total autorizado', m.totalAuthorized); add('Pagamentos aprovados', m.date, 'Total não autorizado', m.totalNotAuthorized)
    })
  }
  // o mesmo mês pode vir em dois ciclos: fica o último valor de cada quadro, chave e métrica
  const unicas = [...new Map(linhas.map(l => [l.quadro + '|' + l.chave + '|' + l.metrica, l])).values()]

  const out = { origem: 'tela', escopo: 'geral', linhas: unicas }
  console.log('Linhas coletadas:', unicas.length, '| disponível:', s.available, '| à compensar:', s.future)
  const json = JSON.stringify(out)
  try { await navigator.clipboard.writeText(json); console.log('JSON copiado para a área de transferência.') } catch { window.__verba = out; console.log('Cópia bloqueada: use window.__verba') }
  if (SYNC_TOKEN) {
    const r = await fetch(APP + '/api/verba-esk/sincronizar', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sync-token': SYNC_TOKEN }, body: json })
    console.log('Envio ao app:', r.status, await r.text())
  }
})().catch(e => console.error('Falha na coleta:', e.message))
