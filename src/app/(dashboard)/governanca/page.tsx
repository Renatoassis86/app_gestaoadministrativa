import { notFound } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { TABELAS_AUDITADAS, ehDonoGovernanca } from '@/lib/governanca'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Governança · Cidade Viva Education' }

type Sp = Record<string, string | undefined>
const POR_PAGINA = 100
const ACAO: Record<string, { t: string; c: string; bg: string }> = {
  INSERT: { t: 'Criou', c: '#166534', bg: '#f0fdf4' }, UPDATE: { t: 'Alterou', c: '#1d4ed8', bg: '#eff6ff' }, DELETE: { t: 'Apagou', c: '#b91c1c', bg: '#fef2f2' },
}
const OCULTAS = new Set(['updated_at', 'created_at'])
const mostrar = (v: unknown) => (v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v))
const nomeDoRegistro = (d: Record<string, any> | null) => d ? (d.escola ?? d.nome ?? d.titulo ?? d.full_name ?? d.email ?? d.rotulo ?? null) : null

export default async function Governanca({ searchParams }: { searchParams: Promise<Sp> }) {
  const sp = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!ehDonoGovernanca(user?.email)) notFound()

  const tabelas = (sp.tabelas ?? '').split(',').filter(Boolean)
  const pagina = Math.max(1, Number(sp.p) || 1)
  let q = supabase.from('audit_log').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1)
  if (tabelas.length) q = q.in('table_name', tabelas)
  if (sp.acao) q = q.eq('action', sp.acao)
  if (sp.quem) q = q.ilike('user_email', `%${sp.quem}%`)
  if (sp.de_data) q = q.gte('created_at', `${sp.de_data}T00:00:00-03:00`)
  if (sp.ate_data) q = q.lte('created_at', `${sp.ate_data}T23:59:59-03:00`)
  const { data, count, error } = await q
  const linhas = (data ?? []) as any[]
  const ids = [...new Set(linhas.map(l => l.user_id).filter(Boolean))]
  const { data: perfis } = ids.length ? await supabase.from('profiles').select('id, full_name').in('id', ids) : { data: [] as any[] }
  const nomeDe = new Map((perfis ?? []).map((p: any) => [p.id, p.full_name as string]))
  const qs = (extra: Sp) => { const o = { ...sp, ...extra } as Sp; return '?' + Object.entries(o).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join('&') }
  const inp: React.CSSProperties = { padding: '.45rem .65rem', border: '1px solid #e2e8f0', borderRadius: 9, fontSize: '.8rem', background: '#fff', fontFamily: 'inherit' }

  return (
    <main style={{ padding: '1.6rem 1.8rem', maxWidth: 1500 }}>
      <div style={{ fontSize: '.66rem', fontWeight: 700, letterSpacing: '.14em', color: '#b08d4c', textTransform: 'uppercase' }}>Visível só para você</div>
      <h1 style={{ fontFamily: 'var(--font-cormorant, Georgia, serif)', fontSize: '1.9rem', fontWeight: 600, color: '#0f1b33', margin: '.15rem 0 .2rem' }}>Governança</h1>
      <p style={{ fontSize: '.84rem', color: '#64748b', margin: '0 0 1rem' }}>Tudo que foi criado, alterado ou apagado, com o login de quem fez, a data e o antes e depois de cada campo.{tabelas.length ? <> Filtrado por esta tela. <Link href="/governanca" style={{ color: '#0f1b33', fontWeight: 600 }}>Ver tudo</Link></> : null}</p>

      <form method="get" style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', marginBottom: '1rem', alignItems: 'center' }}>
        <select name="tabelas" defaultValue={sp.tabelas && !sp.tabelas.includes(',') ? sp.tabelas : ''} style={inp}>
          <option value="">{tabelas.length > 1 ? 'Telas selecionadas' : 'Todas as áreas'}</option>
          {Object.entries(TABELAS_AUDITADAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select name="acao" defaultValue={sp.acao ?? ''} style={inp}><option value="">Toda ação</option><option value="INSERT">Criou</option><option value="UPDATE">Alterou</option><option value="DELETE">Apagou</option></select>
        <input name="quem" defaultValue={sp.quem ?? ''} placeholder="Login / e-mail" style={{ ...inp, width: 200 }} />
        <label style={{ fontSize: '.76rem', color: '#64748b' }}>de <input type="date" name="de_data" defaultValue={sp.de_data ?? ''} style={inp} /></label>
        <label style={{ fontSize: '.76rem', color: '#64748b' }}>até <input type="date" name="ate_data" defaultValue={sp.ate_data ?? ''} style={inp} /></label>
        <button style={{ ...inp, background: '#0f1b33', color: '#fff', border: 'none', fontWeight: 600, cursor: 'pointer' }}>Filtrar</button>
        <span style={{ marginLeft: 'auto', fontSize: '.78rem', color: '#94a3b8' }}>{count ?? 0} registro(s)</span>
      </form>

      {error && <p style={{ color: '#991b1b', fontSize: '.84rem' }}>Erro ao carregar: {error.message}</p>}
      {!error && linhas.length === 0 && <p style={{ fontSize: '.86rem', color: '#64748b' }}>Nenhum registro ainda. O registro automático começa a valer quando o SQL de governança é aplicado no banco.</p>}

      <div style={{ display: 'grid', gap: '.5rem' }}>
        {linhas.map(l => {
          const a = ACAO[l.action] ?? { t: l.action, c: '#334155', bg: '#f8fafc' }
          const antes = l.old_data as Record<string, any> | null, depois = l.new_data as Record<string, any> | null
          const base = depois ?? antes ?? {}
          const chaves = l.action === 'UPDATE' ? Object.keys(depois ?? {}).filter(k => !OCULTAS.has(k) && JSON.stringify(antes?.[k]) !== JSON.stringify(depois?.[k])) : Object.keys(base).filter(k => !OCULTAS.has(k) && base[k] !== null && base[k] !== '' && !(Array.isArray(base[k]) && base[k].length === 0))
          const quem = nomeDe.get(l.user_id) || l.user_email
          return (
            <details key={l.id} style={{ background: '#fff', border: '1px solid #eef2f7', borderRadius: 12, padding: '.7rem 1rem' }}>
              <summary style={{ cursor: 'pointer', display: 'flex', gap: '.8rem', alignItems: 'center', flexWrap: 'wrap', fontSize: '.82rem' }}>
                <span style={{ color: '#64748b', minWidth: 140 }}>{new Date(l.created_at).toLocaleString('pt-BR')}</span>
                <span style={{ fontSize: '.7rem', fontWeight: 700, padding: '.15rem .6rem', borderRadius: 999, color: a.c, background: a.bg }}>{a.t}</span>
                <strong style={{ color: '#0f1b33' }}>{TABELAS_AUDITADAS[l.table_name] ?? l.table_name}</strong>
                {nomeDoRegistro(base) && <span style={{ color: '#334155' }}>{String(nomeDoRegistro(base)).slice(0, 60)}</span>}
                <span style={{ marginLeft: 'auto', color: quem ? '#334155' : '#b45309' }}>{quem ? <>{quem}{l.user_email && nomeDe.get(l.user_id) ? <span style={{ color: '#94a3b8' }}> · {l.user_email}</span> : null}</> : 'servidor / sem login identificado'}</span>
              </summary>
              <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '.6rem', fontSize: '.78rem' }}>
                <thead><tr>{['Campo', l.action === 'INSERT' ? '' : 'Antes', l.action === 'DELETE' ? '' : 'Depois'].map((h, i) => <th key={i} style={{ textAlign: 'left', padding: '.25rem .4rem', color: '#94a3b8', borderBottom: '1px solid #eef2f7', fontWeight: 600 }}>{h}</th>)}</tr></thead>
                <tbody>
                  {chaves.map(k => (
                    <tr key={k}>
                      <td style={{ padding: '.25rem .4rem', color: '#475569', whiteSpace: 'nowrap', verticalAlign: 'top' }}>{k}</td>
                      <td style={{ padding: '.25rem .4rem', color: '#94a3b8', wordBreak: 'break-word' }}>{l.action === 'INSERT' ? '' : mostrar(antes?.[k])}</td>
                      <td style={{ padding: '.25rem .4rem', fontWeight: 600, color: '#0f1b33', wordBreak: 'break-word' }}>{l.action === 'DELETE' ? '' : mostrar(depois?.[k])}</td>
                    </tr>
                  ))}
                  {chaves.length === 0 && <tr><td colSpan={3} style={{ padding: '.3rem .4rem', color: '#94a3b8' }}>Sem campos para mostrar.</td></tr>}
                </tbody>
              </table>
              <div style={{ fontSize: '.68rem', color: '#cbd5e1', marginTop: '.4rem' }}>registro {l.record_id ?? '—'}</div>
            </details>
          )
        })}
      </div>

      <div style={{ display: 'flex', gap: '.6rem', marginTop: '1rem', fontSize: '.82rem' }}>
        {pagina > 1 && <Link href={qs({ p: String(pagina - 1) })} style={{ color: '#0f1b33', fontWeight: 600 }}>← Mais recentes</Link>}
        {(count ?? 0) > pagina * POR_PAGINA && <Link href={qs({ p: String(pagina + 1) })} style={{ color: '#0f1b33', fontWeight: 600 }}>Mais antigos →</Link>}
      </div>
    </main>
  )
}
