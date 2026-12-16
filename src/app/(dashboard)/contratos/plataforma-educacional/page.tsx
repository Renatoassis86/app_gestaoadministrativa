import { createAdminClient } from '@/lib/supabase/admin'
import { exigirComercial } from '@/lib/eskolare-servidor'
import { ListaCadastrosClient, type LinhaCadastro } from '@/components/cpp/ListaCadastrosClient'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Cadastro Plataforma Educacional' }

export default async function CadastrosPlataformaPedagogica() {
  const u = await exigirComercial()
  if (!u) return <div style={{ padding: '2rem' }}>Sem permissão para ver esta seção.</div>
  const admin = createAdminClient()
  const [{ data: cads, error }, { data: escolas }, { data: pessoas }, { data: parceirasRj }, { data: contratos }] = await Promise.all([
    // nunca seleciona pin_hash, token nem sessão
    admin.from('cpp_cadastros').select('id, escola_id, status, responsavel, respondido_em, ultimo_acesso_em, updated_at').order('updated_at', { ascending: false }),
    admin.from('escolas').select('id, nome, cnpj').order('nome').limit(3000),
    admin.from('cpp_pessoas').select('cadastro_id, origem').limit(20000),
    // escolas parceiras = as do quadro de reajustes (novas e veteranas) + as que já têm contrato cadastrado
    admin.from('contratos_reajustes').select('escola, categoria, escola_id').limit(2000),
    admin.from('contratos').select('escola_id').not('modalidade', 'is', null).limit(2000),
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
  // Só entram no sorteio da lista as escolas parceiras. Parceira do quadro sem vínculo ao cadastro: tenta achar pelo nome; se não achar, avisa.
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const categoriaDe = new Map<string, string>()
  const parceiraIds = new Set<string>()
  const semVinculo: string[] = []
  for (const r of parceirasRj ?? []) {
    let id: string | null = r.escola_id ?? null
    if (!id) {
      const n = norm(r.escola ?? '')
      const achadas = n ? (escolas ?? []).filter(e => norm(e.nome) === n) : []
      const aprox = achadas.length ? achadas : (n.length >= 4 ? (escolas ?? []).filter(e => norm(e.nome).includes(n)) : [])
      if (aprox.length === 1) id = aprox[0].id
    }
    if (id) { parceiraIds.add(id); if (r.categoria) categoriaDe.set(id, r.categoria) } else if (r.escola) semVinculo.push(r.escola)
  }
  for (const c of contratos ?? []) if (c.escola_id) parceiraIds.add(c.escola_id)
  const opcoes = (escolas ?? []).filter(e => parceiraIds.has(e.id)).map(e => ({ id: e.id, nome: e.nome, cnpj: e.cnpj, categoria: categoriaDe.get(e.id) ?? null }))
  return <ListaCadastrosClient linhas={linhas} escolas={opcoes} semVinculo={semVinculo} />
}
