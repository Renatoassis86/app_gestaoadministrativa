'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { LogoB2B } from '@/components/contratos/LogoB2B'
import { createClient } from '@/lib/supabase/client'
import { BUCKET_CONTRATOS } from '@/lib/contratos'
import { buscarDadosNaPlataforma, criarB2B, confirmarCamposB2B, salvarCampoB2B, type RelatorioBusca } from '@/lib/b2b-escolas-actions'
import {
  BLOCOS, UFS, alertaPrazo, calcular, diasAte, erroDeFormato, fmtData, fmtMoeda, obrigatoriosEmBranco, percentualPreenchido,
  type Campo, type Registro,
} from '@/lib/b2b-escolas'

export interface ContratoArq { id: string; nome: string; path: string }

// Planilha de cadastro Eskolare: escolas nas linhas, dados nas colunas. Cada célula salva sozinha ao sair do campo.
const GRUPOS = BLOCOS.filter(b => b.id !== 'controle').map(b => ({
  ...b, campos: b.campos.filter(c => c.chave !== 'escola' && c.chave !== 'numero'),
}))
const CORES: Record<string, string> = { ident: '#0f766e', endereco: '#1d4ed8', portal: '#7c3aed', financeiro: '#be185d', recebimento: '#b45309', legal: '#475569', contrato: '#15803d', pedido: '#0369a1', precos: '#a16207', outros: '#64748b' }
const NOME_CURTO: Record<string, string> = { ident: 'Identificação', endereco: 'Endereço', portal: 'Portal (acesso)', financeiro: 'Financeiro', recebimento: 'Recebe kits', legal: 'Rep. legal', contrato: 'Contrato e cobrança', pedido: 'Kits por série', precos: 'Preços (R$)', outros: 'Outros' }
const LARG: Record<string, number> = {
  cnpj: 118, cep: 74, uf: 44, email: 150, tel: 104, data: 104, int: 42, moeda: 84, pct: 44, sel: 112, simnao: 52, arquivo: 92, texto: 120, longo: 150,
  razao_social: 150, nome_plataforma: 130, rua: 140, numero_end: 48, complemento: 80, bairro: 100, cidade: 100, situacao: 150, status: 100, responsavel: 70,
  inscricao_estadual: 96, esp_desc: 90, esp_qtd: 40, forma_pagamento: 96, descontos: 120, divergencias: 160, portal_cargo: 90, rec_horario: 90, logo_enviada: 52,
}
const larg = (c: Campo) => LARG[c.chave] ?? LARG[c.tipo] ?? 100
const ROT_CURTO: Record<string, string> = {
  inscricao_estadual: 'Insc. estadual', razao_social: 'Razão social', nome_plataforma: 'Nome na plataforma', numero_end: 'Nº', parcelas_mesmo_dia: 'Mesmo dia?',
  portal_telefone: 'Telefone', fin_telefone: 'Telefone', rec_telefone: 'Telefone', primeira_parcela: '1ª parcela', num_parcelas: 'Parcelas', valor_contrato: 'Valor do contrato',
  forma_pagamento: 'Forma pgto', contrato_pdf: 'Contrato (PDF)', esp_desc: 'Especial: tipo', esp_qtd: 'Especial: qtd', inicio_ano_letivo: 'Início do ano letivo', divergencias: 'Pontos a validar', juros_mes: 'Juros %', multa: 'Multa %',
  p_infantil: 'Infantil', p_1ano: '1º ano', p_2a5: '2º ao 5º', p_especial: 'Especial', logo_enviada: 'Logo?', descontos: 'Descontos',
}
const rot = (c: Campo) => ROT_CURTO[c.chave] ?? c.rotulo.replace(/ \(.*/, '')

function exibir(c: Campo, v: unknown): string {
  if (v == null) return ''
  if (c.tipo === 'moeda') return fmtMoeda(Number(v))
  if (c.tipo === 'pct') return String(v).replace('.', ',')
  if (c.tipo === 'simnao') return v === true ? 'sim' : v === false ? 'não' : ''
  return String(v)
}

const entrada: React.CSSProperties = { width: '100%', boxSizing: 'border-box', height: 26, padding: '0 .3rem', fontSize: '.7rem', border: '1px solid transparent', background: 'transparent', color: '#0f172a', fontFamily: 'inherit', minWidth: 0, outline: 'none' }

function Celula({ c, r, erro, salvando, onSalvar }: { c: Campo; r: Registro; erro?: string; salvando: boolean; onSalvar: (c: Campo, v: string) => void }) {
  const atual = exibir(c, r[c.chave])
  const [v, setV] = useState(atual)
  const vazio = atual.trim() === ''
  const faltaObrig = !!c.obrig && vazio
  const fmtErr = erroDeFormato(c, r[c.chave])
  const conferir = (r.a_conferir ?? []).includes(c.chave)
  const bg = erro || fmtErr ? '#ffedd5' : faltaObrig ? '#fee2e2' : conferir ? '#fef9c3' : 'transparent'
  const bd = erro || fmtErr ? '#fb923c' : faltaObrig ? '#ef4444' : conferir ? '#fde047' : 'transparent'
  const sair = () => { if (v !== atual) onSalvar(c, v) }
  const estilo = { ...entrada, background: bg, border: `1px solid ${bd}`, boxShadow: faltaObrig ? 'inset 0 0 0 1px #ef4444' : undefined }
  const dica = erro ?? fmtErr ?? (faltaObrig ? 'Falta informar (obrigatório)' : conferir ? 'Veio da carga inicial: confira. Editar confirma.' : undefined)
  const ops = c.tipo === 'uf' ? [...UFS] : c.tipo === 'simnao' ? ['sim', 'não'] : [...(c.opcoes ?? [])]
  return (
    <div style={{ position: 'relative' }} title={dica}>
      {c.tipo === 'sel' || c.tipo === 'uf' || c.tipo === 'simnao' ? (
        <select value={v} style={estilo} onChange={e => { setV(e.target.value); onSalvar(c, e.target.value) }}>
          <option value="">—</option>{ops.map(o => <option key={o}>{o}</option>)}
        </select>
      ) : (
        <input value={v} type={c.tipo === 'data' ? 'date' : 'text'} style={estilo} placeholder={faltaObrig ? 'faltando' : c.padrao ? c.padrao : ''}
          inputMode={['int', 'moeda', 'pct', 'cep', 'tel'].includes(c.tipo) ? 'decimal' : undefined}
          onChange={e => setV(e.target.value)} onBlur={sair} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
      )}
      {salvando && <span style={{ position: 'absolute', right: 3, top: 5, fontSize: '.6rem', color: '#64748b' }}>…</span>}
    </div>
  )
}

export function CelulaContrato({ r, arqs, onAnexado }: { r: Registro; arqs: ContratoArq[]; onAnexado: (a: ContratoArq) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [env, setEnv] = useState(false); const [erro, setErro] = useState('')
  const ok = !!r.contrato_anexado
  async function enviar(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0]; if (!file) return
    if (file.size > 20 * 1024 * 1024) { setErro('Acima de 20 MB'); return }
    setEnv(true); setErro('')
    const sb = createClient()
    const seguro = file.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '_')
    const path = r.escola_id ? `${r.escola_id}/${Date.now()}_${seguro}` : `b2b/${r.id}/${Date.now()}_${seguro}`
    const up = await sb.storage.from(BUCKET_CONTRATOS).upload(path, file, { contentType: file.type, upsert: false })
    if (up.error) { setErro(up.error.message); setEnv(false); return }
    let reg: ContratoArq = { id: path, nome: file.name, path }
    if (r.escola_id) {
      const { data, error } = await sb.from('contratos_arquivos').insert({ escola_id: r.escola_id, nome: file.name, path, tamanho: file.size, tipo: file.type, categoria: 'contrato' }).select('id, nome, path').single()
      if (error || !data) { await sb.storage.from(BUCKET_CONTRATOS).remove([path]); setErro(error?.message ?? 'Erro ao registrar'); setEnv(false); return }
      reg = data as ContratoArq
    }
    onAnexado(reg); setEnv(false)
    if (ref.current) ref.current.value = ''
  }
  async function abrir() {
    const a = arqs[0]; if (!a) return
    const { data, error } = await createClient().storage.from(BUCKET_CONTRATOS).createSignedUrl(a.path, 120)
    if (error || !data) { setErro('Não abriu'); return }
    window.open(data.signedUrl, '_blank', 'noopener')
  }
  const id = `ctr-${r.id}`
  return (
    <div style={{ display: 'flex', gap: 3, alignItems: 'center', background: ok ? '#f0fdf4' : '#fee2e2', border: `1px solid ${ok ? '#86efac' : '#ef4444'}`, borderRadius: 4, padding: '1px 3px', height: 26, boxSizing: 'border-box' }} title={erro || (ok ? arqs[0]?.nome : 'Anexe o contrato assinado: dele saem todos os dados')}>
      <input ref={ref} id={id} type="file" hidden accept=".pdf,.docx,.png,.jpg,.jpeg" onChange={enviar} />
      {ok && <button onClick={abrir} style={{ border: 'none', background: 'none', color: '#15803d', fontWeight: 800, fontSize: '.66rem', cursor: 'pointer', padding: 0 }}>✓ abrir</button>}
      <label htmlFor={id} style={{ marginLeft: ok ? 'auto' : 0, color: ok ? '#64748b' : '#b91c1c', fontWeight: 800, fontSize: '.66rem', cursor: env ? 'wait' : 'pointer', whiteSpace: 'nowrap' }}>{env ? 'enviando…' : ok ? '+' : '⬆ anexar'}</label>
      {erro && <span style={{ color: '#b91c1c', fontSize: '.6rem' }}>!</span>}
    </div>
  )
}

export function B2BPlanilha({ registros, contratos }: { registros: Registro[]; contratos: Record<string, ContratoArq[]> }) {
  const router = useRouter()
  const [buscando, startBusca] = useTransition()
  const [relatorio, setRelatorio] = useState<RelatorioBusca[] | null>(null)
  const [rows, setRows] = useState(registros)
  useEffect(() => setRows(registros), [registros])
  const [arqs, setArqs] = useState(contratos)
  useEffect(() => setArqs(contratos), [contratos])
  const [erros, setErros] = useState<Record<string, string>>({})
  const [salvando, setSalvando] = useState<Record<string, boolean>>({})
  const [msg, setMsg] = useState<{ t: 'ok' | 'erro'; m: string } | null>(null)
  const [ocultos, setOcultos] = useState<Set<string>>(new Set(['legal', 'outros']))
  const [soFalta, setSoFalta] = useState(false)

  const atualizar = (id: string, patch: Record<string, unknown>) => setRows(l => l.map(x => (x.id === id ? { ...x, ...patch } : x)))

  async function salvar(r: Registro, c: Campo, valor: string) {
    const k = `${r.id}:${c.chave}`
    setSalvando(s => ({ ...s, [k]: true })); setErros(e => { const { [k]: _, ...o } = e; return o })
    const res = await salvarCampoB2B(r.id, c.chave, valor)
    setSalvando(s => ({ ...s, [k]: false }))
    if (!res.ok) { setErros(e => ({ ...e, [k]: res.error ?? 'Erro ao salvar' })); setMsg({ t: 'erro', m: `${r.escola} · ${rot(c)}: ${res.error ?? 'erro ao salvar'}` }); return }
    atualizar(r.id, { [c.chave]: res.valor ?? null, a_conferir: (r.a_conferir ?? []).filter(x => x !== c.chave), ...(res.status ? { status: res.status } : {}) })
    setMsg({ t: 'ok', m: `Salvo: ${r.escola} · ${rot(c)}` })
    if (c.chave === 'cep' && typeof res.valor === 'string' && res.valor.replace(/\D/g, '').length === 8) await cep(r.id, res.valor)
  }
  async function cep(id: string, valor: string) {
    try {
      const d = await (await fetch(`https://viacep.com.br/ws/${valor.replace(/\D/g, '')}/json/`)).json()
      if (d.erro) { setMsg({ t: 'erro', m: 'CEP não encontrado. Confira o número.' }); return }
      const patch: Record<string, unknown> = {}
      for (const [k, v] of [['rua', d.logradouro], ['bairro', d.bairro], ['cidade', d.localidade], ['uf', d.uf]] as [string, string][]) {
        if (!v) continue
        const res = await salvarCampoB2B(id, k, v)
        if (res.ok) patch[k] = res.valor
      }
      atualizar(id, patch); setMsg({ t: 'ok', m: 'Endereço preenchido pelo CEP. Confira número e complemento.' })
    } catch { setMsg({ t: 'erro', m: 'Não foi possível consultar o CEP agora.' }) }
  }
  async function confirmarLinha(r: Registro) {
    const res = await confirmarCamposB2B(r.id, r.a_conferir ?? [])
    if (res.ok) { atualizar(r.id, { a_conferir: [] }); setMsg({ t: 'ok', m: `${r.escola}: campos confirmados` }) } else setMsg({ t: 'erro', m: res.error ?? 'Erro' })
  }

  const nova = () => {
    const n = prompt('Nome da escola:'); if (!n?.trim()) return
    criarB2B(n).then(res => { if (!res.ok) setMsg({ t: 'erro', m: res.error ?? 'Erro' }); else { setMsg({ t: 'ok', m: 'Escola criada' }); router.refresh() } })
  }
  const buscar = () => {
    if (!confirm('Buscar na plataforma (cadastro da escola, contrato, formulários, previsão de pedidos e ficha Eskolare) o que já sabemos de cada escola?\n\nSó campos em branco serão preenchidos, ficam em amarelo (a conferir) e continuam editáveis.')) return
    startBusca(async () => {
      const res = await buscarDadosNaPlataforma()
      if (!res.ok) { setMsg({ t: 'erro', m: res.error ?? 'Erro na busca' }); return }
      setRelatorio(res.relatorio ?? [])
      setMsg({ t: 'ok', m: `Busca concluída: ${(res.relatorio ?? []).reduce((t, x) => t + x.preenchidos.length, 0)} campos preenchidos` })
      router.refresh()
    })
  }
  const grupos = GRUPOS.filter(g => !ocultos.has(g.id))
  const totalFaltas = useMemo(() => rows.reduce((t, r) => t + obrigatoriosEmBranco(r).length, 0), [rows])
  const urgentes = rows.filter(r => { const d = diasAte(r.primeira_parcela); return d != null && d <= 21 && r.status !== 'Validado' }).length
  const linhas = soFalta ? rows.filter(r => obrigatoriosEmBranco(r).length > 0) : rows
  const th: React.CSSProperties = { padding: '3px 3px', fontSize: '.62rem', fontWeight: 700, color: '#334155', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', borderRight: '1px solid #eef2f7', textAlign: 'left', lineHeight: 1.15, verticalAlign: 'bottom', position: 'sticky' }
  const td: React.CSSProperties = { padding: 1, borderBottom: '1px solid #eef2f7', borderRight: '1px solid #f1f5f9', fontSize: '.7rem', whiteSpace: 'nowrap', background: '#fff' }
  const colEsc = 150

  return (
    <section>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.7rem', alignItems: 'center', marginBottom: '.7rem' }}>
        <h2 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>Cadastro Eskolare · cobrança por boleto</h2>
        <span style={{ fontSize: '.7rem', fontWeight: 900, letterSpacing: '.06em', color: '#fff', background: '#dc2626', borderRadius: 999, padding: '.18rem .7rem' }}>URGENTE</span>
        <span style={{ fontSize: '.76rem', color: '#475569' }}>Células em <strong style={{ color: '#b91c1c' }}>vermelho</strong> = falta informar ou anexar · <strong style={{ color: '#a16207' }}>amarelo</strong> = veio da carga, a conferir · salva ao sair da célula.</span>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: '.5rem', alignItems: 'center' }}>
          <span style={{ fontSize: '.74rem', fontWeight: 700, color: msg?.t === 'erro' ? '#b91c1c' : '#047857', maxWidth: 380 }}>{msg?.m}</span>
          <button onClick={buscar} disabled={buscando} style={{ fontSize: '.76rem', fontWeight: 800, padding: '.35rem .9rem', borderRadius: 999, border: '1px solid #16a34a', background: buscando ? '#bbf7d0' : '#16a34a', color: buscando ? '#166534' : '#fff', cursor: buscando ? 'wait' : 'pointer' }}>{buscando ? 'Buscando…' : '🔎 Buscar dados na plataforma'}</button>
          <Link href="/contratos/b2b/pendencias" style={{ fontSize: '.76rem', fontWeight: 700, color: '#b45309' }}>Painel de pendências</Link>
          <a href="/contratos/b2b/exportar" style={{ fontSize: '.76rem', fontWeight: 700, color: '#15803d' }}>⬇ Excel</a>
          <button onClick={nova} style={{ fontSize: '.76rem', fontWeight: 800, padding: '.35rem .9rem', borderRadius: 999, border: 'none', background: '#0f172a', color: '#fff', cursor: 'pointer' }}>+ Escola</button>
        </div>
      </div>
      {relatorio && (
        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '.6rem .9rem', marginBottom: '.7rem', fontSize: '.74rem', color: '#14532d', maxHeight: 260, overflow: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800 }}><span>Resultado da busca na plataforma (só campos em branco; entram em amarelo, a conferir)</span><button onClick={() => setRelatorio(null)} style={{ border: 'none', background: 'none', cursor: 'pointer', fontWeight: 800 }}>fechar ×</button></div>
          {relatorio.map(x => (
            <details key={x.escola} style={{ marginTop: 4 }}>
              <summary style={{ cursor: 'pointer' }}><strong>{x.escola}</strong>: {x.preenchidos.length} campo(s) preenchido(s) · {x.vinculo}{x.ignorados.length ? ` · ${x.ignorados.length} ignorado(s)` : ''}</summary>
              <ul style={{ margin: '.2rem 0 .3rem 1.1rem', padding: 0 }}>
                {x.preenchidos.map((p, i) => <li key={i}>{p.campo}: <strong>{p.valor}</strong> <span style={{ color: '#64748b' }}>({p.fonte})</span></li>)}
                {x.ignorados.map((p, i) => <li key={`i${i}`} style={{ color: '#b45309' }}>{p}</li>)}
              </ul>
            </details>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.4rem', alignItems: 'center', marginBottom: '.6rem' }}>
        <span style={{ fontSize: '.74rem', fontWeight: 800, color: '#b91c1c', background: '#fee2e2', border: '1px solid #fecaca', borderRadius: 8, padding: '.2rem .6rem' }}>{totalFaltas} campos obrigatórios em branco · {urgentes} escola(s) com 1ª parcela em até 21 dias</span>
        <label style={{ fontSize: '.74rem', color: '#334155', display: 'flex', gap: 4, alignItems: 'center' }}><input type="checkbox" checked={soFalta} onChange={e => setSoFalta(e.target.checked)} />só escolas com pendência</label>
        <span style={{ fontSize: '.72rem', color: '#64748b', marginLeft: '.6rem' }}>Colunas:</span>
        {GRUPOS.map(g => {
          const on = !ocultos.has(g.id)
          return <button key={g.id} onClick={() => setOcultos(s => { const n = new Set(s); on ? n.add(g.id) : n.delete(g.id); return n })}
            style={{ fontSize: '.68rem', fontWeight: 700, padding: '.12rem .55rem', borderRadius: 999, cursor: 'pointer', color: on ? '#fff' : CORES[g.id], background: on ? CORES[g.id] : '#fff', border: `1px solid ${CORES[g.id]}` }}>{NOME_CURTO[g.id] ?? g.titulo}</button>
        })}
      </div>

      <div style={{ overflow: 'auto', maxHeight: '74vh', border: '1px solid #e2e8f0', borderRadius: 10, background: '#fff' }}>
        <table style={{ borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed' }}>
          <colgroup>
            <col style={{ width: colEsc }} /><col style={{ width: 62 }} /><col style={{ width: 96 }} />
            {grupos.flatMap(g => g.campos.map(c => <col key={c.chave} style={{ width: larg(c) }} />))}
            <col style={{ width: 70 }} /><col style={{ width: 78 }} /><col style={{ width: 78 }} /><col style={{ width: 150 }} /><col style={{ width: 100 }} /><col style={{ width: 60 }} />
          </colgroup>
          <thead>
            <tr>
              <th rowSpan={2} style={{ ...th, top: 0, left: 0, zIndex: 4, fontSize: '.7rem' }}>Escola</th>
              <th rowSpan={2} style={{ ...th, top: 0, zIndex: 2 }}>Preenchido</th>
              <th rowSpan={2} style={{ ...th, top: 0, zIndex: 2 }}>1ª parcela</th>
              {grupos.map(g => <th key={g.id} colSpan={g.campos.length} style={{ ...th, top: 0, zIndex: 2, background: CORES[g.id], color: '#fff', fontSize: '.64rem', textAlign: 'center' }}>{NOME_CURTO[g.id] ?? g.titulo}</th>)}
              <th colSpan={6} style={{ ...th, top: 0, zIndex: 2, background: '#334155', color: '#fff', textAlign: 'center', fontSize: '.64rem' }}>Conferência e controle</th>
            </tr>
            <tr>
              {grupos.flatMap(g => g.campos.map(c => <th key={c.chave} style={{ ...th, top: 22, zIndex: 2 }} title={c.rotulo}>{rot(c)}{c.obrig ? <span style={{ color: '#dc2626' }}> *</span> : null}</th>))}
              {['Total kits', 'Valor do pedido', 'Pedido − contrato', 'Situação na Eskolare', 'Status', ''].map((h, i) => <th key={i} style={{ ...th, top: 22, zIndex: 2 }}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {linhas.map(r => {
              const calc = calcular(r), pct = percentualPreenchido(r), al = alertaPrazo(r), dias = diasAte(r.primeira_parcela)
              const urgente = dias != null && dias <= 21 && r.status !== 'Validado'
              return (
                <tr key={r.id}>
                  <td style={{ ...td, position: 'sticky', left: 0, zIndex: 1, padding: '2px 5px', boxShadow: '1px 0 0 #e2e8f0' }}>
                    <Link href={`/contratos/b2b/${r.id}`} title="Abrir a ficha completa" style={{ color: '#0f172a', fontWeight: 800, fontSize: '.72rem', textDecoration: 'none', whiteSpace: 'normal', lineHeight: 1.1, display: 'block' }}>{r.numero ? `${r.numero}. ` : ''}{r.escola}</Link>
                    {urgente && <span style={{ fontSize: '.56rem', fontWeight: 900, color: '#fff', background: '#dc2626', borderRadius: 4, padding: '0 4px' }}>URGENTE</span>}
                  </td>
                  <td style={{ ...td, padding: '2px 4px' }}><div style={{ display: 'flex', alignItems: 'center', gap: 3 }}><div style={{ width: 28, height: 6, background: '#f1f5f9', borderRadius: 4 }}><div style={{ width: `${pct}%`, height: 6, borderRadius: 4, background: pct === 100 ? '#16a34a' : pct >= 70 ? '#f59e0b' : '#ef4444' }} /></div><span style={{ fontSize: '.64rem' }}>{pct}%</span></div></td>
                  <td style={{ ...td, padding: '2px 4px', fontWeight: urgente ? 800 : 500, color: urgente ? '#b91c1c' : '#334155' }} title={al ?? undefined}>{fmtData(r.primeira_parcela) || <span style={{ color: '#b91c1c' }}>faltando</span>}</td>
                  {grupos.flatMap(g => g.campos.map(c => (
                    <td key={c.chave} style={td}>
                      {c.chave === 'logo_enviada'
                        ? <LogoB2B id={r.id} enviada={r.logo_enviada === true} onEnviada={() => { atualizar(r.id, { logo_enviada: true }); setMsg({ t: 'ok', m: `${r.escola}: logo anexada` }) }} />
                        : c.tipo === 'arquivo'
                        ? <CelulaContrato r={r} arqs={r.escola_id ? (arqs[r.escola_id] ?? []) : (r.contratos_diretos ?? [])} onAnexado={a => { if (r.escola_id) setArqs(m => ({ ...m, [r.escola_id!]: [a, ...(m[r.escola_id!] ?? [])] })); else atualizar(r.id, { contratos_diretos: [a, ...(r.contratos_diretos ?? [])] }); atualizar(r.id, { contrato_anexado: true }); setMsg({ t: 'ok', m: `${r.escola}: contrato anexado` }) }} />
                        : <Celula key={`${r.id}-${c.chave}-${exibir(c, r[c.chave])}`} c={c} r={r} erro={erros[`${r.id}:${c.chave}`]} salvando={!!salvando[`${r.id}:${c.chave}`]} onSalvar={(cc, v) => salvar(r, cc, v)} />}
                    </td>
                  )))}
                  <td style={{ ...td, padding: '2px 4px', textAlign: 'right' }}>{calc.totalKits || '—'}</td>
                  <td style={{ ...td, padding: '2px 4px', textAlign: 'right' }}>{calc.valorPedido > 0 ? fmtMoeda(calc.valorPedido) : '—'}</td>
                  <td style={{ ...td, padding: '2px 4px', textAlign: 'right', fontWeight: 800, background: calc.diferenca == null || calc.diferenca !== 0 ? '#fee2e2' : '#f0fdf4', color: calc.diferenca == null || calc.diferenca !== 0 ? '#b91c1c' : '#15803d' }} title={calc.diferenca == null ? 'Informe o valor do contrato' : undefined}>{calc.diferenca == null ? 'sem contrato' : fmtMoeda(calc.diferenca)}</td>
                  <td style={td}><Celula key={`${r.id}-situacao-${r.situacao}`} c={{ chave: 'situacao', rotulo: 'Situação', tipo: 'sel', opcoes: BLOCOS[0].campos[2].opcoes }} r={r} erro={erros[`${r.id}:situacao`]} salvando={!!salvando[`${r.id}:situacao`]} onSalvar={(cc, v) => salvar(r, cc, v)} /></td>
                  <td style={td}><Celula key={`${r.id}-status-${r.status}`} c={{ chave: 'status', rotulo: 'Status', tipo: 'sel', opcoes: BLOCOS[0].campos[4].opcoes }} r={r} erro={erros[`${r.id}:status`]} salvando={!!salvando[`${r.id}:status`]} onSalvar={(cc, v) => salvar(r, cc, v)} /></td>
                  <td style={{ ...td, padding: '2px 4px' }}>{(r.a_conferir ?? []).length > 0 && <button onClick={() => confirmarLinha(r)} title="Confirmar todos os campos a conferir desta escola" style={{ border: '1px solid #fde047', background: '#fefce8', color: '#854d0e', fontWeight: 800, fontSize: '.62rem', borderRadius: 6, cursor: 'pointer', padding: '1px 5px' }}>✓ {(r.a_conferir ?? []).length}</button>}</td>
                </tr>
              )
            })}
            {linhas.length === 0 && <tr><td colSpan={20} style={{ ...td, padding: 12, color: '#64748b' }}>Nenhuma escola encontrada.</td></tr>}
          </tbody>
        </table>
      </div>
      <p style={{ fontSize: '.72rem', color: '#64748b', marginTop: '.5rem' }}>Os grupos Representante legal e Outros começam ocultos para caber mais colunas na tela: clique nos botões acima para mostrar. Passe o mouse sobre uma célula para ver o motivo. Para validar uma escola e liberar o pedido, o status exige todos os obrigatórios, o contrato anexado e pedido igual ao contrato.</p>
    </section>
  )
}
