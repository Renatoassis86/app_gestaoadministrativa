'use client'

import Link from 'next/link'
import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { criarB2B } from '@/lib/b2b-escolas-actions'
import { RESPONSAVEIS, SITUACOES, STATUS, alertaPrazo, calcular, fmtData, fmtMoeda, percentualPreenchido, type Registro } from '@/lib/b2b-escolas'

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
          <h2 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>Escolas B2B · Eskolare 2027</h2>
          <p style={{ fontSize: '.78rem', color: '#64748b', margin: '.15rem 0 0' }}>Validação dos dados de cada escola antes do cadastro no Portal de vendas B2B. O pedido e os boletos só são gerados (pelo Renato) depois do status “Validado”.</p>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: '.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <Link href="/contratos/b2b/pendencias" style={{ ...sel, textDecoration: 'none', color: '#b45309', fontWeight: 700, borderColor: '#fde68a', background: '#fffbeb' }}>Painel de pendências</Link>
          <a href="/contratos/b2b/exportar" style={{ ...sel, textDecoration: 'none', color: '#15803d', fontWeight: 700, borderColor: '#bbf7d0', background: '#f0fdf4' }}>⬇ Lote em Excel</a>
          <button onClick={nova} disabled={pend} style={{ padding: '.45rem 1rem', borderRadius: 9999, border: 'none', background: '#16a34a', color: '#fff', fontWeight: 700, fontSize: '.8rem', cursor: 'pointer' }}>+ Escola</button>
        </div>
      </div>
      {erro && <p style={{ color: '#991b1b', fontSize: '.82rem' }}>{erro}</p>}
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
            {['Nº', 'Escola', 'Situação na Eskolare', 'Responsável', 'Status', '% preenchido'].map(h => <th key={h} style={th}>{h}</th>)}
            <th style={{ ...th, cursor: 'pointer' }} onClick={() => setAsc(!asc)} title="Ordenar">1ª parcela {asc ? '▲' : '▼'}</th>
            <th style={{ ...th, textAlign: 'right' }}>Valor do pedido</th><th style={{ ...th, textAlign: 'right' }}>Diferença p/ contrato</th>
          </tr></thead>
          <tbody>
            {linhas.map(r => {
              const c = calcular(r), pct = percentualPreenchido(r), cor = COR_STATUS[r.status] ?? COR_STATUS['A validar'], al = alertaPrazo(r)
              return (
                <tr key={r.id}>
                  <td style={td}>{r.numero ?? '—'}</td>
                  <td style={{ ...td, fontWeight: 700 }}><Link href={`/contratos/b2b/${r.id}`} style={{ color: '#0f172a' }}>{r.escola}</Link></td>
                  <td style={td}>{r.situacao ?? <span style={{ color: '#94a3b8' }}>—</span>}</td>
                  <td style={td}>{r.responsavel ?? <span style={{ color: '#94a3b8' }}>—</span>}</td>
                  <td style={td}><span style={{ fontSize: '.7rem', fontWeight: 800, padding: '.15rem .55rem', borderRadius: 999, color: cor.fg, background: cor.bg, border: `1px solid ${cor.bd}` }}>{r.status}</span></td>
                  <td style={td}><div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><div style={{ width: 70, height: 8, background: '#f1f5f9', borderRadius: 6 }}><div style={{ width: `${pct}%`, height: 8, borderRadius: 6, background: pct === 100 ? '#16a34a' : '#f59e0b' }} /></div><span style={{ fontSize: '.74rem' }}>{pct}%</span></div></td>
                  <td style={{ ...td, color: al ? '#b91c1c' : undefined, fontWeight: al ? 800 : undefined }} title={al ?? undefined}>{fmtData(r.primeira_parcela) || '—'}{al ? ' ⚠' : ''}</td>
                  <td style={{ ...td, textAlign: 'right' }}>{c.valorPedido > 0 ? fmtMoeda(c.valorPedido) : '—'}</td>
                  <td style={{ ...td, textAlign: 'right', fontWeight: 700, color: c.diferenca == null ? '#94a3b8' : c.diferenca !== 0 ? '#b91c1c' : '#15803d' }}>{c.diferenca == null ? 'sem valor do contrato' : fmtMoeda(c.diferenca)}</td>
                </tr>
              )
            })}
            {linhas.length === 0 && <tr><td colSpan={9} style={{ ...td, color: '#64748b' }}>Nenhuma escola encontrada.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  )
}
