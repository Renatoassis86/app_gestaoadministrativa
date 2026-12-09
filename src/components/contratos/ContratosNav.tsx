'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { MODULO_CONTRATOS } from '@/lib/contratos-modulo'

export function ContratosNav() {
  const pathname = usePathname()
  return (
    <nav aria-label="Páginas do módulo" style={{ display: 'flex', gap: '.4rem', flexWrap: 'wrap', marginBottom: '1.25rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '.75rem' }}>
      {MODULO_CONTRATOS.paginas.map(p => {
        const maisEspecifica = MODULO_CONTRATOS.paginas.some(o => o.href.length > p.href.length && o.href.startsWith(p.href + '/') && (pathname === o.href || pathname.startsWith(o.href + '/')))
        const ativa = !maisEspecifica && (pathname === p.href || pathname.startsWith(p.href + '/'))
        const off = p.status !== 'disponível'
        return (
          <Link key={p.href} href={p.href} aria-current={ativa ? 'page' : undefined}
            style={{ padding: '.4rem .9rem', borderRadius: 9999, fontSize: '.82rem', fontWeight: 600, textDecoration: 'none',
              color: ativa ? '#fff' : off ? '#64748b' : '#15803d', background: ativa ? '#16a34a' : off ? '#f8fafc' : '#f0fdf4',
              border: `1px solid ${ativa ? '#16a34a' : off ? '#e2e8f0' : '#bbf7d0'}` }}>
            {p.nome}
            {p.urgente && <span style={{ marginLeft: 6, fontSize: '.6rem', fontWeight: 900, letterSpacing: '.05em', color: '#fff', background: '#dc2626', borderRadius: 999, padding: '.08rem .45rem' }}>URGENTE</span>}
          </Link>
        )
      })}
    </nav>
  )
}
