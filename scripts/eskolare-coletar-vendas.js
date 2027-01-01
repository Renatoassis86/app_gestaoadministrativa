/*
 * Raspagem das vendas B2B da Eskolare (acordos + parcelas) a partir da aba logada.
 * Como usar: abra https://www.eskolare.com/sellers/fundacao-cidade-viva logado, abra o Console (F12), cole este arquivo e aperte Enter.
 *  - Sem configuração, ele só mostra o resumo e copia o JSON para a área de transferência (para colar na tela Financeiro > Vendas B2B).
 *  - Com SYNC_TOKEN (mesmo valor de VENDAS_SYNC_TOKEN no Vercel), ele envia direto para o app.
 * É o gêmeo, em JavaScript puro, de src/lib/eskolare-vendas-api.ts (que fará o mesmo pela API, no servidor). Só lê dados; não altera nada na Eskolare.
 */
(async () => {
  const APP = 'https://education.arkosintelligence.com'
  const SYNC_TOKEN = '' // opcional: cole aqui a chave de sincronização
  const BASE = 'https://api.eskolare.com/api/sellers/fundacao-cidade-viva/'
  const token = localStorage['@eskolare/token']
  if (!token) { console.error('Sem sessão na Eskolare: entre na plataforma e rode de novo.'); return }
  const H = { Authorization: 'Token ' + token }
  const get = async p => { const r = await fetch(BASE + p, { headers: H }); if (!r.ok) throw new Error('Eskolare ' + r.status + ' em ' + p); return r.json() }
  const cent = v => Math.round(v * 100)

  const acordos = (await get('sales-agreements/?limit=200')).results.filter(a => a.type === 'b2b')
  // Parcelas reais: cada pagamento de pedido do tipo contrato (vencimento, valor e situação vêm da própria Eskolare).
  const lerTodas = async p => {
    const a = await get(p + '?limit=100'), out = [...a.results], n = Math.ceil(a.count / 100)
    for (let i = 2; i <= n; i += 4) (await Promise.all(Array.from({ length: Math.min(4, n - i + 1) }, (_, k) => get(p + '?limit=100&page=' + (i + k))))).forEach(j => out.push(...j.results))
    return out
  }
  const pagamentos = (await lerTodas('payments/')).filter(p => p.order && p.order.type === 'contract' && p.isActive && p.order.saleAgreement)
  const do_acordo = new Map()
  for (const p of pagamentos) { const c = p.order.saleAgreement.code || p.order.saleAgreement; (do_acordo.get(c) || do_acordo.set(c, []).get(c)).push(p) }

  const out = { fonte: 'raspagem', acordos: [], parcelas: [] }
  for (const a of acordos) {
    const pedidos = (await get('sales-agreements/' + a.code + '/orders/?limit=50')).results.filter(p => p.status !== 'canceled')
    const pedido = pedidos[0] || null
    out.acordos.push({
      codigo: a.code, escola: (a.partnership.institution && a.partnership.institution.displayName) || a.partnership.displayName || a.code, ciclo: a.cycle,
      status_acordo: a.status, alunos_previstos: a.plannedStudents, alunos_realizados: a.performedStudents,
      valor_contratado: Number(a.plannedSales), valor_realizado: Number(a.performedSales),
      pedido_numero: pedido ? pedido.orderNumber : null, pedido_status: pedido ? pedido.status : null,
    })
    for (const p of (do_acordo.get(a.code) || []).sort((x, y) => x.code.localeCompare(y.code))) {
      const pago = p.status === 'authorized' ? Number(p.totalCapturedAmount || p.total) : 0
      out.parcelas.push({ acordo_codigo: a.code, numero: Number(p.code.split('-').pop()), vencimento: p.dueDate.slice(0, 10), valor_previsto: Number(p.total), valor_pago: pago, pago_em: p.status === 'authorized' && p.authDate ? p.authDate.slice(0, 10) : null, cancelada: false })
    }
  }

  const soma = k => out.acordos.filter(a => a.status_acordo === 'active').reduce((s, a) => s + a[k], 0)
  console.log('Acordos B2B:', out.acordos.length, '| parcelas:', out.parcelas.length, '| contratado (ativos):', soma('valor_contratado').toFixed(2), '| realizado:', soma('valor_realizado').toFixed(2))
  const json = JSON.stringify(out)
  try { await navigator.clipboard.writeText(json); console.log('JSON copiado para a área de transferência.') } catch { window.__vendasB2B = out; console.log('Cópia bloqueada: use window.__vendasB2B') }
  if (SYNC_TOKEN) {
    const r = await fetch(APP + '/api/vendas-b2b/sincronizar', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sync-token': SYNC_TOKEN }, body: json })
    console.log('Envio ao app:', r.status, await r.text())
  }
})().catch(e => console.error('Falha na coleta:', e.message))
