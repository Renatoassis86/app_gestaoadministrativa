'use client'

import Link from 'next/link'
import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { buscarDadosNaPlataforma, criarB2B, type RelatorioBusca } from '@/lib/b2b-escolas-actions'
import { RESPONSAVEIS, SITUACOES, STATUS, alertaPrazo, calcular, diasAte, fmtData, fmtMoeda, obrigatoriosEmBranco, percentualPreenchido, rotuloCurto, type Registro } from '@/lib/b2b-escolas'

export const COR_STATUS: Record<string, { fg: string; bg: string; bd: string }> = {
  'A validar': { fg: '#475569', bg: '#f8fafc', bd: '#e2e8f0' }, 'Em validação': { fg: '#1d4ed8', bg: '#eff6ff', bd: '#bfdbfe' },
  'Validado': { fg: '#15803d', bg: '#f0fdf4', bd: '#86efac' }, 'Com pendência': { fg: '#b45309', bg: '#fffbeb', bd: '#fde68a' },
}
const sel: React.CSSProperties = { padding: '.4rem .6rem', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: '.8rem', background: '#fff' }
const th: React.CSSProperties = { padding: '.55rem .6rem', fontSize: '.7rem', fontWeight: 700, color: '#334155', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', whiteSpace: 'nowrap', position: 'sticky', top: 0 }
const td: React.CSSProperties = { padding: '.5rem .6rem', borderBottom: '1px solid #eef2f7', fontSize: '.8rem', whiteSpace: 'nowrap' }

export function B2BLista({ registros }: { registros: Registro[] }) {
  const router = useRouter()
  const [pend, start] = useTransition()
  const [fStatus, setFStatus] = useState(''); const [fResp, setFResp] = useState(''); const [fSit, setFSit] = useState('')
  const [asc, setAsc] = useState(true); const [erro, setErro] = useState('')
  const [buscando, startBusca] = useTransition()
  const [relatorio, setRelatorio] = useState<RelatorioBusca[] | null>(null)
  const buscar = () => {
    if (!confirm('Buscar na plataforma (cadastro da escola, contrato, formulários, previsão de pedidos e ficha Eskolare) o que já sabemos de cada escola?\n\nSó campos em branco serão preenchidos, ficam em amarelo (a conferir) e continuam editáveis.')) return
    startBusca(async () => {
      const res = await buscarDadosNaPlataforma()
      if (!res.ok) { setErro(res.error ?? 'Erro na busca'); return }
      setErro(''); setRelatorio(res.relatorio ?? []); router.refresh()
    })
  }

  const linhas = useMemo(() => {
    const l = registros.filter(r => (!fStatus || r.status === fStatus) && (!fResp || (fResp === '—' ? !r.responsavel : r.responsavel === fResp)) && (!fSit || (fSit === '—' ? !r.situacao : r.situacao === fSit)))
    return l.sort((a, b) => {
      const x = a.primeira_parcela ?? '9999', y = b.primeira_parcela ?? '9999'
      return (asc ? 1 : -1) * (x < y ? -1 : x > y ? 1 : (a.numero ?? 0) - (b.numero ?? 0))
    })
  }, [registros, fStatus, fResp, fSit, asc])
  const alertas = registros.filter(r => alertaPrazo(r))
  const nova = () => {
    const n = prompt('Nome da escola:'); if (!n?.trim()) return
    start(async () => { const r = await criarB2B(n); setErro(r.ok ? '' : r.error ?? 'Erro'); router.refresh() })
  }
  return (
    <section>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.75rem', alignItems: 'center', marginBottom: '.9rem' }}>
        <div>
          <h2 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>Cadastro Eskolare · cobrança por boleto <span style={{ fontSize: '.68rem', fontWeight: 900, letterSpacing: '.06em', color: '#fff', background: '#dc2626', borderRadius: 999, padding: '.15rem .65rem', verticalAlign: 'middle' }}>URGENTE</span></h2>
          <p style={{ fontSize: '.78rem', color: '#64748b', margin: '.15rem 0 0' }}>Clique na escola para abrir a ficha com todos os dados do cadastro no Portal de vendas B2B da Eskolare, o contrato e a logo. Em <strong style={{ color: '#b91c1c' }}>vermelho</strong> o que falta. O pedido e os boletos só são gerados (pelo Renato) depois do status “Validado”.</p>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: '.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <button onClick={buscar} disabled={buscando} style={{ ...sel, fontWeight: 800, cursor: buscando ? 'wait' : 'pointer', background: '#16a34a', color: '#fff', borderColor: '#16a34a' }}>{buscando ? 'Buscando…' : '🔎 Buscar dados na plataforma'}</button>
          <Link href="/contratos/b2b/pendencias" style={{ ...sel, textDecoration: 'none', color: '#b45309', fontWeight: 700, borderColor: '#fde68a', background: '#fffbeb' }}>Painel de pendências</Link>
          <a href="/contratos/b2b/exportar" style={{ ...sel, textDecoration: 'none', color: '#15803d', fontWeight: 700, borderColor: '#bbf7d0', background: '#f0fdf4' }}>⬇ Lote em Excel</a>
          <button onClick={nova} disabled={pend} style={{ padding: '.45rem 1rem', borderRadius: 9999, border: 'none', background: '#16a34a', color: '#fff', fontWeight: 700, fontSize: '.8rem', cursor: 'pointer' }}>+ Escola</button>
        </div>
      </div>
      {erro && <p style={{ color: '#991b1b', fontSize: '.82rem' }}>{erro}</p>}
      {relatorio && (
        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 12, padding: '.6rem .9rem', marginBottom: '.9rem', fontSize: '.78rem', color: '#14532d', maxHeight: 260, overflow: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800 }}><span>Resultado da busca (só campos em branco; entram em amarelo, a conferir)</span><button onClick={() => setRelatorio(null)} style={{ border: 'none', background: 'none', cursor: 'pointer', fontWeight: 800 }}>fechar ×</button></div>
          {relatorio.map(x => (
            <details key={x.escola} style={{ marginTop: 4 }}>
              <summary style={{ cursor: 'pointer' }}><strong>{x.escola}</strong>: {x.preenchidos.length} campo(s) preenchido(s) · {x.vinculo}{x.ignorados.length ? ` · ${x.ignorados.length} ignorado(s)` : ''}</summary>
              <ul style={{ margin: '.2rem 0 .3rem 1.1rem', padding: 0 }}>
                {x.preenchidos.map((p, i) => <li key={i}>{p.campo}: <strong>{p.valor}</strong> <span style={{ color: '#64748b' }}>({p.fonte})</span></li>)}
                {x.ignorados.map((p, i) => <li key={`i${i}`} style={{ color: '#b45309' }}>{p}</li>)}
              </ul>
            </details>
          ))}
        </div>
      )}
      {alertas.length > 0 && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, padding: '.7rem .9rem', marginBottom: '.9rem', fontSize: '.8rem', color: '#991b1b' }}>
          <strong>Atenção ao prazo:</strong>
          <ul style={{ margin: '.3rem 0 0 1rem', padding: 0 }}>{alertas.map(r => <li key={r.id}><Link href={`/contratos/b2b/${r.id}`} style={{ color: '#991b1b', fontWeight: 700 }}>{r.escola}</Link>: {alertaPrazo(r)}</li>)}</ul>
        </div>
      )}
      <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', marginBottom: '.8rem' }}>
        <select value={fStatus} onChange={e => setFStatus(e.target.value)} style={sel}><option value="">Todos os status</option>{STATUS.map(s => <option key={s}>{s}</option>)}</select>
        <select value={fResp} onChange={e => setFResp(e.target.value)} style={sel}><option value="">Todos os responsáveis</option>{RESPONSAVEIS.map(s => <option key={s}>{s}</option>)}<option value="—">Sem responsável</option></select>
        <select value={fSit} onChange={e => setFSit(e.target.value)} style={sel}><option value="">Todas as situações</option>{SITUACOES.map(s => <option key={s}>{s}</option>)}<option value="—">Sem situação</option></select>
        <span style={{ alignSelf: 'center', fontSize: '.78rem', color: '#64748b' }}>{linhas.length} de {registros.length} escolas</span>
      </div>
      <div style={{ overflow: 'auto', maxHeight: '68vh', border: '1px solid #e2e8f0', borderRadius: 12, background: '#fff' }}>
        <table style={{ borderCollapse: 'separate', borderSpacing: 0, width: '100%' }}>
          <thead><tr>
            {['Nº', 'Escola', 'Situação na Eskolare', 'Responsável', 'Status', '% preenchido', 'Contrato', 'Logo', 'O que falta (obrigatório)'].map(h => <th key={h} style={th}>{h}</th>)}
            <th style={{ ...th, cursor: 'pointer' }} onClick={() => setAsc(!asc)} title="Ordenar">1ª parcela {asc ? '▲' : '▼'}</th>
            <th style={{ ...th, textAlign: 'right' }}>Valor do pedido</th><th style={{ ...th, textAlign: 'right' }}>Diferença p/ contrato</th>
          </tr></thead>
          <tbody>
            {linhas.map(r => {
              const c = calcular(r), faltam = obrigatoriosEmBranco(r).filter(f => f.tipo !== 'arquivo'), pct = percentualPreenchido(r), cor = COR_STATUS[r.status] ?? COR_STATUS['A validar'], al = alertaPrazo(r)
              return (
                <tr key={r.id}>
                  <td style={td}>{r.numero ?? '—'}</td>
                  <td style={{ ...td, fontWeight: 700 }}><Link href={`/contratos/b2b/${r.id}`} style={{ color: '#0f172a' }}>{r.escola}</Link></td>
                  <td style={td}>{r.situacao ?? <span style={{ color: '#94a3b8' }}>—</span>}</td>
                  <td style={td}>{r.responsavel ?? <span style={{ color: '#94a3b8' }}>—</span>}</td>
                  <td style={td}><span style={{ fontSize: '.7rem', fontWeight: 800, padding: '.15rem .55rem', borderRadius: 999, color: cor.fg, background: cor.bg, border: `1px solid ${cor.bd}` }}>{r.status}</span></td>
                  <td style={td}><div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><div style={{ width: 70, height: 8, background: '#f1f5f9', borderRadius: 6 }}><div style={{ width: `${pct}%`, height: 8, borderRadius: 6, background: pct === 100 ? '#16a34a' : '#f59e0b' }} /></div><span style={{ fontSize: '.74rem' }}>{pct}%</span></div></td>
                  <td style={{ ...td, fontWeight: 800, color: r.contrato_anexado ? '#15803d' : '#b91c1c', background: r.contrato_anexado ? undefined : '#fef2f2' }}>{r.contrato_anexado ? '✓ anexado' : 'anexar'}</td>
                  <td style={{ ...td, fontWeight: 800, color: r.logo_enviada ? '#15803d' : '#b91c1c', background: r.logo_enviada ? undefined : '#fef2f2' }}>{r.logo_enviada ? '✓ enviada' : 'anexar'}</td>
                  <td style={{ ...td, whiteSpace: 'normal', minWidth: 260, fontSize: '.72rem', color: '#b91c1c', background: faltam.length ? '#fef2f2' : undefined }}>{faltam.length ? `${faltam.length}: ${faltam.map(rotuloCurto).join(', ')}` : <span style={{ color: '#15803d', fontWeight: 800 }}>nada falta</span>}</td>
                  <td style={{ ...td, color: al ? '#b91c1c' : undefined, fontWeight: al ? 800 : undefined }} title={al ?? undefined}>{fmtData(r.primeira_parcela) || '—'}{al ? ' ⚠' : ''}</td>
                  <td style={{ ...td, textAlign: 'right' }}>{c.valorPedido > 0 ? fmtMoeda(c.valorPedido) : '—'}</td>
                  <td style={{ ...td, textAlign: 'right', fontWeight: 700, color: c.diferenca == null ? '#94a3b8' : c.diferenca !== 0 ? '#b91c1c' : '#15803d' }}>{c.diferenca == null ? 'sem valor do contrato' : fmtMoeda(c.diferenca)}</td>
                </tr>
              )
            })}
            {linhas.length === 0 && <tr><td colSpan={13} style={{ ...td, color: '#64748b' }}>Nenhuma escola encontrada.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  )
}
