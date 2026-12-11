'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { tabelasDaTela } from '@/lib/governanca'

// Botão discreto, só para o dono: abre a governança já filtrada para a tela atual.
export function GovernancaBotao() {
  const pathname = usePathname()
  if (pathname.startsWith('/governanca')) return null
  const t = tabelasDaTela(pathname)
  const href = t.length ? `/governanca?tabelas=${t.join(',')}&de=tela` : '/governanca'
  return (
    <Link href={href} title="Governança: quem fez o quê nesta tela" style={{ position: 'fixed', right: 16, bottom: 16, zIndex: 40, background: '#0f1b33', color: '#fff', textDecoration: 'none', fontSize: '.74rem', fontWeight: 600, padding: '.55rem .95rem', borderRadius: 999, boxShadow: '0 6px 20px rgba(15,27,51,.35)', letterSpacing: '.02em' }}>
      ◉ Governança
    </Link>
  )
}
