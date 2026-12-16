'use client'

import { Fragment, useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { colarPessoas, enviarCadastro, novaLinha, removerPessoaNova, salvarPessoa, salvarRespondente, salvarSerie, type PatchPessoa, type PubRes } from '@/lib/cpp-publico'
import { PAPEIS, SERIES, faltaNaNova, novaVazia, pendenciasEnvio, type Papel, type Pessoa, type SeriesAlunos } from '@/lib/cpp'
import type { CadastroPublico } from '@/lib/cpp-servidor'

const cel: React.CSSProperties = { padding: '.3rem .35rem', borderTop: '1px solid #e2e8f0', verticalAlign: 'top' }
const campo: React.CSSProperties = { width: '100%', padding: '.4rem .5rem', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: '.85rem', boxSizing: 'border-box', background: '#fff' }
const th: React.CSSProperties = { textAlign: 'left', padding: '.5rem .35rem', fontSize: '.7rem', textTransform: 'uppercase', letterSpacing: '.04em', color: '#475569', background: '#f1f5f9', whiteSpace: 'nowrap' }
const obrig = <span style={{ color: '#b91c1c' }}>*</span>
type Salva = (patch: PatchPessoa) => Promise<boolean>

// Painel Oikos: a escola marca as séries que tem e digita a quantidade de alunos. Séries não marcadas não pedem nada.
// Fim da página: só as séries que a escola escolheu na tabela (dropdown de série) pedem a quantidade de alunos.
function Series({ series, emUso, leitura, salvar }: { series: SeriesAlunos; emUso: Set<string>; leitura: boolean; salvar: (serie: string, marcada: boolean, alunos: number | null) => Promise<boolean> }) {
  const [qtd, setQtd] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(series).map(([k, v]) => [k, v ? String(v) : ''])))
  const lista = SERIES.filter(sr => sr in series)
  if (lista.length === 0) return null
  return (
    <div style={{ border: '1px solid #e2e8f0', borderRadius: 12, padding: '.8rem', margin: '1.2rem 0 0', background: '#fff' }}>
      <div style={{ fontSize: '.88rem', fontWeight: 800 }}>Quantos alunos há em cada série? {obrig}</div>
      <div style={{ fontSize: '.78rem', color: '#475569', margin: '.15rem 0 .6rem' }}>Só as séries escolhidas na tabela aparecem aqui.</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '.4rem .8rem' }}>
        {lista.map(sr => (
          <div key={sr} style={{ display: 'flex', alignItems: 'center', gap: '.5rem', padding: '.3rem .5rem', borderRadius: 8, background: '#f0fdf4', border: '1px solid #bbf7d0' }}>
            <span style={{ flex: 1, fontSize: '.84rem', fontWeight: 700 }}>{sr}</span>
            <input type="number" min={1} max={5000} inputMode="numeric" disabled={leitura} placeholder="alunos" value={qtd[sr] ?? ''}
              style={{ ...campo, width: 84, padding: '.3rem .4rem' }}
              onChange={e => setQtd(x => ({ ...x, [sr]: e.target.value }))}
              onBlur={() => { const n = parseInt(qtd[sr] ?? '', 10); salvar(sr, true, Number.isFinite(n) ? n : null) }} />
            {!leitura && !emUso.has(sr) && <button type="button" title="Ninguém está nesta série: remover" onClick={() => { setQtd(x => ({ ...x, [sr]: '' })); salvar(sr, false, null) }}
              style={{ border: 'none', background: 'none', color: '#b91c1c', cursor: 'pointer', fontSize: '1rem' }}>✕</button>}
          </div>
        ))}
      </div>
    </div>
  )
}

function Niveis() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '.6rem', margin: '.8rem 0' }}>
      {(Object.keys(PAPEIS) as Papel[]).map(k => (
        <div key={k} style={{ border: '1px solid #e2e8f0', borderRadius: 12, padding: '.7rem .8rem', background: k === 'gestor' ? '#f0fdf4' : '#f8fafc', fontSize: '.8rem' }}>
          <strong style={{ fontSize: '.9rem' }}>Acesso de {PAPEIS[k].nome}</strong>
          <div style={{ color: '#475569', margin: '.1rem 0 .3rem' }}>{PAPEIS[k].resumo}</div>
          <div style={{ color: '#166534' }}><b>Dá direito a:</b>{PAPEIS[k].pode.map(t => <div key={t}>✔ {t}</div>)}</div>
          <div style={{ color: '#991b1b', marginTop: '.2rem' }}><b>Não dá direito a:</b>{PAPEIS[k].naoPode.map(t => <div key={t}>✖ {t}</div>)}</div>
        </div>
      ))}
    </div>
  )
}

// Uma linha da planilha. Quem já está cadastrado vem com nome (fixo), e-mail, acesso e série; a escola corrige o que mudou.
function Linha({ p, series, leitura, salvar, marcar, remover, erroLinha }: { p: Pessoa; series: SeriesAlunos; leitura: boolean; salvar: Salva; marcar: (serie: string) => Promise<unknown>; remover: () => void; erroLinha?: string }) {
  const nova = p.origem === 'nova'
  const [f, setF] = useState({
    nome: p.nome,
    email: nova ? p.email : (p.email_novo ?? p.email),
    papel: ((nova ? p.papel_novo : (p.papel_novo ?? p.papel_atual)) ?? '') as '' | Papel,
    cargo: p.cargo ?? '',
    serie: p.curriculos ?? '',
    saiu: p.decisao === 'desligar',
  })
  const [estado, setEstado] = useState<'' | 'salvando' | 'ok' | 'erro'>('')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  async function gravar(patch: PatchPessoa) { setEstado('salvando'); setEstado((await salvar(patch)) ? 'ok' : 'erro') }
  const emailPatch = (v: string): PatchPessoa => nova ? { email: v } : { email_novo: v }
  function digitar(campoLocal: 'nome' | 'email' | 'cargo', valor: string, patch: PatchPessoa) {
    setF(x => ({ ...x, [campoLocal]: valor }))
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => gravar(patch), 800)
  }
  function sair(patch: PatchPessoa) { if (timer.current) { clearTimeout(timer.current); timer.current = null } gravar(patch) }

  const falta = nova ? faltaNaNova({ ...p, nome: f.nome, email: f.email, papel_novo: f.papel || null, curriculos: f.serie || null }) : []
  const mudou = !nova && (f.saiu || (p.email_novo ?? '') !== '' || (p.papel_novo ?? '') !== '')
  const fundo = f.saiu ? '#fef2f2' : nova ? (falta.length ? '#fffdf5' : '#f6fef9') : '#fff'
  const trava = leitura || f.saiu

  return (
    <Fragment>
      <tr style={{ background: fundo, opacity: f.saiu ? .7 : 1 }}>
        <td style={cel}>
          {nova
            ? <input style={campo} disabled={leitura} value={f.nome} placeholder="Nome completo" autoComplete="off" onChange={e => digitar('nome', e.target.value, { nome: e.target.value })} onBlur={() => sair({ nome: f.nome })} />
            : <div style={{ padding: '.4rem .2rem', fontSize: '.85rem', fontWeight: 600, textDecoration: f.saiu ? 'line-through' : 'none' }}>{p.nome}</div>}
        </td>
        <td style={cel}>
          <input style={campo} type="email" disabled={trava} value={f.email} placeholder="e-mail de login" autoComplete="off"
            onChange={e => digitar('email', e.target.value, emailPatch(e.target.value))} onBlur={() => sair(emailPatch(f.email))} />
          {!nova && p.email_novo && <div style={{ fontSize: '.68rem', color: '#92400e' }}>era {p.email}</div>}
        </td>
        <td style={cel}>
          <select style={campo} disabled={trava} value={f.papel} onChange={e => { const v = e.target.value as '' | Papel; setF(x => ({ ...x, papel: v })); gravar({ papel_novo: v }) }}>
            {nova && <option value="">Escolha…</option>}
            <option value="professor">Professor</option><option value="gestor">Gestor</option>
          </select>
        </td>
        <td style={{ ...cel, minWidth: 130 }}>
          <select style={campo} disabled={trava} value={f.serie} onChange={async e => {
            const v = e.target.value; setF(x => ({ ...x, serie: v }))
            if (v && !(v in series)) await marcar(v)   // série ainda não marcada: marca no painel (a quantidade de alunos a escola informa lá em cima)
            gravar({ serie: v })
          }}>
            <option value="">{nova ? (f.papel === 'gestor' ? 'Todas / opcional' : 'Escolha…') : 'Sem mudança'}</option>
            {SERIES.map(x => <option key={x} value={x}>{x}{x in series ? '' : ' (marca no painel)'}</option>)}
          </select>
        </td>
        <td style={cel}><input style={campo} disabled={trava} value={f.cargo} placeholder="opcional" onChange={e => digitar('cargo', e.target.value, { cargo: e.target.value })} onBlur={() => sair({ cargo: f.cargo })} /></td>
        <td style={cel}>
          {nova
            ? <div style={{ display: 'flex', alignItems: 'center', gap: '.3rem' }}><span style={{ fontSize: '.78rem', color: '#15803d', fontWeight: 700 }}>Novo</span>
                {!leitura && <button type="button" onClick={remover} title="Remover" style={{ border: 'none', background: 'none', color: '#b91c1c', cursor: 'pointer', fontSize: '1rem' }}>✕</button>}</div>
            : <select style={campo} disabled={leitura} value={f.saiu ? 'saiu' : 'continua'} onChange={e => { const saiu = e.target.value === 'saiu'; setF(x => ({ ...x, saiu })); gravar({ situacao: saiu ? 'saiu' : 'continua' }) }}>
                <option value="continua">Continua{mudou && !f.saiu ? ' (alterado)' : ''}</option><option value="saiu">Saiu da escola</option>
              </select>}
        </td>
        <td style={{ ...cel, fontSize: '.7rem', whiteSpace: 'nowrap', color: estado === 'erro' ? '#b91c1c' : '#64748b' }}>
          {estado === 'salvando' ? '…' : estado === 'erro' ? '⚠' : nova ? (falta.length ? `falta ${falta.length}` : '✓') : estado === 'ok' ? '✓' : ''}
        </td>
      </tr>
      {(erroLinha || (nova && falta.length > 0 && (f.nome || f.email || f.papel || f.serie))) && (
        <tr style={{ background: fundo }}><td colSpan={7} style={{ ...cel, borderTop: 'none', fontSize: '.74rem', color: erroLinha ? '#b91c1c' : '#92400e', paddingTop: 0 }}>
          {erroLinha || `Falta: ${falta.join(', ')}`}
        </td></tr>
      )}
    </Fragment>
  )
}

// Página de resumo: tudo o que a escola informou, para conferir, voltar a editar ou enviar de vez.
function Resumo({ d, respNome, respCargo, falta, enviado, leitura, pendente, erro, editar, enviar }: {
  d: CadastroPublico; respNome: string; respCargo: string; falta: string[]; enviado: boolean; leitura: boolean; pendente: boolean; erro: string; editar: () => void; enviar: () => void
}) {
  const pessoas = d.pessoas.filter(p => !novaVazia(p))
  const situacao = (p: Pessoa) => p.decisao === 'desligar' ? 'Saiu da escola' : p.origem === 'nova' ? 'Novo' : ((p.email_novo ?? '') !== '' || (p.papel_novo ?? '') !== '') ? 'Alterado' : 'Continua'
  const cor = (s: string) => s === 'Saiu da escola' ? '#b91c1c' : s === 'Novo' ? '#15803d' : s === 'Alterado' ? '#92400e' : '#475569'
  const contagem = (s: string) => pessoas.filter(p => situacao(p) === s).length
  const series = SERIES.filter(sr => sr in d.series)
  const botao: React.CSSProperties = { padding: '.7rem 1.3rem', borderRadius: 9999, fontWeight: 800, fontSize: '.95rem', cursor: 'pointer' }
  const caixa: React.CSSProperties = { border: '1px solid #e2e8f0', borderRadius: 12, padding: '.8rem', background: '#fff', marginTop: '.8rem' }
  return (
    <div>
      <p style={{ fontSize: '.78rem', fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: '#15803d', margin: 0 }}>Cadastro Plataforma Educacional · Resumo</p>
      <h1 style={{ fontFamily: 'var(--font-cormorant, Georgia, serif)', fontSize: '1.9rem', lineHeight: 1.15, margin: '.3rem 0 .5rem' }}>{d.escolaNome}</h1>
      {enviado
        ? <p style={{ border: '1px solid #bbf7d0', borderRadius: 10, padding: '.7rem .9rem', background: '#f0fdf4', color: '#166534', fontSize: '.88rem', margin: 0 }}>✔ Recebemos as suas respostas. Está tudo certo? Se precisar corrigir ou incluir alguém, clique em Editar e envie de novo.</p>
        : <p style={{ fontSize: '.9rem', color: '#475569', lineHeight: 1.55, margin: 0 }}>Confira o que foi cadastrado. Se algo estiver errado, volte e edite. Quando estiver tudo certo, envie definitivamente para a Cidade Viva Education.</p>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '.5rem', marginTop: '.8rem' }}>
        {(['Continua', 'Alterado', 'Novo', 'Saiu da escola'] as const).map(s => (
          <div key={s} style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: '.5rem .7rem', background: '#fff' }}>
            <div style={{ fontSize: '.64rem', fontWeight: 800, textTransform: 'uppercase', color: '#64748b' }}>{s === 'Continua' ? 'Continuam' : s === 'Alterado' ? 'Alterados' : s === 'Novo' ? 'Novos' : 'Saíram'}</div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: cor(s) }}>{contagem(s)}</div>
          </div>
        ))}
      </div>

      <div style={caixa}>
        <div style={{ fontSize: '.86rem', fontWeight: 800, marginBottom: '.4rem' }}>Quantos alunos há em cada série</div>
        {series.length === 0
          ? <div style={{ fontSize: '.82rem', color: '#92400e' }}>Nenhuma série informada ainda.</div>
          : <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.4rem' }}>{series.map(sr => (
              <span key={sr} style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 9999, padding: '.25rem .7rem', fontSize: '.82rem' }}><b>{sr}</b>: {d.series[sr] ?? '—'} aluno(s)</span>
            ))}</div>}
      </div>

      <div style={{ ...caixa, padding: 0, overflowX: 'auto' }}>
        <table style={{ width: '100%', minWidth: 700, borderCollapse: 'collapse' }}>
          <thead><tr><th style={th}>Nome</th><th style={th}>E-mail</th><th style={th}>Acesso</th><th style={th}>Série</th><th style={th}>Cargo</th><th style={th}>Situação</th></tr></thead>
          <tbody>
            {pessoas.map(p => {
              const s = situacao(p)
              const papel = (p.origem === 'nova' ? p.papel_novo : (p.papel_novo ?? p.papel_atual)) as Papel | null
              return (
                <tr key={p.id} style={{ opacity: s === 'Saiu da escola' ? .65 : 1 }}>
                  <td style={{ ...cel, fontSize: '.84rem', fontWeight: 600, textDecoration: s === 'Saiu da escola' ? 'line-through' : 'none' }}>{p.nome || '—'}</td>
                  <td style={{ ...cel, fontSize: '.82rem' }}>{p.origem === 'nova' ? (p.email || '—') : (p.email_novo || p.email)}</td>
                  <td style={{ ...cel, fontSize: '.82rem' }}>{papel ? PAPEIS[papel].nome.split(' (')[0] : '—'}</td>
                  <td style={{ ...cel, fontSize: '.82rem' }}>{p.curriculos || '—'}</td>
                  <td style={{ ...cel, fontSize: '.82rem' }}>{p.cargo || '—'}</td>
                  <td style={{ ...cel, fontSize: '.8rem', fontWeight: 700, color: cor(s) }}>{s}</td>
                </tr>
              )
            })}
            {pessoas.length === 0 && <tr><td colSpan={6} style={{ ...cel, textAlign: 'center', color: '#64748b', padding: '1rem' }}>Nenhuma pessoa informada.</td></tr>}
          </tbody>
        </table>
      </div>

      <div style={{ fontSize: '.82rem', color: '#334155', marginTop: '.8rem' }}>Preenchido por: <b>{respNome || '—'}</b>{respCargo ? ` (${respCargo})` : ''}</div>

      {erro && <p role="alert" style={{ color: '#b91c1c', fontSize: '.88rem', marginTop: '.8rem' }}>{erro}</p>}
      {!enviado && falta.length > 0 && <ul style={{ fontSize: '.8rem', color: '#92400e', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: '.6rem 1.4rem', marginTop: '.8rem' }}>{falta.map(f => <li key={f}>{f}</li>)}</ul>}
      {!leitura && (
        <div style={{ display: 'flex', gap: '.6rem', flexWrap: 'wrap', marginTop: '1rem' }}>
          <button type="button" onClick={editar} style={{ ...botao, border: '2px solid #64748b', background: '#fff', color: '#334155' }}>{enviado ? '✎ Editar respostas' : '← Voltar e editar'}</button>
          {!enviado && <button type="button" disabled={pendente || falta.length > 0} onClick={enviar}
            style={{ ...botao, flex: 1, minWidth: 240, border: 'none', background: falta.length ? '#94a3b8' : '#16a34a', color: '#fff', cursor: falta.length ? 'not-allowed' : 'pointer' }}>
            {pendente ? 'Enviando…' : 'Enviar definitivamente'}
          </button>}
        </div>
      )}
      {leitura && <p style={{ border: '1px solid #c7d2fe', borderRadius: 10, padding: '.7rem .9rem', background: '#eef2ff', color: '#3730a3', marginTop: '1rem', fontSize: '.86rem' }}>✔ Os acessos já foram atualizados na plataforma. Para novas mudanças, fale com a Cidade Viva Education.</p>}
    </div>
  )
}

export function FormularioCadastroPublico({ token, inicial }: { token: string; inicial: CadastroPublico }) {
  const router = useRouter()
  const [d, setD] = useState(inicial)
  const [erro, setErro] = useState('')
  const [erroLinha, setErroLinha] = useState<Record<string, string>>({})
  const [pendente, start] = useTransition()
  const [respNome, setRespNome] = useState(inicial.respondenteNome)
  const [respCargo, setRespCargo] = useState(inicial.respondenteCargo)
  const [colar, setColar] = useState(false)
  const [verResumo, setVerResumo] = useState(inicial.status === 'respondido' || inicial.status === 'aplicado')
  // Todas as gravações saem uma de cada vez, na ordem em que a escola fez: evita que cliques rápidos se sobreponham e que uma resposta antiga desfaça uma nova.
  const fila = useRef<Promise<unknown>>(Promise.resolve())
  const emFila = <T,>(fn: () => Promise<T>): Promise<T> => { const p = fila.current.then(fn, fn); fila.current = p.catch(() => undefined); return p }
  const [texto, setTexto] = useState('')
  const [resumo, setResumo] = useState<string[]>([])

  const existentes = d.pessoas.filter(p => p.origem === 'existente')
  const novas = d.pessoas.filter(p => p.origem === 'nova')
  const falta = [...pendenciasEnvio(d.pessoas, d.series), ...(respNome.trim().length < 3 ? ['Informe o nome de quem está preenchendo.'] : [])]
  const leitura = d.status === 'aplicado'
  const enviado = d.status === 'respondido'

  function aplicar(r: PubRes) {
    if (r.sessaoExpirada) { router.refresh(); return false }
    if (r.dados) setD(r.dados)
    if (!r.ok) { setErro(r.error ?? 'Não foi possível salvar.'); return false }
    setErro(''); return true
  }
  const rodar = (f: () => Promise<PubRes>) => start(async () => { aplicar(await emFila(f)) })
  async function salvarLinha(id: string, patch: PatchPessoa) {
    const r = await emFila(() => salvarPessoa(token, id, patch))
    if (r.sessaoExpirada) { router.refresh(); return false }
    if (r.dados) setD(r.dados)
    setErroLinha(e => ({ ...e, [id]: r.ok ? '' : (r.error ?? 'Não foi possível salvar.') }))
    return r.ok
  }
  const salvarResp = () => { if (!leitura) emFila(() => salvarRespondente(token, respNome, respCargo)) }
  const linha = (p: Pessoa) => (
    <Linha key={p.id} p={p} series={d.series} leitura={leitura} erroLinha={erroLinha[p.id]} salvar={patch => salvarLinha(p.id, patch)}
      marcar={serie => emFila(() => salvarSerie(token, serie, true, d.series[serie] ?? null)).then(aplicar)}
      remover={() => { if (confirm('Remover esta pessoa da lista?')) rodar(() => removerPessoaNova(token, p.id)) }} />
  )

  if (verResumo) {
    return <Resumo d={d} respNome={respNome} respCargo={respCargo} falta={falta} enviado={enviado} leitura={leitura} pendente={pendente} erro={erro}
      editar={() => { setErro(''); setVerResumo(false); window.scrollTo({ top: 0 }) }}
      enviar={() => start(async () => { aplicar(await emFila(async () => { await salvarRespondente(token, respNome, respCargo); return enviarCadastro(token) })) })} />
  }

  return (
    <div>
      <p style={{ fontSize: '.78rem', fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: '#15803d', margin: 0 }}>Cadastro Plataforma Educacional</p>
      <h1 style={{ fontFamily: 'var(--font-cormorant, Georgia, serif)', fontSize: '1.9rem', lineHeight: 1.15, margin: '.3rem 0 .5rem' }}>{d.escolaNome}</h1>
      <p style={{ fontSize: '.9rem', color: '#475569', lineHeight: 1.55, margin: 0 }}>
        <b>Para que serve:</b> criar e manter os acessos da sua escola na plataforma educacional (Campus Virtual). Reúna antes as informações de todos os gestores e professores da sua escola e preencha a planilha abaixo, com uma linha por pessoa (você também pode colar as linhas de uma planilha sua).
        {existentes.length > 0 && ' Quem já está cadastrado já aparece: corrija o que mudou ou marque quem saiu.'} Tudo é salvo sozinho: pode sair para buscar uma informação e voltar neste link quando quiser. Campos com {obrig} são essenciais.
      </p>

      {enviado && <p style={{ border: '1px solid #bbf7d0', borderRadius: 10, padding: '.7rem .9rem', background: '#f0fdf4', color: '#166534', marginTop: '1rem', fontSize: '.86rem' }}>✔ Recebemos as suas respostas. Se precisar corrigir ou incluir alguém, altere abaixo e envie de novo.</p>}
      {d.status === 'em_preenchimento' && d.pessoas.length > 0 && <p style={{ border: '1px solid #fde68a', borderRadius: 10, padding: '.7rem .9rem', background: '#fffbeb', color: '#92400e', marginTop: '1rem', fontSize: '.85rem' }}>As alterações já estão salvas. Quando terminar, clique em <b>Enviar</b> no fim da página.</p>}
      {leitura && <p style={{ border: '1px solid #c7d2fe', borderRadius: 10, padding: '.7rem .9rem', background: '#eef2ff', color: '#3730a3', marginTop: '1rem', fontSize: '.86rem' }}>✔ Os acessos já foram atualizados na plataforma. Para novas mudanças, fale com a Cidade Viva Education.</p>}

      <Niveis />

      <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: 12 }}>
        <table style={{ width: '100%', minWidth: 760, borderCollapse: 'collapse' }}>
          <thead><tr>
            <th style={th}>Nome {obrig}</th><th style={th}>E-mail {obrig}</th><th style={th}>Acesso {obrig}</th><th style={th}>Série (professor) {obrig}</th><th style={th}>Cargo</th><th style={th}>Situação</th><th style={th} />
          </tr></thead>
          <tbody>
            {existentes.map(linha)}
            {novas.map(linha)}
            {d.pessoas.length === 0 && <tr><td colSpan={7} style={{ ...cel, textAlign: 'center', color: '#64748b', fontSize: '.85rem', padding: '1.2rem' }}>Nenhuma pessoa ainda. Clique em &quot;+ Adicionar pessoa&quot;.</td></tr>}
          </tbody>
        </table>
      </div>
      {!leitura && (
        <div style={{ display: 'flex', gap: '.6rem', flexWrap: 'wrap', marginTop: '.6rem' }}>
          <button type="button" disabled={pendente} onClick={() => rodar(() => novaLinha(token))}
            style={{ padding: '.55rem 1.1rem', border: '2px dashed #16a34a', borderRadius: 10, background: '#f0fdf4', color: '#166534', fontWeight: 800, cursor: 'pointer' }}>
            + Adicionar pessoa
          </button>
          <button type="button" onClick={() => setColar(v => !v)}
            style={{ padding: '.55rem 1.1rem', border: '2px dashed #64748b', borderRadius: 10, background: '#f8fafc', color: '#334155', fontWeight: 800, cursor: 'pointer' }}>
            Colar da minha planilha
          </button>
        </div>
      )}
      {!leitura && colar && (
        <div style={{ marginTop: '.6rem', border: '1px solid #e2e8f0', borderRadius: 12, padding: '.8rem', background: '#f8fafc' }}>
          <div style={{ fontSize: '.8rem', color: '#334155', marginBottom: '.4rem' }}>
            Copie as linhas da sua planilha (Excel ou Google Planilhas) e cole aqui, uma pessoa por linha, nesta ordem de colunas:
            <b> Nome | E-mail | Acesso (gestor ou professor) | Série | Cargo (opcional)</b>. Depois é só conferir a tabela.
          </div>
          <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={6} placeholder={'Maria Souza\tmaria@escola.com\tprofessor\tInfantil 3'}
            style={{ ...campo, fontFamily: 'monospace', resize: 'vertical' }} />
          <button type="button" disabled={pendente || !texto.trim()}
            onClick={() => start(async () => {
              const r = await emFila(() => colarPessoas(token, texto))
              if (r.sessaoExpirada) { router.refresh(); return }
              if (r.dados) setD(r.dados)
              if (!r.ok) { setErro(r.error ?? 'Não foi possível importar.'); return }
              setErro(''); setResumo(r.resumo ?? []); setTexto('')
            })}
            style={{ marginTop: '.5rem', padding: '.5rem 1.1rem', border: 'none', borderRadius: 9999, background: '#16a34a', color: '#fff', fontWeight: 800, cursor: 'pointer' }}>
            {pendente ? 'Importando…' : 'Importar para a tabela'}
          </button>
          {resumo.length > 0 && <ul style={{ fontSize: '.78rem', color: '#92400e', margin: '.6rem 0 0', paddingLeft: '1.2rem' }}>{resumo.map((x, i) => <li key={i}>{x}</li>)}</ul>}
        </div>
      )}

      <Series key={Object.keys(d.series).join('|')} series={d.series} emUso={new Set(d.pessoas.filter(p => p.decisao !== 'desligar').map(p => p.curriculos ?? ''))} leitura={leitura}
        salvar={(serie, marcada, alunos) => emFila(() => salvarSerie(token, serie, marcada, alunos)).then(r => { aplicar(r); return r.ok })} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '.6rem', marginTop: '1.2rem' }}>
        <div><label style={{ fontSize: '.74rem', fontWeight: 700, color: '#334155' }}>Quem está preenchendo {obrig}</label>
          <input style={{ ...campo, marginTop: '.2rem' }} disabled={leitura} value={respNome} placeholder="Seu nome" onChange={e => setRespNome(e.target.value)} onBlur={salvarResp} /></div>
        <div><label style={{ fontSize: '.74rem', fontWeight: 700, color: '#334155' }}>Seu cargo (opcional)</label>
          <input style={{ ...campo, marginTop: '.2rem' }} disabled={leitura} value={respCargo} onChange={e => setRespCargo(e.target.value)} onBlur={salvarResp} /></div>
      </div>

      {erro && <p role="alert" style={{ color: '#b91c1c', fontSize: '.88rem', marginTop: '.8rem' }}>{erro}</p>}
      {!leitura && (
        <>
          {falta.length > 0 && <ul style={{ fontSize: '.8rem', color: '#92400e', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: '.6rem 1.4rem', marginTop: '1rem' }}>{falta.map(f => <li key={f}>{f}</li>)}</ul>}
          <button type="button" disabled={pendente}
            onClick={() => start(async () => { await emFila(() => salvarRespondente(token, respNome, respCargo)); setVerResumo(true); window.scrollTo({ top: 0 }) })}
            style={{ width: '100%', marginTop: '1rem', padding: '.9rem', border: 'none', borderRadius: 9999, background: '#16a34a', color: '#fff', fontWeight: 800, fontSize: '1rem', cursor: 'pointer' }}>
            Revisar o resumo e enviar
          </button>
          <p style={{ fontSize: '.72rem', color: '#64748b', textAlign: 'center' }}>Tudo é salvo a cada passo. Você pode voltar a este link para editar quando quiser, até a equipe aplicar na plataforma.</p>
        </>
      )}
    </div>
  )
}
