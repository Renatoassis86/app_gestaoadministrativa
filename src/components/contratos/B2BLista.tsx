'use client'

import Link from 'next/link'
import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { NovaEscolaB2B } from '@/components/contratos/NovaEscolaB2B'
import { buscarDadosNaPlataforma, type RelatorioBusca } from '@/lib/b2b-escolas-actions'
import { aptaParaLoja, RESPONSAVEIS, SITUACOES, STATUS, alertaPrazo, calcular, diasAte, fmtData, fmtMoeda, obrigatoriosEmBranco, percentualPreenchido, rotuloCurto, type Registro } from '@/lib/b2b-escolas'

export const COR_STATUS: Record<string, { fg: string; bg: string; bd: string }> = {
  'A validar': { fg: '#475569', bg: '#f8fafc', bd: '#e2e8f0' }, 'Em validação': { fg: '#1d4ed8', bg: '#eff6ff', bd: '#bfdbfe' },
  'Validado': { fg: '#15803d', bg: '#f0fdf4', bd: '#86efac' }, 'Com pendência': { fg: '#b45309', bg: '#fffbeb', bd: '#fde68a' },
}
const sel: React.CSSProperties = { padding: '.5rem .8rem', border: '1px solid #e2e8f0', borderRadius: 10, fontSize: '.8rem', background: '#fff', color: '#334155', fontFamily: 'inherit' }
const NAVY = '#0f1b33', OURO = '#b08d4c'
const cab: React.CSSProperties = { padding: '.7rem 1rem', fontSize: '.66rem', fontWeight: 700, letterSpacing: '.09em', textTransform: 'uppercase', color: '#94a3b8', textAlign: 'left', whiteSpace: 'nowrap', borderBottom: '1px solid #eef2f7' }
const cel: React.CSSProperties = { padding: '.95rem 1rem', borderBottom: '1px solid #f1f5f9', fontSize: '.84rem', verticalAlign: 'middle' }
const Marca = ({ ok, rotulo }: { ok: boolean; rotulo: string }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '.78rem', color: ok ? '#166534' : '#b91c1c', fontWeight: 600 }}>
    <span style={{ width: 8, height: 8, borderRadius: '50%', background: ok ? '#22c55e' : '#ef4444' }} />{rotulo}
  </span>
)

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
  const [nova, setNova] = useState(false)
  const [menu, setMenu] = useState(false)
  const validadas = registros.filter(r => r.status === 'Validado').length
  const comContrato = registros.filter(r => r.contrato_anexado).length
  const aptas = registros.filter(r => aptaParaLoja(r)).length
  const pendentes = registros.filter(r => obrigatoriosEmBranco(r).filter(f => f.tipo !== 'arquivo').length > 0).length
  const kpi = (n: number | string, t: string) => <div style={{ background: '#fff', border: '1px solid #eef2f7', borderRadius: 14, padding: '.9rem 1.2rem', minWidth: 150 }}><div style={{ fontSize: '1.55rem', fontWeight: 600, color: NAVY, fontFamily: 'var(--font-cormorant, Georgia, serif)', lineHeight: 1 }}>{n}</div><div style={{ fontSize: '.72rem', color: '#64748b', marginTop: 6 }}>{t}</div></div>
  return (
    <section>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-end', marginBottom: '1.2rem' }}>
        <div>
          <div style={{ fontSize: '.66rem', fontWeight: 700, letterSpacing: '.14em', color: OURO, textTransform: 'uppercase' }}>Eskolare · boletos <span style={{ marginLeft: 8, color: '#dc2626' }}>● Urgente</span></div>
          <h2 style={{ fontFamily: 'var(--font-cormorant, Georgia, serif)', fontSize: '1.9rem', fontWeight: 600, color: NAVY, margin: '.15rem 0 0', letterSpacing: '-.01em' }}>Cadastro das escolas B2B</h2>
          <p style={{ fontSize: '.84rem', color: '#64748b', margin: '.3rem 0 0' }}>Abra a escola para completar a ficha. Os boletos só saem depois de <strong style={{ color: NAVY, fontWeight: 600 }}>Validado</strong>.</p>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: '.5rem', alignItems: 'center', position: 'relative' }}>
          <button onClick={() => setMenu(!menu)} style={{ ...sel, cursor: 'pointer', fontWeight: 600 }} aria-label="Mais ações">Mais ações ▾</button>
          {menu && (
            <div onMouseLeave={() => setMenu(false)} style={{ position: 'absolute', right: 0, top: '110%', zIndex: 20, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, boxShadow: '0 12px 30px rgba(15,27,51,.12)', minWidth: 230, padding: 6, display: 'grid' }}>
              <button onClick={() => { setMenu(false); buscar() }} disabled={buscando} style={{ textAlign: 'left', border: 'none', background: 'none', padding: '.6rem .8rem', borderRadius: 8, cursor: 'pointer', fontSize: '.82rem', color: '#334155' }}>{buscando ? 'Buscando…' : 'Buscar dados na plataforma'}</button>
              <Link href="/contratos/b2b/pendencias" style={{ padding: '.6rem .8rem', borderRadius: 8, fontSize: '.82rem', color: '#334155', textDecoration: 'none' }}>Painel de pendências</Link>
              <a href="/contratos/b2b/exportar" style={{ padding: '.6rem .8rem', borderRadius: 8, fontSize: '.82rem', color: '#334155', textDecoration: 'none' }}>Baixar lote em Excel</a>
            </div>
          )}
          <button onClick={() => setNova(true)} style={{ padding: '.6rem 1.3rem', borderRadius: 10, border: 'none', background: NAVY, color: '#fff', fontWeight: 600, fontSize: '.84rem', cursor: 'pointer' }}>+ Nova escola</button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '.7rem', flexWrap: 'wrap', marginBottom: '1.2rem' }}>
        {kpi(registros.length, 'escolas')}{kpi(comContrato, 'com contrato anexado')}{kpi(pendentes, 'com dados faltando')}{kpi(aptas, 'aptas para criar a loja')}{kpi(validadas, 'validadas')}
      </div>

      {erro && <p style={{ color: '#991b1b', fontSize: '.82rem' }}>{erro}</p>}
      {relatorio && (
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '.8rem 1rem', marginBottom: '1rem', fontSize: '.8rem', color: '#334155', maxHeight: 260, overflow: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}><span>Resultado da busca (só campos em branco; entram como “a conferir”)</span><button onClick={() => setRelatorio(null)} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748b' }}>fechar ×</button></div>
          {relatorio.map(x => (
            <details key={x.escola} style={{ marginTop: 4 }}>
              <summary style={{ cursor: 'pointer' }}><strong>{x.escola}</strong>: {x.preenchidos.length} campo(s) · {x.vinculo}{x.ignorados.length ? ` · ${x.ignorados.length} ignorado(s)` : ''}</summary>
              <ul style={{ margin: '.2rem 0 .3rem 1.1rem', padding: 0 }}>
                {x.preenchidos.map((p, i) => <li key={i}>{p.campo}: <strong>{p.valor}</strong> <span style={{ color: '#64748b' }}>({p.fonte})</span></li>)}
                {x.ignorados.map((p, i) => <li key={`i${i}`} style={{ color: '#b45309' }}>{p}</li>)}
              </ul>
            </details>
          ))}
        </div>
      )}
      {alertas.length > 0 && (
        <div style={{ background: '#fff', borderLeft: '3px solid #dc2626', border: '1px solid #fecaca', borderRadius: 12, padding: '.7rem 1rem', marginBottom: '1rem', fontSize: '.8rem', color: '#7f1d1d' }}>
          <strong style={{ fontWeight: 600 }}>Atenção ao prazo</strong>
          <ul style={{ margin: '.3rem 0 0 1rem', padding: 0 }}>{alertas.map(r => <li key={r.id}><Link href={`/contratos/b2b/${r.id}`} style={{ color: '#7f1d1d', fontWeight: 600 }}>{r.escola}</Link>: {alertaPrazo(r)}</li>)}</ul>
        </div>
      )}

      <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', marginBottom: '.8rem', alignItems: 'center' }}>
        <select value={fStatus} onChange={e => setFStatus(e.target.value)} style={sel}><option value="">Todos os status</option>{STATUS.map(s => <option key={s}>{s}</option>)}</select>
        <select value={fResp} onChange={e => setFResp(e.target.value)} style={sel}><option value="">Todos os responsáveis</option>{RESPONSAVEIS.map(s => <option key={s}>{s}</option>)}<option value="—">Sem responsável</option></select>
        <select value={fSit} onChange={e => setFSit(e.target.value)} style={sel}><option value="">Toda situação na Eskolare</option>{SITUACOES.map(s => <option key={s}>{s}</option>)}<option value="—">Sem situação</option></select>
        <span style={{ marginLeft: 'auto', fontSize: '.78rem', color: '#94a3b8' }}>{linhas.length} de {registros.length}</span>
      </div>

      <div style={{ overflow: 'auto', border: '1px solid #eef2f7', borderRadius: 16, background: '#fff', boxShadow: '0 1px 2px rgba(15,27,51,.04)' }}>
        <table style={{ borderCollapse: 'separate', borderSpacing: 0, width: '100%' }}>
          <thead><tr>
            <th style={cab}>Escola</th><th style={cab}>Status</th><th style={cab}>Preenchimento</th><th style={cab}>Contrato</th><th style={cab}>Logo</th>
            <th style={{ ...cab, cursor: 'pointer' }} onClick={() => setAsc(!asc)} title="Ordenar">1ª parcela {asc ? '↑' : '↓'}</th>
            <th style={{ ...cab, textAlign: 'right' }}>Pedido</th>
          </tr></thead>
          <tbody>
            {linhas.map(r => {
              const c = calcular(r), faltam = obrigatoriosEmBranco(r).filter(f => f.tipo !== 'arquivo'), pct = percentualPreenchido(r), cor = COR_STATUS[r.status] ?? COR_STATUS['A validar'], al = alertaPrazo(r)
              const abrir = () => router.push(`/contratos/b2b/${r.id}`)
              return (
                <tr key={r.id} onClick={abrir} style={{ cursor: 'pointer' }} onMouseEnter={e => (e.currentTarget.style.background = '#fafbfd')} onMouseLeave={e => (e.currentTarget.style.background = '')}>
                  <td style={{ ...cel, minWidth: 260 }}>
                    <Link href={`/contratos/b2b/${r.id}`} onClick={e => e.stopPropagation()} style={{ color: NAVY, fontWeight: 600, textDecoration: 'none', fontSize: '.92rem' }}>{r.escola}</Link>
                    <div style={{ fontSize: '.74rem', color: '#94a3b8', marginTop: 3 }}>
                      {[r.cidade && r.uf ? `${r.cidade}/${r.uf}` : null, r.responsavel].filter(Boolean).join(' · ') || '—'}
                    </div>
                    {aptaParaLoja(r) && <div style={{ marginTop: 6 }}><span style={{ fontSize: '.7rem', fontWeight: 800, color: '#14532d', background: '#dcfce7', border: '1px solid #86efac', borderRadius: 999, padding: '.12rem .6rem' }}>✓ DADOS OK · APTA PARA CRIAR A LOJA</span></div>}
                    {(faltam.length > 0 || !r.contrato_anexado) && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                        {!r.contrato_anexado && <span style={{ fontSize: '.66rem', fontWeight: 700, color: '#fff', background: '#dc2626', borderRadius: 999, padding: '.08rem .5rem' }}>Contrato</span>}
                        {faltam.slice(0, 8).map(f => <span key={f.chave} style={{ fontSize: '.66rem', fontWeight: 600, color: '#b91c1c', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 999, padding: '.08rem .5rem' }}>{rotuloCurto(f)}</span>)}
                        {faltam.length > 8 && <span style={{ fontSize: '.66rem', color: '#b91c1c', fontWeight: 600 }}>+{faltam.length - 8}</span>}
                      </div>
                    )}
                  </td>
                  <td style={cel}><span style={{ fontSize: '.72rem', fontWeight: 600, padding: '.22rem .7rem', borderRadius: 999, color: cor.fg, background: cor.bg, border: `1px solid ${cor.bd}`, whiteSpace: 'nowrap' }}>{r.status}</span></td>
                  <td style={cel}><div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><div style={{ width: 84, height: 5, background: '#eef2f7', borderRadius: 6 }}><div style={{ width: `${pct}%`, height: 5, borderRadius: 6, background: pct === 100 ? '#22c55e' : NAVY }} /></div><span style={{ fontSize: '.74rem', color: '#64748b' }}>{pct}%</span></div></td>
                  <td style={cel}><Marca ok={!!r.contrato_anexado} rotulo={r.contrato_anexado ? 'Anexado' : 'Pendente'} /></td>
                  <td style={cel}><Marca ok={!!r.logo_enviada} rotulo={r.logo_enviada ? 'Enviada' : 'Pendente'} /></td>
                  <td style={{ ...cel, whiteSpace: 'nowrap', color: al ? '#b91c1c' : '#334155', fontWeight: al ? 600 : 400 }} title={al ?? undefined}>{fmtData(r.primeira_parcela) || '—'}{al ? ' ⚠' : ''}</td>
                  <td style={{ ...cel, textAlign: 'right', whiteSpace: 'nowrap', color: NAVY, fontWeight: 600 }}>{c.valorPedido > 0 ? fmtMoeda(c.valorPedido) : <span style={{ color: '#cbd5e1' }}>—</span>}<div><Link href={`/contratos/b2b/${r.id}`} onClick={e => e.stopPropagation()} style={{ display: 'inline-block', marginTop: 6, fontSize: '.7rem', fontWeight: 700, color: '#fff', background: aptaParaLoja(r) ? '#16a34a' : '#dc2626', borderRadius: 999, padding: '.18rem .7rem', textDecoration: 'none' }}>{aptaParaLoja(r) ? 'Abrir →' : 'Preencher →'}</Link></div></td>
                </tr>
              )
            })}
            {linhas.length === 0 && <tr><td colSpan={7} style={{ ...cel, color: '#64748b' }}>Nenhuma escola encontrada.</td></tr>}
          </tbody>
        </table>
      </div>
      {nova && <NovaEscolaB2B onFechar={() => setNova(false)} />}
    </section>
  )
}
