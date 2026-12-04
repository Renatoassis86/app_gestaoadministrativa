import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { carregarB2B } from '@/lib/b2b-escolas-dados'
import { RESPONSAVEIS, fmtMoeda, pendenciasDe, rotuloCurto } from '@/lib/b2b-escolas'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Pendências B2B · Contratos Education' }

export default async function PendenciasB2B() {
  const supabase = await createClient()
  const { erro, registros } = await carregarB2B(supabase)
  if (erro) return <p style={{ color: '#991b1b' }}>Erro ao carregar: {erro}</p>
  const itens = registros.filter(r => r.status !== 'Validado').map(r => ({ r, p: pendenciasDe(r) }))
  const grupos = [...RESPONSAVEIS, 'Sem responsável'].map(nome => ({ nome, itens: itens.filter(i => (i.r.responsavel ?? 'Sem responsável') === nome) })).filter(g => g.itens.length)
  const card: React.CSSProperties = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '.9rem 1.1rem' }
  return (
    <section style={{ display: 'grid', gap: '1rem' }}>
      <div style={{ display: 'flex', gap: '.7rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <Link href="/contratos/b2b" style={{ fontSize: '.8rem', color: '#15803d', fontWeight: 700 }}>← Lista</Link>
        <h2 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0 }}>Pendências por responsável e por escola</h2>
        <span style={{ fontSize: '.78rem', color: '#64748b' }}>{itens.length} escola(s) ainda não validada(s)</span>
      </div>
      {grupos.length === 0 && <p style={{ color: '#15803d', fontWeight: 700 }}>Todas as escolas estão validadas.</p>}
      {grupos.map(g => (
        <div key={g.nome}>
          <h3 style={{ fontSize: '.95rem', fontWeight: 800, color: g.nome === 'Sem responsável' ? '#b45309' : '#0f172a', margin: '0 0 .5rem' }}>{g.nome} <span style={{ fontWeight: 600, color: '#64748b', fontSize: '.78rem' }}>· {g.itens.length} escola(s)</span></h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '.8rem' }}>
            {g.itens.map(({ r, p }) => (
              <div key={r.id} style={card}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <Link href={`/contratos/b2b/${r.id}`} style={{ fontWeight: 800, color: '#0f172a', fontSize: '.88rem' }}>{r.numero ? `${r.numero}. ` : ''}{r.escola}</Link>
                  <span style={{ fontSize: '.68rem', fontWeight: 700, color: '#64748b' }}>{r.status}</span>
                </div>
                {p.alerta && <div style={{ fontSize: '.76rem', color: '#b91c1c', fontWeight: 700, marginTop: 4 }}>⚠ {p.alerta}</div>}
                <ul style={{ margin: '.4rem 0 0 1rem', padding: 0, fontSize: '.78rem', color: '#334155' }}>
                  {p.faltam.length > 0 && <li><strong>{p.faltam.length} obrigatório(s) em branco:</strong> {p.faltam.map(rotuloCurto).join(', ')}</li>}
                  {p.erros.map((e, i) => <li key={i} style={{ color: '#b91c1c' }}>{rotuloCurto(e.campo)}: {e.erro}</li>)}
                  {p.diferenca != null && p.diferenca !== 0 && <li style={{ color: '#b91c1c' }}>Diferença pedido − contrato: {fmtMoeda(p.diferenca)}</li>}
                  {p.diferenca == null && <li>Sem valor total do contrato para comparar</li>}
                  {p.aConferir > 0 && <li style={{ color: '#854d0e' }}>{p.aConferir} campo(s) “a conferir”</li>}
                </ul>
              </div>
            ))}
          </div>
        </div>
      ))}
    </section>
  )
}
