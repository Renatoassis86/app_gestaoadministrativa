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
  // soma valores que se repetem na mesma chave e métrica (ex.: várias aprovações do mesmo solicitante)
  const somas = new Map()
  const add2 = (quadro, chave, metrica, valor) => {
    const k = quadro + '|' + chave + '|' + metrica, atual = somas.get(k)
    if (atual) atual.valor = Math.round((atual.valor + n(valor)) * 100) / 100
    else { const l = { quadro, chave, metrica, valor: Math.round(n(valor) * 100) / 100 }; somas.set(k, l); linhas.push(l) }
  }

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
  // ── Vendas, pagamentos, inadimplência e acordos (mesmos números dos painéis Indicadores da Eskolare) ──
  const AN = 'analytics/'
  const ciclos = [ANO - 1, ANO]
  const tenta = async (nome, f) => { try { await f() } catch (e) { console.warn('Quadro ignorado (' + nome + '):', e.message) } }
  const MEIO = { billing_note: 'Boleto', credit_card: 'Cartão de crédito', pix: 'Pix', debit_card: 'Cartão de débito' }

  await tenta('Geral', async () => {
    for (const c of ciclos) {
      const g = await get(AN + 'general-dashboard/?group_by=month&cycle=' + c), o = await get(AN + 'orders/?cycle=' + c), k = String(c)
      add('Geral', k, 'Vendas totais', g.totalSales); add('Geral', k, 'Ticket médio', g.averageTicket); add('Geral', k, 'Qtd pedidos', g.totalOrders)
      add('Geral', k, 'Qtd clientes', g.countCustomer); add('Geral', k, 'Qtd alunos', g.countStudent); add('Geral', k, 'Qtd escolas com venda', g.countInstitution)
      add('Geral', k, 'Qtd itens', g.countItems); add('Geral', k, 'Qtd carrinhos abandonados', g.countAbandonedBasket); add('Geral', k, 'Valor carrinhos abandonados', g.totalAbandonedBasket)
      add('Geral', k, 'Nota média', g.avgScore); add('Geral', k, 'Pedidos gerados (qtd)', o.countGeneral); add('Geral', k, 'Pedidos gerados (valor)', o.totalGeneral)
      add('Geral', k, 'Pedidos não pagos (qtd)', o.countUnpaid); add('Geral', k, 'Pedidos não pagos (valor)', o.totalUnpaid)
      add('Geral', k, 'Pedidos revertidos (qtd)', o.countReverted); add('Geral', k, 'Pedidos revertidos (valor)', o.totalReverted)
    }
  })
  await tenta('Vendas por mês', async () => {
    for (const c of ciclos) lista(await get(AN + 'charts/orders/?cycle=' + c + '&group_by=month')).forEach(m => {
      add('Vendas por mês', m.date, 'Qtd pedidos gerados', m.countGeneral); add('Vendas por mês', m.date, 'Valor pedidos gerados', m.totalGeneral)
      add('Vendas por mês', m.date, 'Qtd autorizados', m.countAuthorized); add('Vendas por mês', m.date, 'Valor autorizado', m.totalAuthorized)
      add('Vendas por mês', m.date, 'Qtd revertidos', m.countReverted); add('Vendas por mês', m.date, 'Valor revertido', m.totalReverted)
    })
  })
  await tenta('Pagamentos', async () => {
    const q = '?cycle=' + ANO + '&group_by=month'
    lista(await get(AN + 'payments-methods-index/' + q)).forEach(m => { const k = MEIO[m.paymentMethod] || m.paymentMethod; add('Pagamentos por meio', k, 'Qtd autorizados', m.countAuthorized); add('Pagamentos por meio', k, 'Valor autorizado', m.totalAuthorized) })
    lista(await get(AN + 'payments-installments-index/' + q)).forEach(m => { const k = m.paymentInstallment + 'x'; add('Pagamentos por parcelas', k, 'Qtd autorizados', m.countAuthorized); if (m.totalAuthorized !== undefined) add('Pagamentos por parcelas', k, 'Valor autorizado', m.totalAuthorized) })
    lista(await get(AN + 'payments-brands-index/' + q)).forEach(m => { add('Pagamentos por bandeira', m.paymentBrand, 'Qtd autorizados', m.countAuthorized); if (m.totalAuthorized !== undefined) add('Pagamentos por bandeira', m.paymentBrand, 'Valor autorizado', m.totalAuthorized) })
    const a = await get(AN + 'payments-approval-index/' + q), k = String(ANO)
    add('Aprovação de pagamentos', k, 'Qtd autorizados', a.countAuthorized); add('Aprovação de pagamentos', k, 'Qtd não autorizados', a.countNotAuthorized)
    add('Aprovação de pagamentos', k, 'Valor autorizado', a.totalAuthorized); add('Aprovação de pagamentos', k, 'Valor não autorizado', a.totalNotAuthorized)
    lista(await get(AN + 'institutions-dashboard-success-rate/?cycle=' + ANO + '&group_by=month&page_size=1000')).forEach(e => {
      const k2 = e.displayName
      add('Conversão por escola', k2, 'Pedidos pagos', e.totalPaid); add('Conversão por escola', k2, 'Pedidos não pagos', e.totalUnpaid)
      add('Conversão por escola', k2, 'Pedidos negados', e.totalDenied); add('Conversão por escola', k2, 'Total de pedidos', e.total); add('Conversão por escola', k2, 'Taxa de sucesso %', e.purchaseSuccessRate)
    })
  })
  await tenta('Inadimplência B2B', async () => {
    const d = await get(AN + 'overdue/sales-agreements-dashboard/?group_by=month&cycle=' + ANO), k = String(ANO)
    add('Inadimplência B2B', k, 'Valor em atraso', d.totalOverdueAmount); add('Inadimplência B2B', k, 'Ticket médio em atraso', d.averageOverdueTicket)
    add('Inadimplência B2B', k, 'Qtd escolas em atraso', d.overdueInstitutionsCount); add('Inadimplência B2B', k, 'Qtd escolas com acordo', d.allInstitutionsCount)
    const r = await get(AN + 'overdue/sales-agreements-risk-distributions/')
    for (const [nome, rot] of [['healthy', 'Saudável'], ['sporadic', 'Esporádico'], ['chronic', 'Crônico']]) { add('Risco de inadimplência B2B', rot, 'Qtd escolas', r[nome].count); add('Risco de inadimplência B2B', rot, '% das escolas', r[nome].percentage) }
  })
  await tenta('Acordos', async () => {
    const q = '?group_by=month&cycle=' + ANO
    const d = await get(AN + 'sales-agreements-dashboard/' + q), k = String(ANO)
    add('Acordos de vendas', k, 'Qtd acordos', d.countSaleAgreement); add('Acordos de vendas', k, 'Alunos previstos', d.sumPlannedStudents); add('Acordos de vendas', k, 'Vendas previstas', d.totalPlannedSales)
    add('Acordos de vendas', k, 'Alunos realizados', d.sumPerformedStudents); add('Acordos de vendas', k, 'Vendas realizadas', d.totalPerformedSales)
    add('Acordos de vendas', k, '% vendas realizadas', d.percentageSales); add('Acordos de vendas', k, '% alunos realizados', d.percentageStudents)
    lista(await get(AN + 'sales-agreements-institutions-dashboard/' + q)).forEach(e => {
      const k2 = e.institution.displayName
      add('Acordos por escola', k2, 'Alunos previstos', e.sumPlannedStudents); add('Acordos por escola', k2, 'Vendas previstas', e.totalPlannedSales)
      add('Acordos por escola', k2, 'Alunos realizados', e.sumPerformedStudents); add('Acordos por escola', k2, 'Vendas realizadas', e.totalPerformedSales); add('Acordos por escola', k2, '% vendas realizadas', e.percentageSales)
    })
    lista(await get(AN + 'sales-agreements-grades-dashboard/' + q)).forEach(e => {
      const k2 = e.grade.name + (e.grade.parent ? ' (' + e.grade.parent.name + ')' : '')
      add('Acordos por série', k2, 'Alunos previstos', e.sumPlannedStudents); add('Acordos por série', k2, 'Vendas previstas', e.totalPlannedSales)
      add('Acordos por série', k2, 'Alunos realizados', e.sumPerformedStudents); add('Acordos por série', k2, 'Vendas realizadas', e.totalPerformedSales)
    })
    lista(await get(AN + 'sales-agreements-products-dashboard/' + q)).forEach(e => {
      const k2 = e.product.title
      add('Acordos por produto', k2, 'Qtd prevista', e.sumPlannedQuantity); add('Acordos por produto', k2, 'Qtd realizada', e.sumPerformedQuantity)
      add('Acordos por produto', k2, 'Vendas previstas', e.totalPlannedSalesAmount); add('Acordos por produto', k2, 'Vendas realizadas', e.totalPerformedSalesAmount)
    })
  })
  await tenta('Reembolsos', async () => {
    const a = await get('payments/?limit=100'), pags = [...a.results], nPag = Math.ceil(a.count / 100)
    for (let i = 2; i <= nPag; i += 4) (await Promise.all(Array.from({ length: Math.min(4, nPag - i + 1) }, (_, k) => get('payments/?limit=100&page=' + (i + k))))).forEach(j => pags.push(...j.results))
    const re = pags.filter(p => n(p.refundedAmount) > 0), cb = (await get('chargebacks/?limit=1')).count
    add('Reembolsos e contestações', '-', 'Qtd reembolsos', re.length); add('Reembolsos e contestações', '-', 'Valor reembolsado', re.reduce((t, p) => t + n(p.refundedAmount), 0))
    add('Reembolsos e contestações', '-', 'Qtd contestações (chargebacks)', cb)
  })
  // o mesmo mês pode vir em dois ciclos: fica o último valor de cada quadro, chave e métrica
  await tenta('Carrinhos abandonados', async () => {
    const r = await get(AN + 'abandoned-baskets-indicators/?page=1&page_size=100')
    add('Carrinhos abandonados', '-', 'Valor abandonado (GMV)', r.totalGmvAbandoned); add('Carrinhos abandonados', '-', 'Valor recuperado (GMV)', r.totalGmvRecoveredAttributed)
    add('Carrinhos abandonados', '-', 'Qtd carrinhos abandonados', r.totalAbandonedBaskets); add('Carrinhos abandonados', '-', 'Qtd carrinhos recuperados', r.totalRecoveredAttributedBaskets)
    add('Carrinhos abandonados', '-', '% abandono', r.totalAbandonmentRate); add('Carrinhos abandonados', '-', '% recuperação', r.totalRecoveryRate)
    const d = await get(AN + 'abandoned-baskets-dashboard/?page=1&page_size=100')
    const ROT = { open: 'Aberto', abandoned: 'Abandonado', paid: 'Pago', lost: 'Perdido', notPaid: 'Não pago', recovered: 'Recuperado' }
    for (const [k, rot] of Object.entries(ROT)) if (d[k]) { add('Carrinhos por situação', rot, 'Valor', d[k].total); add('Carrinhos por situação', rot, 'Qtd alunos', d[k].countStudents); add('Carrinhos por situação', rot, 'Qtd pedidos', d[k].countOrders) }
  })
  await tenta('Informe anual', async () => {
    for (const ano of ciclos) {
      const j = await get('financial/income-report/' + ano + '/'), k = String(ano)
      const soma = f => (j.accounts || []).reduce((t, a) => t + n(f(a)), 0)
      add('Informe anual', k, 'Saldo do ano anterior', soma(a => a.previousYear && a.previousYear.balance)); add('Informe anual', k, 'Créditos', soma(a => a.currentYear.credits))
      add('Informe anual', k, 'Custos e comissões', soma(a => a.currentYear.costsAndCommissions)); add('Informe anual', k, 'Saques', soma(a => a.currentYear.withdrawals))
      add('Informe anual', k, 'Chargebacks', soma(a => a.currentYear.chargebacks)); add('Informe anual', k, 'Saldo no fim do ano', soma(a => a.currentYear.balance)); add('Informe anual', k, 'Saldo futuro', soma(a => a.currentYear.futureBalance))
      add('Informe anual', k, 'Notas fiscais da plataforma (valor)', (j.platformInvoices || []).reduce((t, x) => t + n(x.invoiceAmount), 0))
      add('Informe anual', k, 'Notas fiscais de comissão (valor)', (j.commissionInvoices || []).reduce((t, x) => t + n(x.invoiceAmount), 0))
    }
  })
  await tenta('Aprovações de comissionamento', async () => {
    const a = await get('financial/commission-invoices/?page=1&page_size=100&ordering=-date_created'), todas2 = [...a.results]
    for (let i = 2; i <= Math.ceil(a.count / 100); i++) todas2.push(...(await get('financial/commission-invoices/?page=' + i + '&page_size=100&ordering=-date_created')).results)
    for (const c of todas2) { const k = (c.requestedBy && c.requestedBy.displayName) || 'Sem solicitante', st = c.statusDisplay || c.status; add2('Aprovações de comissionamento', k, 'Qtd ' + st, 1); add2('Aprovações de comissionamento', k, 'Valor ' + st, c.amount) }
  })
  await tenta('Avaliações', async () => {
    for (const c of ciclos) {
      const a = await get('platform-reviews/?page=1&page_size=100&cycle=' + c), rs = [...a.results]
      for (let i = 2; i <= Math.ceil(a.count / 100); i++) rs.push(...(await get('platform-reviews/?page=' + i + '&page_size=100&cycle=' + c)).results)
      const nota = rs.filter(r => r.score !== null && r.score !== undefined && r.score !== ''), k = String(c)
      if (!nota.length) continue
      const pro = nota.filter(r => n(r.score) >= 9).length, det = nota.filter(r => n(r.score) <= 6).length
      add('Avaliações', k, 'Qtd avaliações', nota.length); add('Avaliações', k, 'Nota média', nota.reduce((t, r) => t + n(r.score), 0) / nota.length)
      add('Avaliações', k, '% promotores', pro / nota.length * 100); add('Avaliações', k, '% detratores', det / nota.length * 100); add('Avaliações', k, 'NPS', (pro - det) / nota.length * 100)
      if (c === ANO) {
        const por = new Map()
        for (const r of nota) { const e = (r.institutions && r.institutions[0] && (r.institutions[0].displayName || r.institutions[0].name)) || 'Sem escola'; const x = por.get(e) || []; x.push(n(r.score)); por.set(e, x) }
        por.forEach((v, e) => { add('Avaliações por escola', e, 'Qtd avaliações', v.length); add('Avaliações por escola', e, 'Nota média', v.reduce((t, x) => t + x, 0) / v.length) })
      }
    }
  })
  await tenta('Suporte', async () => {
    const g = await get(AN + 'support/tickets-general-dashboard/?cycle=' + ANO), k = String(ANO)
    for (const [campo, rot] of [['countGeneral', 'Qtd chamados'], ['countSolved', 'Qtd resolvidos'], ['countClosed', 'Qtd encerrados'], ['countNew', 'Qtd novos'], ['countOpen', 'Qtd abertos'], ['countPending', 'Qtd pendentes'], ['countOnHold', 'Qtd em espera']]) add('Suporte (Eskolare Desk)', k, rot, g[campo])
  })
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
