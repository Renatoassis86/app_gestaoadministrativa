'use client'

import { usePathname } from 'next/navigation'
import { MODULO_CONTRATOS } from '@/lib/contratos-modulo'

// Título da página atual em destaque no topo, com a descrição logo abaixo. Escolhe a página pelo endereço (a mais específica vence).
export function TituloPagina() {
  const pathname = usePathname()
  const pagina = [...MODULO_CONTRATOS.paginas]
    .sort((a, b) => b.href.length - a.href.length)
    .find(p => pathname === p.href || pathname.startsWith(p.href + '/'))
  const titulo = pagina?.nome ?? MODULO_CONTRATOS.nome
  const descricao = pagina?.descricao ?? MODULO_CONTRATOS.descricao
  return (
    <div style={{ margin: '0 0 1.25rem', paddingLeft: '.9rem', borderLeft: '5px solid #16a34a' }}>
      <h2 style={{ fontFamily: 'var(--font-cormorant, Georgia, serif)', fontSize: '2rem', lineHeight: 1.1, fontWeight: 700, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '.6rem', flexWrap: 'wrap' }}>
        {titulo}
        {pagina?.urgente && <span style={{ fontFamily: 'var(--font-inter, sans-serif)', fontSize: '.65rem', fontWeight: 900, letterSpacing: '.05em', color: '#fff', background: '#dc2626', borderRadius: 999, padding: '.15rem .55rem' }}>URGENTE</span>}
      </h2>
      <p style={{ fontSize: '.88rem', color: '#475569', maxWidth: 820, margin: '.35rem 0 0', lineHeight: 1.5 }}>{descricao}</p>
    </div>
  )
}
