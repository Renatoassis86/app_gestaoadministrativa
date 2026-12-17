import { pontuar } from '@/lib/busca-inteligente'
import { createAdminClient } from '@/lib/supabase/admin'
import { exigirComercial } from '@/lib/eskolare-servidor'
import { ListaCadastrosClient, type LinhaCadastro } from '@/components/cpp/ListaCadastrosClient'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Cadastro Plataforma Educacional' }

export default async function CadastrosPlataformaPedagogica() {
  const u = await exigirComercial()
  if (!u) return <div style={{ padding: '2rem' }}>Sem permissão para ver esta seção.</div>
  const admin = createAdminClient()
  // O Supabase devolve no máximo ~1000 linhas por consulta: lê as escolas em páginas para nenhuma ficar de fora.
  const lerEscolas = async () => {
    const todas: { id: string; nome: string; cnpj: string | null }[] = []
    for (let de = 0; de < 20000; de += 1000) {
      const { data } = await admin.from('escolas').select('id, nome, cnpj').order('nome').order('id').range(de, de + 999)
      if (!data?.length) break
      todas.push(...data)
      if (data.length < 1000) break
    }
    return todas
  }
  const [{ data: cads, error }, escolas, { data: pessoas }, { data: parceirasRj }, { data: contratos }] = await Promise.all([
    // nunca seleciona pin_hash, token nem sessão
    admin.from('cpp_cadastros').select('id, escola_id, status, responsavel, respondido_em, ultimo_acesso_em, updated_at').order('updated_at', { ascending: false }),
    lerEscolas(),
    admin.from('cpp_pessoas').select('cadastro_id, origem').limit(20000),
    // escolas parceiras = as do quadro de reajustes (novas e veteranas) + as que têm qualquer contrato cadastrado (mesmo sem modelo preenchido)
    admin.from('contratos_reajustes').select('id, escola, categoria, escola_id').limit(2000),
    admin.from('contratos').select('escola_id').limit(5000),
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
  // Só entram na lista as escolas parceiras. Parceira do quadro sem vínculo ao cadastro: mostra as escolas do CRM mais parecidas (para confirmar)
  // ou, se não houver nenhuma parecida, uma opção "criar no CRM" (a escola é criada e ligada ao quadro ao criar o cadastro).
  const categoriaDe = new Map<string, string>()
  const parceiraIds = new Set<string>()
  const extras: { id: string; nome: string; cnpj: string | null; categoria: string | null; parceira: string | null }[] = []
  for (const r of parceirasRj ?? []) {
    if (r.escola_id) { parceiraIds.add(r.escola_id); if (r.categoria) categoriaDe.set(r.escola_id, r.categoria); continue }
    const nomeP = r.escola ?? ''
    if (!nomeP) continue
    // O CRM pode ter a mesma escola cadastrada mais de uma vez. Prefere os registros com CNPJ (oficiais) e esconde as cópias de mesmo CNPJ ou mesmo nome.
    const achadas = (escolas ?? []).map(e => ({ e, n: pontuar(e.nome, nomeP) })).filter(x => x.n >= 0.6)
    const comCnpj = achadas.filter(x => (x.e.cnpj ?? '').replace(/\D/g, ''))
    const base = comCnpj.length ? comCnpj : achadas
    const chaves = new Set<string>()
    const parecidas = base.sort((a, b) => b.n - a.n).filter(x => {
      const k = (x.e.cnpj ?? '').replace(/\D/g, '') || x.e.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
      if (chaves.has(k)) return false; chaves.add(k); return true
    }).slice(0, 4)
    if (parecidas.length) {
      for (const x of parecidas) extras.push({ id: x.e.id, nome: x.e.nome, cnpj: x.e.cnpj, categoria: r.categoria ?? null, parceira: nomeP })
    } else if (r.id) {
      extras.push({ id: `nova:${r.id}`, nome: nomeP, cnpj: null, categoria: r.categoria ?? null, parceira: null })
    }
  }
  for (const c of contratos ?? []) if (c.escola_id) parceiraIds.add(c.escola_id)
  const vistos = new Set<string>()
  // Parceiras primeiro; depois TODAS as outras escolas do CRM (marcadas "fora do quadro"), para nenhuma escola sumir da busca.
  const opcoes = [
    ...(escolas ?? []).filter(e => parceiraIds.has(e.id)).map(e => ({ id: e.id, nome: e.nome, cnpj: e.cnpj, categoria: categoriaDe.get(e.id) ?? null, parceira: null as string | null, fora: false })),
    ...extras.map(x => ({ ...x, fora: false })),
    ...(escolas ?? []).filter(e => !parceiraIds.has(e.id)).map(e => ({ id: e.id, nome: e.nome, cnpj: e.cnpj, categoria: null as string | null, parceira: null as string | null, fora: true })),
  ].filter(o => { if (vistos.has(o.id) && !o.id.startsWith('nova:')) return false; vistos.add(o.id); return true })
  return <ListaCadastrosClient linhas={linhas} escolas={opcoes} />
}
