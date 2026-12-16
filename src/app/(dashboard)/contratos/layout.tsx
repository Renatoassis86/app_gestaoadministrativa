import PageHeader from '@/components/layout/PageHeader'
import { TituloPagina } from '@/components/contratos/TituloPagina'
import { MODULO_CONTRATOS as M } from '@/lib/contratos-modulo'

export default function ContratosLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PageHeader title={M.nome} subtitle={M.deck} />
      <div style={{ padding: '1.25rem 1.75rem 3rem' }}>
        <TituloPagina />
        {children}
      </div>
    </>
  )
}
