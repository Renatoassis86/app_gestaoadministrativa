'use client'

import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { criarCadastro, excluirCadastro } from '@/lib/cpp-actions'
import { STATUS_TEXTO, type StatusCadastro } from '@/lib/cpp'
import { filtrarBusca, filtrarBuscaFlex } from '@/lib/busca-inteligente'

export interface LinhaCadastro { id: string; escola: string; cnpj: string; status: string; responsavel: string | null; existentes: number; novas: number; respondidoEm: string | null; ultimoAcesso: string | null }
export interface OpcaoEscola { id: string; nome: string; cnpj: string | null; categoria?: string | null; parceira?: string | null; fora?: boolean }

const dt = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const COR: Record<string, string> = { rascunho: '#64748b', enviado: '#b45309', em_preenchimento: '#0369a1', respondido: '#15803d', aplicado: '#4338ca' }
const inp: React.CSSProperties = { padding: '.5rem .75rem', border: '1px solid #cbd5e1', borderRadius: 9999, fontSize: '.85rem', background: '#fff' }

export function ListaCadastrosClient({ linhas, escolas }: { linhas: LinhaCadastro[]; escolas: OpcaoEscola[] }) {
  const router = useRouter()
  const [status, setStatus] = useState('todos')
  const [busca, setBusca] = useState('')
  const [novo, setNovo] = useState(false)
  const [buscaEscola, setBuscaEscola] = useState('')
  const [escolaId, setEscolaId] = useState('')
  const [erro, setErro] = useState('')
  const [pendente, start] = useTransition()

  const contagem = (s: string) => linhas.filter(l => l.status === s).length
  const filtradas = filtrarBusca(linhas.filter(l => status === 'todos' || l.status === status), busca, l => `${l.escola} ${l.cnpj}`)
  const jaTem = useMemo(() => new Set(linhas.map(l => l.cnpj + l.escola)), [linhas])
  const opcoes = useMemo(() => {
    return filtrarBuscaFlex(escolas, buscaEscola, e => `${e.nome} ${e.cnpj ?? ''} ${e.parceira ?? ''}`).slice(0, 80)
  }, [escolas, buscaEscola])

  function criar() {
    setErro('')
    start(async () => {
      const r = await criarCadastro(escolaId)
      if (r.id) { router.push(`/contratos/plataforma-educacional/${r.id}`); return }
      setErro(r.error ?? 'Não foi possível criar.')
    })
  }

  function apagar(l: LinhaCadastro) {
    if (!confirm(`Apagar o cadastro de "${l.escola}" e todas as respostas? Não dá para desfazer.`)) return
    setErro('')
    start(async () => {
      const r = await excluirCadastro(l.id)
      if (!r.ok) setErro(r.error ?? 'Não foi possível apagar.')
      router.refresh()
    })
  }

  return (
    <div>
      {erro && !novo && <p style={{ color: '#b91c1c', fontSize: '.85rem' }}>{erro}</p>}
      <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 12, padding: '.9rem 1rem', marginBottom: '1rem', fontSize: '.86rem', color: '#166534', lineHeight: 1.55 }}>
        <strong>Como funciona.</strong> Escolha a escola em &quot;+ Novo cadastro&quot;, cole a lista de quem já está cadastrado na plataforma e gere a mensagem com link e PIN, que já explica o objetivo para a escola.
        A escola recebe uma planilha simples, uma linha por pessoa (nome, e-mail, acesso, série e cargo) e tudo salva sozinho. Você baixa o resultado em Excel, com tudo por pessoa, ou o CSV dos professores novos para importar em lote.
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '.6rem', marginBottom: '1rem' }}>
        {(['rascunho', 'enviado', 'em_preenchimento', 'respondido', 'aplicado'] as StatusCadastro[]).map(s => (
          <div key={s} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '.7rem .9rem' }}>
            <div style={{ fontSize: '.64rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.05em', color: '#64748b' }}>{STATUS_TEXTO[s]}</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800, color: COR[s] }}>{contagem(s)}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        <input style={{ ...inp, minWidth: 220 }} placeholder="Buscar escola ou CNPJ" value={busca} onChange={e => setBusca(e.target.value)} />
        <select style={inp} value={status} onChange={e => setStatus(e.target.value)}>
          <option value="todos">Todos os status</option>
          {(Object.keys(STATUS_TEXTO) as StatusCadastro[]).map(s => <option key={s} value={s}>{STATUS_TEXTO[s]}</option>)}
        </select>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- download de arquivo, não é navegação */}
        <a href="/contratos/plataforma-educacional/exportar" style={{ ...inp, textDecoration: 'none', color: '#334155', fontWeight: 700 }}>⬇ Planilha geral (todas as escolas)</a>
        <button type="button" onClick={() => setNovo(v => !v)} style={{ ...inp, background: '#16a34a', color: '#fff', border: 'none', fontWeight: 800, cursor: 'pointer' }}>+ Novo cadastro (escolher escola)</button>
      </div>

      {novo && (
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '1rem', marginBottom: '1rem' }}>
          <input style={{ ...inp, width: '100%', boxSizing: 'border-box' }} placeholder="Digite o nome ou o CNPJ da escola" value={buscaEscola} onChange={e => setBuscaEscola(e.target.value)} />
          <div role="listbox" style={{ width: '100%', marginTop: '.5rem', border: '1px solid #cbd5e1', borderRadius: 10, padding: '.3rem', maxHeight: 220, overflowY: 'auto', boxSizing: 'border-box' }}>
            {opcoes.map(e => {
              const marcado = escolaId === e.id
              return (
                <button key={e.id} type="button" role="option" aria-selected={marcado} onClick={() => setEscolaId(e.id)}
                  style={{ display: 'block', width: '100%', textAlign: 'left', border: 'none', borderRadius: 8, padding: '.45rem .6rem', fontSize: '.88rem', cursor: 'pointer', background: marcado ? '#16a34a' : 'transparent', color: marcado ? '#fff' : '#0f172a', fontWeight: marcado ? 700 : 400 }}>
                  {marcado ? '✓ ' : ''}{e.nome}{e.cnpj ? ` · ${e.cnpj}` : ''}{e.categoria ? ` · ${e.categoria}` : ''}{e.id.startsWith('nova:') ? ' · criar no CRM' : ''}{e.parceira ? ` · confirme: é a parceira ${e.parceira}?` : ''}{e.fora ? ' · sem contrato no sistema' : ''}{jaTem.has((e.cnpj ?? '') + e.nome) ? ' (já tem cadastro)' : ''}
                </button>
              )
            })}
          </div>
          {opcoes.length === 0 && <p style={{ fontSize: '.8rem', color: '#64748b' }}>Nenhuma escola encontrada. A busca ignora acento, maiúscula e pontuação e aceita erro de digitação; procura em todas as escolas do CRM (as parceiras aparecem primeiro). Tente só uma parte do nome ou o CNPJ.</p>}
          {erro && <p style={{ color: '#b91c1c', fontSize: '.85rem' }}>{erro}</p>}
          <button type="button" disabled={!escolaId || pendente} onClick={criar}
            style={{ marginTop: '.6rem', padding: '.55rem 1.2rem', border: 'none', borderRadius: 9999, background: escolaId ? '#16a34a' : '#94a3b8', color: '#fff', fontWeight: 800, cursor: escolaId ? 'pointer' : 'not-allowed' }}>
            {pendente ? 'Criando…' : 'Criar cadastro'}
          </button>
        </div>
      )}

      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '.85rem' }}>
          <thead><tr style={{ textAlign: 'left', color: '#64748b', fontSize: '.7rem', textTransform: 'uppercase' }}>
            {['Escola', 'Situação', 'Enviado por', 'Já cadastrados', 'Novos', 'Atividade da escola', 'Ações'].map(h => <th key={h} style={{ padding: '.6rem .8rem' }}>{h}</th>)}
          </tr></thead>
          <tbody>
            {filtradas.map(l => (
              <tr key={l.id} style={{ borderTop: '1px solid #f1f5f9' }}>
                <td style={{ padding: '.6rem .8rem' }}><Link href={`/contratos/plataforma-educacional/${l.id}`} style={{ fontWeight: 700, color: '#0f172a' }}>{l.escola}</Link><div style={{ fontSize: '.72rem', color: '#64748b' }}>{l.cnpj}</div></td>
                <td style={{ padding: '.6rem .8rem', color: COR[l.status], fontWeight: 700 }}>{STATUS_TEXTO[l.status as StatusCadastro] ?? l.status}</td>
                <td style={{ padding: '.6rem .8rem' }}>{l.responsavel ?? '—'}</td>
                <td style={{ padding: '.6rem .8rem' }}>{l.existentes}</td>
                <td style={{ padding: '.6rem .8rem' }}>{l.novas}</td>
                <td style={{ padding: '.6rem .8rem', color: '#64748b' }}>{l.respondidoEm ? `Enviou em ${dt(l.respondidoEm)}` : l.ultimoAcesso ? `Acessou em ${dt(l.ultimoAcesso)}` : 'Ainda não abriu o link'}</td>
                <td style={{ padding: '.6rem .8rem', whiteSpace: 'nowrap' }}>
                  <Link href={`/contratos/plataforma-educacional/${l.id}`} style={{ color: '#15803d', fontWeight: 700, marginRight: '.9rem' }}>✎ Editar</Link>
                  <button type="button" disabled={pendente} onClick={() => apagar(l)} style={{ border: 'none', background: 'none', color: '#b91c1c', fontWeight: 700, cursor: 'pointer', padding: 0, fontSize: '.85rem' }}>🗑 Apagar</button>
                </td>
              </tr>
            ))}
            {filtradas.length === 0 && <tr><td colSpan={7} style={{ padding: '1.5rem', textAlign: 'center', color: '#64748b' }}>Nenhum cadastro ainda. Use &quot;+ Novo cadastro&quot;.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
