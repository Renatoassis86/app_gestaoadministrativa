import type { Metadata } from 'next'
import { createAdminClient } from '@/lib/supabase/admin'
import { tokenPlausivel } from '@/lib/eskolare-seguranca'
import { cadastroDaSessao, montarPublico } from '@/lib/cpp-servidor'
import { TelaPinCadastro } from '@/components/cpp/TelaPinCadastro'
import { FormularioCadastroPublico } from '@/components/cpp/FormularioCadastroPublico'

export const dynamic = 'force-dynamic'
const TITULO = 'Gestores e professores na plataforma educacional — Cidade Viva Education'
export const metadata: Metadata = {
  title: TITULO,
  description: 'Confirme quem continua, quem sai e quem entra na plataforma educacional da sua escola.',
  robots: { index: false, follow: false },
  openGraph: { title: TITULO, description: 'Confirme quem continua, quem sai e quem entra na plataforma educacional da sua escola.', images: [{ url: '/images/hero-modulos-og.jpg', width: 1200, height: 675, alt: 'Cidade Viva Education', type: 'image/jpeg' }], type: 'website' },
}

function Moldura({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ minHeight: '100vh', background: '#0f172a url(/images/hero-modulos.png) center/cover fixed', padding: '1.2rem .8rem 2.5rem' }}>
      <div style={{ maxWidth: 1000, margin: '0 auto' }}>
        <div style={{ textAlign: 'center', padding: '.6rem 0 1.1rem' }}>
          <img src="/images/logo-education.png" alt="Cidade Viva Education" style={{ height: 44, objectFit: 'contain', filter: 'brightness(0) invert(1)' }} />
        </div>
        <div style={{ background: '#fff', borderRadius: 18, padding: '1.25rem', boxShadow: '0 18px 50px rgba(0,0,0,.35)' }}>{children}</div>
        <p style={{ textAlign: 'center', fontSize: '.7rem', color: 'rgba(255,255,255,.6)', marginTop: '1rem' }}>Cidade Viva Education © {new Date().getFullYear()}</p>
      </div>
    </div>
  )
}

export default async function CadastroPlataformaPublico({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const invalido = (
    <Moldura>
      <h1 style={{ fontFamily: 'var(--font-cormorant, Georgia, serif)', fontSize: '1.7rem', margin: '0 0 .6rem' }}>Link indisponível</h1>
      <p style={{ color: '#475569', lineHeight: 1.55, margin: 0 }}>Este link não é válido ou foi desativado. Peça um novo link ao seu contato na Cidade Viva Education.</p>
    </Moldura>
  )
  if (!tokenPlausivel(token)) return invalido
  const admin = createAdminClient()
  const sessao = await cadastroDaSessao(admin, token)
  if (sessao) return <Moldura><FormularioCadastroPublico token={token} inicial={await montarPublico(admin, sessao)} /></Moldura>
  const { data: c } = await admin.from('cpp_cadastros').select('escola_id, link_revogado').eq('token', token).maybeSingle()
  if (!c || c.link_revogado) return invalido
  const { data: e } = await admin.from('escolas').select('nome').eq('id', c.escola_id).maybeSingle()
  return <Moldura><TelaPinCadastro token={token} escolaNome={e?.nome ?? 'Sua escola'} /></Moldura>
}
