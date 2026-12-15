import { createAdminClient } from '@/lib/supabase/admin'
import { exigirComercial } from '@/lib/eskolare-servidor'
import { ListaCadastrosClient, type LinhaCadastro } from '@/components/cpp/ListaCadastrosClient'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Cadastro Plataforma Educacional' }

export default async function CadastrosPlataformaPedagogica() {
  const u = await exigirComercial()
  if (!u) return <div style={{ padding: '2rem' }}>Sem permissão para ver esta seção.</div>
  const admin = createAdminClient()
  const [{ data: cads, error }, { data: escolas }, { data: pessoas }] = await Promise.all([
    // nunca seleciona pin_hash, token nem sessão
    admin.from('cpp_cadastros').select('id, escola_id, status, responsavel, respondido_em, ultimo_acesso_em, updated_at').order('updated_at', { ascending: false }),
    admin.from('escolas').select('id, nome, cnpj').order('nome').limit(3000),
    admin.from('cpp_pessoas').select('cadastro_id, origem').limit(20000),
  ])
  if (error) {
    return (
      <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, padding: '1rem', color: '#991b1b', fontSize: '.88rem' }}>
        Não foi possível carregar: {error.message}<br />
        <span style={{ fontSize: '.8rem' }}>Se este é o primeiro acesso, rode o SQL <code>add_cadastro_plataforma_educacional.sql</code> no Supabase.</span>
      </div>
    )
  }
  const porId = new Map((escolas ?? []).map(e => [e.id, e]))
  const cont = new Map<string, { ex: number; nv: number }>()
  for (const p of pessoas ?? []) {
    const c = cont.get(p.cadastro_id) ?? { ex: 0, nv: 0 }
    if (p.origem === 'existente') c.ex++; else c.nv++
    cont.set(p.cadastro_id, c)
  }
  const linhas: LinhaCadastro[] = (cads ?? []).map(c => ({
    id: c.id, escola: porId.get(c.escola_id)?.nome ?? '—', cnpj: porId.get(c.escola_id)?.cnpj ?? '', status: c.status, responsavel: c.responsavel,
    existentes: cont.get(c.id)?.ex ?? 0, novas: cont.get(c.id)?.nv ?? 0, respondidoEm: c.respondido_em, ultimoAcesso: c.ultimo_acesso_em,
  }))
  return <ListaCadastrosClient linhas={linhas} escolas={(escolas ?? []).map(e => ({ id: e.id, nome: e.nome, cnpj: e.cnpj }))} />
}
