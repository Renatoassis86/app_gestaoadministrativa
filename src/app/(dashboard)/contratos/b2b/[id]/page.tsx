import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { carregarB2B } from '@/lib/b2b-escolas-dados'
import { B2BFicha, type Evento } from '@/components/contratos/B2BFicha'
import type { ArquivoContrato } from '@/components/contratos/ArquivosEscola'

export const dynamic = 'force-dynamic'
export const maxDuration = 60
export const metadata = { title: 'Ficha da escola B2B · Contratos Education' }

export default async function FichaB2B({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { erro, registros } = await carregarB2B(supabase)
  if (erro) return <p style={{ color: '#991b1b' }}>Erro ao carregar: {erro}</p>
  const r = registros.find(x => x.id === id)
  if (!r) notFound()
  // Histórico/governança: só o Renato enxerga. O nome de quem alterou vem sempre do perfil na plataforma Education.
  const { data: { user } } = await supabase.auth.getUser()
  const em = (user?.email ?? '').toLowerCase()
  const verHistorico = ['renatoarkos@gmail.com', 'renato086@gmail.com'].includes(em) || em.startsWith('renato.consultoria@')
  const [{ data: hist }, { data: arqs }] = await Promise.all([
    verHistorico ? supabase.from('b2b_escolas_historico').select('id, campo, valor_anterior, valor_novo, usuario_nome, usuario_id, created_at').eq('b2b_escola_id', id).order('created_at', { ascending: false }).limit(150) : Promise.resolve({ data: [] as any[] }),
    r.escola_id ? supabase.from('contratos_arquivos').select('*').eq('escola_id', r.escola_id).order('created_at', { ascending: false }) : Promise.resolve({ data: [] as any[] }),
  ])
  const arquivos = (arqs ?? []).filter(a => (a.linha ?? 'paideia') === 'paideia').map(a => ({ ...a, categoria: a.categoria ?? 'contrato' })) as ArquivoContrato[]
  const ids = [...new Set((hist ?? []).map((h: any) => h.usuario_id).filter(Boolean))]
  const { data: perfis } = ids.length ? await supabase.from('profiles').select('id, full_name').in('id', ids) : { data: [] as any[] }
  const nomeDe = new Map((perfis ?? []).map((p: any) => [p.id, p.full_name as string]))
  const historico = (hist ?? []).map((h: any) => {
    const sufixo = (String(h.usuario_nome ?? '').match(/\(([^()]*)\)\s*$/)?.[1] ?? '')
    const nm = nomeDe.get(h.usuario_id) ?? String(h.usuario_nome ?? '').replace(/\s*\(.*$/, '')
    return { ...h, usuario_nome: sufixo && !/we make/i.test(sufixo) ? `${nm} (${sufixo})` : nm }
  }) as Evento[]
  return <B2BFicha r={r} historico={historico} mostrarHistorico={verHistorico} arquivos={arquivos} />
}
