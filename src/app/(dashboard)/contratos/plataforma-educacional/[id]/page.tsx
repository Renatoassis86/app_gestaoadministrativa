import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { exigirComercial } from '@/lib/eskolare-servidor'
import { montarSaidas, type Pessoa } from '@/lib/cpp'
import { DetalheCadastroClient } from '@/components/cpp/DetalheCadastroClient'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Cadastro · plataforma educacional' }

export default async function DetalheCadastro({ params }: { params: Promise<{ id: string }> }) {
  const u = await exigirComercial()
  if (!u) return <div style={{ padding: '2rem' }}>Sem permissão para ver esta seção.</div>
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const admin = createAdminClient()
  // nunca seleciona pin_hash, token nem sessão
  const { data: c } = await admin.from('cpp_cadastros')
    .select('id, escola_id, status, responsavel, obs_comercial, respondente_nome, respondente_cargo, series_alunos, link_revogado, enviado_em, respondido_em, aplicado_em, ultimo_acesso_em, token').eq('id', id).maybeSingle()
  if (!c) notFound()
  const [{ data: e }, { data: ps }, { data: ev }] = await Promise.all([
    admin.from('escolas').select('nome, cnpj').eq('id', c.escola_id).maybeSingle(),
    admin.from('cpp_pessoas').select('*').eq('cadastro_id', id).order('origem').order('nome'),
    admin.from('cpp_eventos').select('tipo, autor, detalhe, created_at').eq('cadastro_id', id).order('created_at', { ascending: false }).limit(40),
  ])
  const pessoas = (ps ?? []) as Pessoa[]
  const saidas = montarSaidas({ nome: e?.nome ?? '', cnpj: e?.cnpj ?? null }, pessoas)
  const { token, ...resto } = c
  return (
    <div>
      <Link href="/contratos/plataforma-educacional" style={{ fontSize: '.85rem', color: '#16a34a', fontWeight: 700 }}>← Voltar para a lista</Link>
      <DetalheCadastroClient cadastro={{ ...resto, temLink: !!token && !c.link_revogado }} escola={{ nome: e?.nome ?? '—', cnpj: e?.cnpj ?? '' }}
        pessoas={pessoas} eventos={ev ?? []} manuais={saidas.manuais} qtdProfessoresCsv={saidas.qtdProfessoresNovos} />
    </div>
  )
}
