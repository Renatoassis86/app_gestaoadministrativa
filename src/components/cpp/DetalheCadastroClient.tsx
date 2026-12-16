'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { apagarPessoa, excluirCadastro, gerarAcesso, importarExistentes, marcarAplicado, reabrirCadastro, revogarAcesso, salvarObs } from '@/lib/cpp-actions'
import { RESPONSAVEIS, PAPEIS, SERIES, STATUS_TEXTO, acaoTexto, type Pessoa, type StatusCadastro } from '@/lib/cpp'

interface Props {
  cadastro: { id: string; status: string; responsavel: string | null; obs_comercial: string | null; respondente_nome: string | null; respondente_cargo: string | null; series_alunos?: Record<string, number | null> | null; temLink: boolean; enviado_em: string | null; respondido_em: string | null; aplicado_em: string | null; ultimo_acesso_em: string | null }
  escola: { nome: string; cnpj: string }
  pessoas: Pessoa[]
  eventos: Array<{ tipo: string; autor: string; detalhe: Record<string, unknown> | null; created_at: string }>
  manuais: string[]
  qtdProfessoresCsv: number
}

const caixa: React.CSSProperties = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '1rem', marginTop: '1rem' }
const h2: React.CSSProperties = { margin: '0 0 .5rem', fontSize: '1rem', color: '#0f172a' }
const btn: React.CSSProperties = { padding: '.45rem 1rem', border: 'none', borderRadius: 9999, background: '#16a34a', color: '#fff', fontWeight: 800, fontSize: '.82rem', cursor: 'pointer' }
const btn2: React.CSSProperties = { ...btn, background: '#fff', color: '#334155', border: '1px solid #cbd5e1' }
const dt = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const ROT_EVENTO: Record<string, string> = { criado: 'Cadastro criado', lista_importada: 'Lista de cadastrados importada', acesso_gerado: 'Link e PIN gerados', aberto: 'Escola abriu o link', decisao: 'Escola decidiu sobre uma pessoa', pessoa_adicionada: 'Escola adicionou uma pessoa', pessoa_removida: 'Escola removeu uma pessoa', colagem: 'Escola colou linhas da planilha dela', respondido: 'Escola enviou as respostas', aplicado: 'Marcado como aplicado', reaberto: 'Cadastro reaberto', revogado: 'Link revogado', pin_errado: 'PIN errado', bloqueado: 'Acesso bloqueado por tentativas' }

export function DetalheCadastroClient({ cadastro: c, escola, pessoas, eventos, manuais, qtdProfessoresCsv }: Props) {
  const router = useRouter()
  const [msg, setMsg] = useState('')
  const [erro, setErro] = useState('')
  const [acesso, setAcesso] = useState<{ link: string; pin: string } | null>(null)
  const [texto, setTexto] = useState('')
  const [resp, setResp] = useState(c.responsavel ?? '')
  const [obs, setObs] = useState(c.obs_comercial ?? '')
  const [pendente, start] = useTransition()
  const existentes = pessoas.filter(p => p.origem === 'existente')
  const novas = pessoas.filter(p => p.origem === 'nova')
  const travado = ['respondido', 'aplicado'].includes(c.status)

  function rodar(f: () => Promise<{ ok: boolean; error?: string }>, ok?: string) {
    setErro(''); setMsg('')
    start(async () => { const r = await f(); if (!r.ok) setErro(r.error ?? 'Não foi possível concluir.'); else { if (ok) setMsg(ok); router.refresh() } })
  }
  function gerar(novoLink: boolean) {
    setErro(''); setMsg('')
    start(async () => { const r = await gerarAcesso(c.id, novoLink, resp); if (!r.ok) { setErro(r.error ?? 'Erro'); return } setAcesso({ link: r.link!, pin: r.pin! }); router.refresh() })
  }
  const mensagem = acesso
    ? `Olá! Aqui é do Cidade Viva Education.\n\nEstamos organizando os acessos da plataforma educacional (Campus Virtual) da ${escola.nome}. O objetivo é deixar cada gestor e professor com o login e os currículos certos, e retirar quem não faz mais parte da escola.\n\nPeço que uma única pessoa da escola, que tenha as informações de todos, preencha uma planilha simples, com uma linha por pessoa: nome, e-mail, tipo de acesso (gestor ou professor) e a série de cada professor. Antes, ela marca as séries da escola (Infantil 2 ao 5º ano) e informa quantos alunos há em cada uma. Se já tiver isso numa planilha, é só copiar e colar. Quem já está cadastrado aparece na lista; é só corrigir o que mudou ou marcar quem saiu. Tudo salva sozinho e você pode sair para buscar uma informação e voltar pelo mesmo link quando quiser.\n\nLink: ${acesso.link}\nPIN: ${acesso.pin}`
    : ''

  return (
    <div>
      <h1 style={{ fontFamily: 'var(--font-cormorant, Georgia, serif)', fontSize: '1.8rem', margin: '.6rem 0 0' }}>{escola.nome}</h1>
      <div style={{ fontSize: '.85rem', color: '#64748b' }}>{escola.cnpj} · <strong>{STATUS_TEXTO[c.status as StatusCadastro]}</strong>
        {c.respondido_em && ` · enviou em ${dt(c.respondido_em)}`}{c.responsavel && ` · enviado por ${c.responsavel}`}{c.respondente_nome && ` · preenchido por ${c.respondente_nome}${c.respondente_cargo ? ` (${c.respondente_cargo})` : ''}`}</div>
      {erro && <p role="alert" style={{ color: '#b91c1c', fontSize: '.88rem' }}>{erro}</p>}
      {msg && <p style={{ color: '#15803d', fontSize: '.88rem' }}>{msg}</p>}

      <section style={caixa}>
        <h2 style={h2}>1. Quem já está cadastrado na plataforma educacional ({existentes.length})</h2>
        <p style={{ fontSize: '.8rem', color: '#64748b', margin: '0 0 .5rem' }}>Abra a ficha da escola no Campus Virtual (Gestão › Empresas › Equipe e professores) e cole aqui uma pessoa por linha: <code>nome;e-mail;gestor ou professor</code>.</p>
        {existentes.length > 0 && (
          <table style={{ width: '100%', fontSize: '.82rem', borderCollapse: 'collapse', marginBottom: '.6rem' }}>
            <tbody>{existentes.map(p => (
              <tr key={p.id} style={{ borderTop: '1px solid #f1f5f9' }}>
                <td style={{ padding: '.35rem .3rem' }}>{p.nome}<div style={{ color: '#64748b', fontSize: '.74rem' }}>{p.email} · {PAPEIS[p.papel_atual ?? 'professor'].nome}</div></td>
                <td style={{ padding: '.35rem .3rem', color: p.decisao && p.decisao !== 'manter' ? '#15803d' : '#64748b' }}>{acaoTexto(p)}</td>
                <td style={{ textAlign: 'right' }}>{!travado && <button type="button" style={{ ...btn2, color: '#b91c1c', padding: '.2rem .6rem' }} disabled={pendente} onClick={() => rodar(() => apagarPessoa(c.id, p.id))}>Apagar</button>}</td>
              </tr>))}</tbody>
          </table>
        )}
        {!travado && (<>
          <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={5} placeholder={'Maria Souza;maria@escola.com.br;professor\nJoão Lima;joao@escola.com.br;gestor'}
            style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #cbd5e1', borderRadius: 10, padding: '.6rem', fontSize: '.85rem', fontFamily: 'inherit' }} />
          <button type="button" style={{ ...btn, marginTop: '.5rem' }} disabled={!texto.trim() || pendente}
            onClick={() => start(async () => {
              setErro(''); const r = await importarExistentes(c.id, texto)
              if (!r.ok) { setErro(r.error ?? 'Erro'); return }
              setMsg(`${r.importadas} pessoa(s) adicionada(s).${r.avisos?.length ? ' ' + r.avisos.join(' ') : ''}`); setTexto(''); router.refresh()
            })}>Adicionar à lista</button>
        </>)}
      </section>

      <section style={caixa}>
        <h2 style={h2}>2. Link e PIN para a escola</h2>
        {c.temLink ? <p style={{ fontSize: '.84rem', color: '#475569', margin: '0 0 .5rem' }}>Link ativo. O PIN só aparece no momento em que é gerado; se for perdido, gere outro.</p>
          : <p style={{ fontSize: '.84rem', color: '#475569', margin: '0 0 .5rem' }}>{existentes.length === 0 ? 'Cole a lista de cadastrados (ou deixe vazia se a escola não tem ninguém) e gere o acesso.' : 'Gere o acesso para enviar à escola.'}</p>}
        {!travado && <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: '.8rem', fontWeight: 700, color: '#334155' }}>Quem está enviando? <span style={{ color: '#b91c1c' }}>*</span>
            <select value={resp} onChange={e => setResp(e.target.value)} style={{ marginLeft: '.4rem', padding: '.4rem .7rem', border: '1px solid #cbd5e1', borderRadius: 9999, fontSize: '.85rem' }}>
              <option value="">Escolha…</option>{RESPONSAVEIS.map(r => <option key={r} value={r}>{r}</option>)}
            </select></label>
          <button type="button" style={btn} disabled={pendente || !resp} onClick={() => gerar(false)}>{c.temLink ? 'Regenerar PIN' : 'Gerar link + PIN'}</button>
          {c.temLink && <button type="button" style={btn2} disabled={pendente || !resp} onClick={() => gerar(true)}>Novo link + PIN</button>}
          {c.temLink && <button type="button" style={{ ...btn2, color: '#b91c1c' }} disabled={pendente} onClick={() => rodar(() => revogarAcesso(c.id), 'Link revogado.')}>Revogar link</button>}
        </div>}
        {acesso && (
          <div style={{ marginTop: '.7rem', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '.8rem' }}>
            <div style={{ fontSize: '.78rem', fontWeight: 700, color: '#166534', marginBottom: '.3rem' }}>Mensagem pronta para enviar (o PIN não aparece de novo):</div>
            <textarea readOnly value={mensagem} rows={7} style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #bbf7d0', borderRadius: 8, padding: '.5rem', fontSize: '.84rem', fontFamily: 'inherit' }} />
            <button type="button" style={{ ...btn, marginTop: '.4rem' }} onClick={() => navigator.clipboard?.writeText(mensagem).then(() => setMsg('Mensagem copiada.'))}>Copiar mensagem</button>
          </div>
        )}
      </section>

      <section style={caixa}>
        <h2 style={h2}>3. Respostas da escola</h2>
        {pessoas.length === 0 ? <p style={{ fontSize: '.84rem', color: '#64748b', margin: 0 }}>Nada ainda.</p> : <>
          <div style={{ fontSize: '.82rem', color: '#475569', marginBottom: '.3rem' }}>
            Séries (Oikos): {Object.keys(c.series_alunos ?? {}).length ? SERIES.filter(s => s in (c.series_alunos ?? {})).map(s => `${s}: ${c.series_alunos?.[s] ?? '?'} alunos`).join(' · ') : 'nenhuma marcada'}
          </div>
          <div style={{ fontSize: '.82rem', color: '#475569' }}>Novas pessoas: {novas.length}</div>
          <table style={{ width: '100%', fontSize: '.82rem', borderCollapse: 'collapse', marginTop: '.3rem' }}>
            <tbody>{novas.map(p => (
              <tr key={p.id} style={{ borderTop: '1px solid #f1f5f9' }}>
                <td style={{ padding: '.35rem .3rem' }}>{p.nome}<div style={{ color: '#64748b', fontSize: '.74rem' }}>{p.email}{p.cargo ? ` · ${p.cargo}` : ''}</div></td>
                <td style={{ color: '#15803d', fontWeight: 700 }}>{p.papel_novo === 'gestor' ? 'Gestor' : 'Professor'}</td>
                <td style={{ color: '#64748b', fontSize: '.74rem' }}>{p.curriculos ?? ''}</td>
              </tr>))}</tbody>
          </table>
        </>}
      </section>

      <section style={caixa}>
        <h2 style={h2}>4. Para aplicar na plataforma</h2>
        <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <a href={`/contratos/plataforma-educacional/exportar?id=${c.id}`} style={{ ...btn, textDecoration: 'none' }}>⬇ Planilha Excel (pessoas + séries e alunos)</a>
          <a href={`/contratos/plataforma-educacional/${c.id}/exportar`} style={{ ...btn2, textDecoration: 'none' }}>⬇ CSV de professores novos ({qtdProfessoresCsv})</a>
          <span style={{ fontSize: '.78rem', color: '#64748b' }}>Educação › Importar por planilha: Simular, depois Aplicar. A escola já precisa existir na plataforma.</span>
        </div>
        <h3 style={{ fontSize: '.86rem', margin: '.9rem 0 .3rem' }}>Tarefas manuais ({manuais.length})</h3>
        {manuais.length === 0 ? <p style={{ fontSize: '.82rem', color: '#64748b', margin: 0 }}>Nenhuma por enquanto.</p>
          : <ul style={{ fontSize: '.82rem', color: '#334155', paddingLeft: '1.1rem', margin: 0 }}>{manuais.map((m, i) => <li key={i} style={{ marginBottom: '.2rem' }}>{m}</li>)}</ul>}
        <div style={{ display: 'flex', gap: '.5rem', marginTop: '.9rem', flexWrap: 'wrap' }}>
          {c.status === 'respondido' && <button type="button" style={btn} disabled={pendente} onClick={() => rodar(() => marcarAplicado(c.id), 'Marcado como aplicado.')}>✔ Marcar como aplicado na plataforma</button>}
          {travado && <button type="button" style={btn2} disabled={pendente} onClick={() => rodar(() => reabrirCadastro(c.id), 'Cadastro reaberto para a escola corrigir.')}>Reabrir para a escola</button>}
        </div>
      </section>

      <section style={caixa}>
        <h2 style={h2}>Observações da equipe (a escola não vê)</h2>
        <textarea value={obs} onChange={e => setObs(e.target.value)} rows={3} style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #cbd5e1', borderRadius: 10, padding: '.6rem', fontSize: '.85rem', fontFamily: 'inherit' }} />
        <button type="button" style={{ ...btn2, marginTop: '.4rem' }} disabled={pendente} onClick={() => rodar(() => salvarObs(c.id, obs), 'Observação salva.')}>Salvar</button>
      </section>

      <section style={caixa}>
        <h2 style={h2}>Histórico</h2>
        <div style={{ fontSize: '.78rem', color: '#475569', display: 'grid', gap: '.15rem' }}>
          {eventos.map((e, i) => <div key={i}>{dt(e.created_at)} · {ROT_EVENTO[e.tipo] ?? e.tipo} ({e.autor}){e.detalhe?.pessoa ? ` · ${String(e.detalhe.pessoa)}` : ''}{e.detalhe?.responsavel ? ` · enviado por ${String(e.detalhe.responsavel)}` : ''}</div>)}
        </div>
      </section>

      <div style={{ marginTop: '1rem' }}>
        <button type="button" style={{ ...btn2, color: '#b91c1c' }} disabled={pendente}
          onClick={() => { if (confirm('Excluir este cadastro e todas as respostas? Não dá para desfazer.')) start(async () => { const r = await excluirCadastro(c.id); if (r.ok) router.push('/contratos/plataforma-educacional'); else setErro(r.error ?? 'Erro') }) }}>Excluir cadastro</button>
      </div>
    </div>
  )
}
