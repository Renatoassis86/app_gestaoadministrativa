/*
 * Raspagem das lojas Eskolare (pedidos, famílias, pagamentos, carrinhos abandonados) a partir da aba logada.
 * Como usar: abra https://www.eskolare.com/sellers/fundacao-cidade-viva logado, abra o Console (F12), cole este arquivo e aperte Enter.
 *  - Sem configuração, copia o JSON para a área de transferência (cole em Financeiro > Lojas Eskolare > Atualizar dados).
 *  - Com SYNC_TOKEN (mesmo valor de VENDAS_SYNC_TOKEN no Vercel), envia direto para o app.
 * Só lê dados; não altera nada na Eskolare. Grava só o essencial das famílias: nome do responsável e do aluno (sem CPF, e-mail, telefone ou nascimento).
 */
(async () => {
  const APP = 'https://education.arkosintelligence.com'
  const SYNC_TOKEN = '' // opcional: cole aqui a chave de sincronização
  const BASE = 'https://api.eskolare.com/api/sellers/fundacao-cidade-viva/'
  const token = localStorage['@eskolare/token']
  if (!token) { console.error('Sem sessão na Eskolare: entre na plataforma e rode de novo.'); return }
  const H = { Authorization: 'Token ' + token }
  const get = async p => { const r = await fetch(BASE + p, { headers: H }); if (!r.ok) throw new Error('Eskolare ' + r.status + ' em ' + p); return r.json() }
  const nome = o => o ? [o.firstName, o.lastName].filter(Boolean).join(' ').trim() || null : null

  // Lista paginada: a primeira página dá o total e as demais vêm em paralelo pelo número da página (a API usa page, não offset).
  const todas = async (p, extra = '') => {
    const q = (p.includes('?') ? '&' : '?') + 'limit=100' + extra
    const a = await get(p + q)
    const paginas = Math.ceil(a.count / 100), out = [...a.results]
    for (let i = 1; i < paginas; i += 4) {
      const lote = await Promise.all(Array.from({ length: Math.min(4, paginas - i) }, (_, k) => get(p + q + '&page=' + (i + k + 1))))
      lote.forEach(j => out.push(...j.results))
      console.log(p, out.length + '/' + a.count)
    }
    return out
  }

  const [orders, payments, lines] = await Promise.all([todas('orders/'), todas('payments/'), todas('order-lines/')])

  const pagamento = new Map()  // pedido -> melhor pagamento (autorizado primeiro)
  const reemb = new Map()
  for (const p of payments) {
    const n = p.order && p.order.orderNumber; if (!n) continue
    reemb.set(n, (reemb.get(n) || 0) + Number(p.refundedAmount || 0))
    const atual = pagamento.get(n)
    if (!atual || (p.status === 'authorized' && atual.status !== 'authorized') || (p.status === atual.status && p.dateCreated > atual.dateCreated)) pagamento.set(n, p)
  }
  const kits = new Map()
  for (const l of lines) {
    const n = l.order && l.order.orderNumber, t = l.product && l.product.title; if (!n || !t || l.status === 'canceled') continue
    const lista = kits.get(n) || []; if (!lista.includes(t)) lista.push(t); kits.set(n, lista)
  }

  const pedidos = orders.filter(o => o.type === 'order').map(o => {
    const pg = pagamento.get(o.orderNumber), aluno = o.groups && o.groups[0] && o.groups[0].student
    return {
      numero: o.orderNumber, ciclo: Number(o.cycle), status: o.status, total: Number(o.orderTotal), criado_em: o.dateCreated,
      escola: (o.institutions && o.institutions[0] && o.institutions[0].displayName) || 'Sem escola',
      responsavel: nome(o.customer), aluno: nome(aluno), kit: (kits.get(o.orderNumber) || []).join(' + ') || null,
      meio: pg && pg.paymentMethod ? pg.paymentMethod.group || null : null, parcelas: pg ? pg.installments || 1 : null,
      status_pagamento: pg ? pg.status : null, reembolsado: reemb.get(o.orderNumber) || 0,
    }
  })

  // Carrinhos: abertos com valor = abandonados. A escola vem dos itens (matrícula do aluno).
  const abertos = (await todas('baskets/', '&status=open')).filter(b => Number(b.total) > 0)
  const carrinhos = []
  for (let i = 0; i < abertos.length; i += 8) {
    await Promise.all(abertos.slice(i, i + 8).map(async b => {
      let itens = [], escola = null
      try { itens = (await get('baskets/' + b.uid + '/lines/')).results; const e = itens[0] && itens[0].enrollment; escola = e && e.institution ? e.institution.displayName : null } catch (e) { /* segue sem escola */ }
      carrinhos.push({ uid: b.uid, total: Number(b.total), criado_em: b.dateCreated, atualizado_em_eskolare: b.dateUpdated || null, escola, responsavel: nome(b.siteProfile), itens: itens.length })
    }))
  }
  const enviados = (await get('baskets/?status=submitted&limit=1')).count
  let saldo = null
  try { const s = await get('financial/balance/'); saldo = { disponivel: Number(s.available), aReceber: Number(s.future), bloqueado: Number(s.blocked) } } catch (e) { /* saldo é opcional */ }

  const out = { fonte: 'raspagem', pedidos, carrinhos, meta: { carrinhosEnviados: enviados, carrinhosAbertos: abertos.length, saldo } }
  const vendas = pedidos.filter(p => !['canceled', 'reversed', 'payment-denied'].includes(p.status))
  console.log('Pedidos:', pedidos.length, '| vendas:', vendas.length, '| valor:', vendas.reduce((s, p) => s + p.total, 0).toFixed(2), '| carrinhos abandonados:', carrinhos.length)
  const json = JSON.stringify(out)
  try { await navigator.clipboard.writeText(json); console.log('JSON copiado para a área de transferência.') } catch { window.__vendasEsk = out; console.log('Cópia bloqueada: use window.__vendasEsk') }
  if (SYNC_TOKEN) {
    const r = await fetch(APP + '/api/vendas-esk/sincronizar', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sync-token': SYNC_TOKEN }, body: json })
    console.log('Envio ao app:', r.status, await r.text())
  }
})().catch(e => console.error('Falha na coleta:', e.message))
