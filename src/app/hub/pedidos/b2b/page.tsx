import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import dados from '@/lib/fichas-b2b-2027.json'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Fichas B2B 2027 · Gestão de Pedidos' }

const fonte = 'var(--font-inter,sans-serif)'

export default async function FichasB2B() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/hub/pedidos/login')

  const escolas = dados.escolas.filter(e => e.lote)
  const fora = dados.escolas.filter(e => !e.lote)
  const migram = escolas.filter(e => e.status.startsWith('MIGRA')).length
  const novas = escolas.filter(e => e.status.startsWith('Nova')).length
  const totalKits = escolas.reduce((s, e) => s + (e.totalKits ?? 0), 0)

  const ficha = (e: (typeof dados.escolas)[number]) => (
          <details key={e.escola} style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 12, padding: '.2rem 1rem' }}>
            <summary style={{ cursor: 'pointer', padding: '.8rem 0', display: 'flex', gap: '.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <strong style={{ color: '#0f172a' }}>{e.lote ? `${e.ordem}. ` : ''}{e.escola}</strong>
              <span style={{ fontSize: '.7rem', fontWeight: 700, padding: '.15rem .6rem', borderRadius: 999, background: e.status.startsWith('MIGRA') ? '#fffbeb' : '#f0f9ff', color: e.status.startsWith('MIGRA') ? '#92400e' : '#0369a1', border: '1px solid #e2e8f0' }}>{e.status}</span>
              {e.totalKits != null && <span style={{ fontSize: '.78rem', color: '#64748b' }}>{e.totalKits} kits</span>}
            </summary>
            {e.nota && <p style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '.5rem .75rem', fontSize: '.78rem', color: '#92400e', margin: '0 0 .75rem' }}>{e.nota}</p>}
            {e.blocos.map(b => (
              <div key={b.titulo} style={{ marginBottom: '.9rem' }}>
                <div style={{ fontSize: '.68rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.06em', color: '#0369a1', marginBottom: '.3rem' }}>{b.titulo}</div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '.8rem' }}>
                  <tbody>
                    {b.campos.map(([rot, val, fnt]) => (
                      <tr key={rot} style={{ borderTop: '1px solid #F1F5F9', verticalAlign: 'top' }}>
                        <td style={{ padding: '.4rem .5rem .4rem 0', color: '#64748b', width: '24%' }}>{rot}</td>
                        <td style={{ padding: '.4rem .5rem', color: val === 'não tenho' ? '#b91c1c' : '#0f172a', fontWeight: val === 'não tenho' ? 600 : 400 }}>{val}</td>
                        <td style={{ padding: '.4rem 0 .4rem .5rem', color: '#94a3b8', fontSize: '.7rem', width: '26%' }}>{fnt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </details>
  )

  return (
    <div style={{ minHeight: '100vh', background: '#F7FAFC', fontFamily: fonte }}>
      <header style={{ background: '#fff', borderBottom: '1px solid #E2E8F0', padding: '1rem 2rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontFamily: 'var(--font-cormorant,serif)', fontSize: '1.4rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>Fichas B2B 2027 · Portal Eskolare</h1>
          <span style={{ fontSize: '.78rem', color: '#64748b' }}>
            Lote a subir, na ordem da 1ª parcela: {escolas.length} escolas · {totalKits} kits · {novas} novas · {migram} migram para boleto · levantamento de {dados.gerado_em.split('-').reverse().join('/')}, pelo dado mais recente de cada campo
          </span>
        </div>
        <div style={{ display: 'flex', gap: '.6rem', flexWrap: 'wrap' }}>
          <a href="/hub/pedidos/b2b/exportar" download style={{ border: '1px solid #86efac', color: '#15803d', background: '#f0fdf4', padding: '.5rem 1rem', borderRadius: 9999, fontSize: '.78rem', fontWeight: 700, textDecoration: 'none' }}>⬇ Baixar fichas em Excel</a>
          <Link href="/hub/pedidos" style={{ color: '#475569', fontSize: '.78rem', fontWeight: 700, textDecoration: 'none', padding: '.5rem .75rem' }}>← Gestão de Pedidos</Link>
        </div>
      </header>

      <main style={{ padding: '1.25rem 2rem', display: 'grid', gap: '.75rem' }}>
        <p style={{ fontSize: '.8rem', color: '#64748b', margin: 0 }}>
          Onde dois cadastros divergem, vale o mais recente (previsão de pedidos de out-dez/2026, depois cadastro da escola, depois formulário). Campos sem dado na plataforma aparecem como “não tenho”.
        </p>
        {escolas.map(e => ficha(e))}
        <h2 style={{ fontSize: '.8rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.06em', color: '#94a3b8', margin: '1.25rem 0 0' }}>Fora do lote ({fora.length}): levantadas, mas não sobem agora</h2>
        {fora.map(e => ficha(e))}
      </main>
    </div>
  )
}
