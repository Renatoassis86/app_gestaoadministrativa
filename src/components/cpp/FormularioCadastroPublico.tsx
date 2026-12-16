'use client'

import { Fragment, useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { buscarCadastro, colarPessoas, enviarCadastro, novaLinha, removerPessoaNova, salvarPessoa, salvarRespondente, type PatchPessoa, type PubRes } from '@/lib/cpp-publico'
import { PAPEIS, SERIES, descCurr, lerCurr, montarCurr, opcoesCurriculo, faltaNaNova, novaVazia, pendenciasEnvio, type Papel, type Pessoa } from '@/lib/cpp'
import type { CadastroPublico } from '@/lib/cpp-servidor'

const cel: React.CSSProperties = { padding: '.3rem .35rem', borderTop: '1px solid #e2e8f0', verticalAlign: 'top' }
const campo: React.CSSProperties = { width: '100%', padding: '.4rem .5rem', border: '1.5px solid #cbd5e1', borderRadius: 8, fontSize: '.85rem', boxSizing: 'border-box', background: '#fff' }
const th: React.CSSProperties = { textAlign: 'left', padding: '.5rem .35rem', fontSize: '.7rem', textTransform: 'uppercase', letterSpacing: '.04em', color: '#475569', background: '#f1f5f9', whiteSpace: 'nowrap' }
const obrig = <span style={{ color: '#b91c1c' }}>*</span>
type Salva = (patch: PatchPessoa) => Promise<boolean>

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
function Linha({ p, leitura, salvar, remover, erroLinha }: { p: Pessoa; leitura: boolean; salvar: Salva; remover: () => void; erroLinha?: string }) {
  const nova = p.origem === 'nova'
  const [f, setF] = useState({
    nome: p.nome,
    email: nova ? p.email : (p.email_novo ?? p.email),
    papel: ((nova ? p.papel_novo : (p.papel_novo ?? p.papel_atual)) ?? '') as '' | Papel,
    cargo: p.cargo ?? '',
    series: lerCurr(p.curriculos).series,
    itens: lerCurr(p.curriculos).itens,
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

  const falta = nova ? faltaNaNova({ ...p, nome: f.nome, email: f.email, papel_novo: f.papel || null, curriculos: montarCurr(f.series, f.itens) }) : []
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
        <td style={{ ...cel, minWidth: 170 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.25rem' }}>
            {SERIES.map(x => {
              const on = f.series.includes(x)
              return (
                <button key={x} type="button" disabled={trava} aria-pressed={on}
                  onClick={() => { const series = on ? f.series.filter(y => y !== x) : [...f.series, x]; setF(v => ({ ...v, series })); gravar({ series }) }}
                  style={{ border: `1px solid ${on ? '#16a34a' : '#cbd5e1'}`, background: on ? '#16a34a' : '#fff', color: on ? '#fff' : '#334155', borderRadius: 9999, padding: '.15rem .5rem', fontSize: '.72rem', fontWeight: 700, cursor: trava ? 'default' : 'pointer' }}>
                  {x.replace('Infantil ', 'Inf. ').replace(' ano', 'º').replace('ºº', 'º')}
                </button>
              )
            })}
          </div>
          <div style={{ fontSize: '.66rem', color: '#64748b', marginTop: '.2rem' }}>{f.series.length ? 'Marque todas em que dá aula' : nova ? (f.papel === 'gestor' ? 'Opcional para gestor' : 'Marque as séries') : 'Sem mudança'}</div>
        </td>
        <td style={{ ...cel, minWidth: 150 }}>
          {f.series.length > 0 && f.papel !== 'gestor'
            ? <div style={{ display: 'grid', gap: '.1rem' }}>
                {opcoesCurriculo(f.series).map(o => (
                  <label key={o} style={{ fontSize: '.76rem', display: 'flex', gap: '.3rem', alignItems: 'center', cursor: trava ? 'default' : 'pointer' }}>
                    <input type="checkbox" disabled={trava} checked={f.itens.includes(o)}
                      onChange={e => { const itens = e.target.checked ? [...f.itens, o] : f.itens.filter(x => x !== o); setF(x => ({ ...x, itens })); gravar({ itens }) }} />{o}
                  </label>
                ))}
              </div>
            : <span style={{ fontSize: '.74rem', color: '#94a3b8' }}>{f.papel === 'gestor' ? '—' : 'Escolha a série'}</span>}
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
      {(erroLinha || (nova && falta.length > 0 && (f.nome || f.email || f.papel || f.series.length))) && (
        <tr style={{ background: fundo }}><td colSpan={8} style={{ ...cel, borderTop: 'none', fontSize: '.74rem', color: erroLinha ? '#b91c1c' : '#92400e', paddingTop: 0 }}>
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

      <div style={{ ...caixa, padding: 0, overflowX: 'auto' }}>
        <table style={{ width: '100%', minWidth: 700, borderCollapse: 'collapse' }}>
          <thead><tr><th style={th}>Nome</th><th style={th}>E-mail</th><th style={th}>Acesso</th><th style={th}>Série e disciplina</th><th style={th}>Cargo</th><th style={th}>Situação</th></tr></thead>
          <tbody>
            {pessoas.map(p => {
              const s = situacao(p)
              const papel = (p.origem === 'nova' ? p.papel_novo : (p.papel_novo ?? p.papel_atual)) as Papel | null
              return (
                <tr key={p.id} style={{ opacity: s === 'Saiu da escola' ? .65 : 1 }}>
                  <td style={{ ...cel, fontSize: '.84rem', fontWeight: 600, textDecoration: s === 'Saiu da escola' ? 'line-through' : 'none' }}>{p.nome || '—'}</td>
                  <td style={{ ...cel, fontSize: '.82rem' }}>{p.origem === 'nova' ? (p.email || '—') : (p.email_novo || p.email)}</td>
                  <td style={{ ...cel, fontSize: '.82rem' }}>{papel ? PAPEIS[papel].nome.split(' (')[0] : '—'}</td>
                  <td style={{ ...cel, fontSize: '.82rem' }}>{descCurr(p.curriculos) || '—'}</td>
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
  const emFila = <T,>(fn: () => Promise<T>): Promise<T> => { pendRef.current = true; const p = fila.current.then(fn, fn); fila.current = p.catch(() => undefined); p.then(() => undefined, () => undefined).then(() => setTimeout(() => { pendRef.current = false }, 1500)); return p }
  const [aviso, setAviso] = useState('')
  const pendRef = useRef(false)
  // Várias pessoas da escola podem preencher ao mesmo tempo: a cada poucos segundos traz o que os outros fizeram.
  // As linhas já abertas mantêm o que está sendo digitado aqui (cada campo grava só o que mudou), então ninguém apaga o trabalho do outro.
  useEffect(() => {
    const t = setInterval(async () => {
      if (document.hidden || pendRef.current) return
      const r = await buscarCadastro(token)
      if (r.sessaoExpirada) { router.refresh(); return }
      if (pendRef.current || !r.ok || !r.dados) return
      const dados = r.dados
      setD(atual => {
        const a = atual.pessoas.map(p => p.id).sort().join(), b = dados.pessoas.map(p => p.id).sort().join()
        if (a !== b) { setAviso('Outra pessoa da escola também está preenchendo: a lista foi atualizada.'); setTimeout(() => setAviso(''), 8000) }
        return dados
      })
    }, 7000)
    return () => clearInterval(t)
  }, [token, router])
  const [texto, setTexto] = useState('')
  const [resumo, setResumo] = useState<string[]>([])

  const existentes = d.pessoas.filter(p => p.origem === 'existente')
  const novas = d.pessoas.filter(p => p.origem === 'nova')
  const falta = [...pendenciasEnvio(d.pessoas, d.series), ...(respNome.trim().length < 3 ? ['Informe o nome de quem está preenchendo.'] : [])]
  const leitura = false
  const enviado = d.status === 'respondido' || d.status === 'aplicado'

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
    <Linha key={p.id} p={p} leitura={leitura} erroLinha={erroLinha[p.id]} salvar={patch => salvarLinha(p.id, patch)}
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

      {aviso && <p style={{ border: '1px solid #bfdbfe', borderRadius: 10, padding: '.6rem .9rem', background: '#eff6ff', color: '#1e40af', marginTop: '1rem', fontSize: '.85rem' }}>{aviso}</p>}
      {enviado && <p style={{ border: '1px solid #bbf7d0', borderRadius: 10, padding: '.7rem .9rem', background: '#f0fdf4', color: '#166534', marginTop: '1rem', fontSize: '.86rem' }}>✔ Recebemos as suas respostas. Se precisar corrigir ou incluir alguém, altere abaixo e envie de novo.</p>}
      {d.status === 'em_preenchimento' && d.pessoas.length > 0 && <p style={{ border: '1px solid #fde68a', borderRadius: 10, padding: '.7rem .9rem', background: '#fffbeb', color: '#92400e', marginTop: '1rem', fontSize: '.85rem' }}>As alterações já estão salvas. Quando terminar, clique em <b>Enviar</b> no fim da página.</p>}
      {leitura && <p style={{ border: '1px solid #c7d2fe', borderRadius: 10, padding: '.7rem .9rem', background: '#eef2ff', color: '#3730a3', marginTop: '1rem', fontSize: '.86rem' }}>✔ Os acessos já foram atualizados na plataforma. Para novas mudanças, fale com a Cidade Viva Education.</p>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '.6rem', marginTop: '1.2rem', padding: '.8rem', border: '1px solid #e2e8f0', borderRadius: 12, background: '#fff' }}>
        <div><label style={{ fontSize: '.74rem', fontWeight: 700, color: '#334155' }}>Quem está preenchendo {obrig}</label>
          <input style={{ ...campo, marginTop: '.2rem' }} disabled={leitura} value={respNome} placeholder="Seu nome" onChange={e => setRespNome(e.target.value)} onBlur={salvarResp} /></div>
        <div><label style={{ fontSize: '.74rem', fontWeight: 700, color: '#334155' }}>Seu cargo (opcional)</label>
          <input style={{ ...campo, marginTop: '.2rem' }} disabled={leitura} value={respCargo} onChange={e => setRespCargo(e.target.value)} onBlur={salvarResp} /></div>
      </div>

      <Niveis />

      <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: 12 }}>
        <table style={{ width: '100%', minWidth: 760, borderCollapse: 'collapse' }}>
          <thead><tr>
            <th style={th}>Nome {obrig}</th><th style={th}>E-mail {obrig}</th><th style={th}>Acesso {obrig}</th><th style={th}>Séries (professor) {obrig}</th><th style={th}>Disciplina / currículo {obrig}</th><th style={th}>Cargo</th><th style={th}>Situação</th><th style={th} />
          </tr></thead>
          <tbody>
            {existentes.map(linha)}
            {novas.map(linha)}
            {d.pessoas.length === 0 && <tr><td colSpan={8} style={{ ...cel, textAlign: 'center', color: '#64748b', fontSize: '.85rem', padding: '1.2rem' }}>Nenhuma pessoa ainda. Clique em &quot;+ Adicionar pessoa&quot;.</td></tr>}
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
            <b> Nome | E-mail | Acesso (gestor ou professor) | Série | Cargo (opcional) | Disciplinas (Fundamental) ou currículo (Infantil)</b>. Depois é só conferir a tabela.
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
