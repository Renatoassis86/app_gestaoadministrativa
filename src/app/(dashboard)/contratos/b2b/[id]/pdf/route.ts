import { createClient } from '@/lib/supabase/server'
import { carregarB2B } from '@/lib/b2b-escolas-dados'
import { BLOCOS, calcular, fmtData, fmtMoeda, impedimentosParaValidar, percentualPreenchido, type Campo, type Registro } from '@/lib/b2b-escolas'

export const dynamic = 'force-dynamic'

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')
function mostra(c: Campo, r: Registro): string {
  const v = r[c.chave]
  if (c.tipo === 'arquivo') return r.contrato_anexado ? 'Anexado' : ''
  if (v == null || v === '') return ''
  if (c.tipo === 'moeda') return fmtMoeda(Number(v))
  if (c.tipo === 'data') return fmtData(String(v))
  if (c.tipo === 'pct') return `${String(v).replace('.', ',')}%`
  if (c.tipo === 'simnao') return v ? 'Sim' : 'Não'
  return String(v)
}

// Ficha em página própria, pronta para imprimir ou "Salvar como PDF" (abre a caixa de impressão sozinha).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return new Response('Não autorizado', { status: 401 })
  const { erro, registros } = await carregarB2B(supabase)
  const r = registros.find(x => x.id === id)
  if (erro || !r) return new Response('Escola não encontrada', { status: 404 })
  const calc = calcular(r), imp = impedimentosParaValidar(r), validada = r.status === 'Validado'
  const blocos = BLOCOS.filter(b => b.id !== 'controle').map(b => `
    <h2>${esc(b.titulo)}</h2>
    <table>${b.campos.map(c => { const v = mostra(c, r); return `<tr><th>${esc(c.rotulo)}${c.obrig ? ' *' : ''}</th><td${v ? '' : ' class="v"'}>${v ? esc(v) : 'em branco'}</td></tr>` }).join('')}</table>`).join('')
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Ficha B2B · ${esc(r.escola)}</title>
<style>
 body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:24px;font-size:12px}
 h1{font-size:18px;margin:0 0 2px} h2{font-size:13px;color:#15803d;margin:14px 0 4px;border-bottom:1px solid #bbf7d0;padding-bottom:2px}
 table{width:100%;border-collapse:collapse} th{width:38%;text-align:left;background:#f8fafc;border:1px solid #e2e8f0;padding:3px 6px;font-weight:700}
 td{border:1px solid #e2e8f0;padding:3px 6px} td.v{color:#b91c1c;font-style:italic}
 .sel{display:inline-block;padding:2px 10px;border-radius:99px;font-weight:700;border:1px solid ${validada ? '#86efac' : '#fde68a'};background:${validada ? '#f0fdf4' : '#fffbeb'};color:${validada ? '#15803d' : '#92400e'}}
 .calc td,.calc th{font-size:12px} .dif{color:${calc.diferenca ? '#b91c1c' : '#15803d'};font-weight:700}
 .aviso{margin:8px 0;padding:6px 10px;border:1px solid #fde68a;background:#fffbeb;color:#92400e;border-radius:6px}
 @media print{body{margin:10mm} h2{break-after:avoid} table{break-inside:avoid}}
</style></head><body onload="setTimeout(function(){window.print()},300)">
 <h1>${esc(r.numero ? r.numero + '. ' : '')}${esc(r.escola)}</h1>
 <div>Escolas B2B · Eskolare 2027 &nbsp; <span class="sel">${esc(r.status)}</span> &nbsp; Situação na Eskolare: <b>${esc(r.situacao ?? '—')}</b> &nbsp; Validação: <b>${esc(r.responsavel ?? '—')}</b> &nbsp; Preenchido: <b>${percentualPreenchido(r)}%</b></div>
 ${validada ? '' : `<div class="aviso"><b>Ficha ainda não validada.</b> ${imp.length ? esc(imp.join(' · ')) : ''}</div>`}
 ${blocos}
 <h2>Cálculos</h2>
 <table class="calc">
  <tr><th>Total de kits</th><td>${calc.totalKits}</td></tr>
  <tr><th>Valor do pedido</th><td>${calc.valorPedido > 0 ? fmtMoeda(calc.valorPedido) : '—'}</td></tr>
  <tr><th>Diferença para o contrato</th><td class="dif">${calc.diferenca == null ? 'sem valor do contrato' : fmtMoeda(calc.diferenca)}</td></tr>
  <tr><th>Valor de cada parcela</th><td>${calc.valorParcela ? fmtMoeda(calc.valorParcela) : '—'}</td></tr>
  <tr><th>Datas das parcelas</th><td>${calc.datasParcelas.length ? calc.datasParcelas.map(fmtData).join(' · ') : '—'}</td></tr>
 </table>
 <p style="color:#64748b;margin-top:12px">Gerado em ${new Date().toLocaleString('pt-BR')} · * campo obrigatório para o status Validado.</p>
</body></html>`
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })
}
