'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { criarReajusteGuiado, salvarAditivo, salvarAluno, salvarCampoReajuste, salvarExtraReajuste, salvarPagamento, salvarPreco } from '@/lib/contratos-reajustes'
import { SERIES, normalizarPreco } from '@/lib/reajustes-campos'
import type { ColunaExtra } from '@/components/contratos/ReajustesClient'

type Tipo = 'texto' | 'longo' | 'num' | 'preco' | 'data' | 'sel' | 'lista'
interface Campo { k: string; rotulo: string; tipo: Tipo; opcoes?: string[][]; lista?: string[] }
interface Etapa { titulo: string; pergunta: string; dica?: string; campos: Campo[]; todasIguais?: boolean }

const PARCELAS = ['Eskolare', '4x', '5x', '6x', '8x', '10x', '12x']
const serieCampos = (pref: string, so?: boolean): Campo[] => SERIES.filter(s => so === undefined || s.infantil === so).map(s => ({ k: `${pref}:${s.id}`, rotulo: s.longo, tipo: pref === 'aluno' ? 'num' as const : 'preco' as const }))

function montarEtapas(extras: ColunaExtra[]): Etapa[] {
  const e: Etapa[] = [
    { titulo: 'Escola', pergunta: 'Qual é o nome da escola?', dica: 'É o único dado indispensável para salvar.', campos: [{ k: 'escola', rotulo: 'Nome da escola', tipo: 'texto' }] },
    { titulo: 'Categoria e modelo', pergunta: 'A escola é nova ou veterana? Como paga?', campos: [
      { k: 'categoria', rotulo: 'Categoria', tipo: 'sel', opcoes: [['nova', 'Nova'], ['veterana', 'Veterana']] },
      { k: 'modelo', rotulo: 'Modelo contratual', tipo: 'sel', opcoes: [['Boleto', 'Boleto'], ['Eskolare', 'Eskolare']] }] },
    { titulo: 'Alunos · Infantil', pergunta: 'Quantos alunos no Infantil em 2027?', dica: 'Deixe em branco o que ainda não souber.', campos: serieCampos('aluno', true) },
    { titulo: 'Alunos · Fundamental', pergunta: 'Quantos alunos aderem ao Fundamental (1º ao 5º ano)?', dica: 'Zero ou em branco se não aderir.', campos: serieCampos('aluno', false) },
    { titulo: 'Preço · Kit completo', pergunta: 'Qual o preço do kit completo por série?', dica: 'Digite “-” se a escola não compra o kit nessa série. Use o campo abaixo para repetir um valor em todas.', todasIguais: true, campos: serieCampos('completo') },
    { titulo: 'Preço · Kit incompleto', pergunta: 'Há kit incompleto? Qual o preço por série?', dica: 'Pode pular se não houver.', todasIguais: true, campos: serieCampos('incompleto') },
    { titulo: 'Preço · Só Inglês', pergunta: 'Há kit só de Inglês? Qual o preço por série?', dica: 'Pode pular se não houver.', todasIguais: true, campos: serieCampos('ingles') },
    { titulo: 'Pagamento', pergunta: 'Como será o pagamento?', campos: [
      { k: 'pg:parcelamento', rotulo: 'Parcelamento', tipo: 'lista', lista: PARCELAS },
      { k: 'pg:primeira_parcela', rotulo: '1ª parcela', tipo: 'data' },
      { k: 'pg:vencimento', rotulo: 'Vencimento', tipo: 'texto' },
      { k: 'pg:valor_parcela', rotulo: 'Valor da parcela (R$)', tipo: 'preco' },
      { k: 'pg:valor_contrato', rotulo: 'Valor do contrato informado (R$)', tipo: 'preco' }] },
    { titulo: 'Aditivo e observações', pergunta: 'Para onde vai o aditivo? Alguma observação?', campos: [
      { k: 'ad:email', rotulo: 'E-mail para envio do aditivo', tipo: 'texto' },
      { k: 'ad:enviado', rotulo: 'Aditivo enviado?', tipo: 'sel', opcoes: [['sim', 'Sim'], ['não', 'Não']] },
      { k: 'ad:data_envio', rotulo: 'Data do envio', tipo: 'data' },
      { k: 'nu:observacoes', rotulo: 'Observações', tipo: 'longo' }] },
  ]
  if (extras.length) e.push({ titulo: 'Campos adicionais', pergunta: 'Algum dos campos adicionais da tabela?', campos: extras.map(x => ({ k: `ex:${x.id}`, rotulo: x.rotulo, tipo: x.tipo === 'numero' ? 'num' : x.tipo === 'data' ? 'data' : x.tipo === 'lista' ? 'sel' : 'texto', opcoes: x.opcoes.map(o => [o, o]) })) })
  return e
}

const campoCss: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '.55rem .7rem', fontSize: '.9rem', border: '1px solid #cbd5e1', borderRadius: 10, fontFamily: 'inherit', background: '#fff' }

export function NovaEscolaReajuste({ nomesExistentes, colunasExtras, onFechar }: { nomesExistentes: string[]; colunasExtras: ColunaExtra[]; onFechar: () => void }) {
  const router = useRouter()
  const etapas = montarEtapas(colunasExtras)
  const [i, setI] = useState(0)
  const [v, setV] = useState<Record<string, string>>({})
  const [todas, setTodas] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [fim, setFim] = useState<string[] | null>(null)
  const e = etapas[i]
  const ultima = i === etapas.length - 1
  const nome = (v.escola ?? '').trim()
  const repetida = !!nome && nomesExistentes.some(n => n.trim().toLowerCase() === nome.toLowerCase())
  const preenchidos = Object.values(v).filter(x => x.trim()).length
  const set = (k: string, val: string) => setV(a => ({ ...a, [k]: val }))

  async function salvar() {
    if (!nome) { setErro('Informe o nome da escola (etapa 1) para salvar.'); setI(0); return }
    setSalvando(true); setErro('')
    const c = await criarReajusteGuiado(nome)
    if (!c.ok || !c.id) { setSalvando(false); setErro(c.error ?? 'Não foi possível criar a escola'); return }
    const id = c.id, falhas: string[] = []
    for (const [k, val0] of Object.entries(v)) {
      const val = val0.trim(); if (k === 'escola' || !val) continue
      const [grupo, chave] = [k.split(':')[0], k.split(':').slice(1).join(':')]
      const r = grupo === 'aluno' ? await salvarAluno(id, chave, val.replace(/\D/g, ''))
        : grupo === 'completo' || grupo === 'incompleto' || grupo === 'ingles' ? await salvarPreco(id, grupo, chave, val === '-' ? '-' : normalizarPreco(val))
        : grupo === 'pg' ? await salvarPagamento(id, chave, chave === 'valor_parcela' || chave === 'valor_contrato' ? normalizarPreco(val) : val)
        : grupo === 'ad' ? await salvarAditivo(id, chave, val)
        : grupo === 'ex' ? await salvarExtraReajuste(id, chave, val)
        : await salvarCampoReajuste(id, grupo === 'nu' ? chave : k, val)
      if (!r.ok) falhas.push(`${k}: ${r.error ?? 'erro'}`)
    }
    setSalvando(false); setFim(falhas); router.refresh()
  }

  const renderCampo = (c: Campo) => {
    const val = v[c.k] ?? ''
    const lbl = <span style={{ fontSize: '.78rem', fontWeight: 700, color: '#334155' }}>{c.rotulo}</span>
    if (c.tipo === 'sel') return <label key={c.k} style={{ display: 'grid', gap: 4 }}>{lbl}<select value={val} onChange={x => set(c.k, x.target.value)} style={campoCss}><option value="">— pular —</option>{(c.opcoes ?? []).map(o => <option key={o[0]} value={o[0]}>{o[1]}</option>)}</select></label>
    if (c.tipo === 'longo') return <label key={c.k} style={{ display: 'grid', gap: 4 }}>{lbl}<textarea value={val} onChange={x => set(c.k, x.target.value)} rows={3} style={campoCss} /></label>
    const lid = c.tipo === 'lista' ? `dl-${c.k}` : undefined
    return <label key={c.k} style={{ display: 'grid', gap: 4 }}>{lbl}<input value={val} list={lid} type={c.tipo === 'data' ? 'date' : 'text'} inputMode={c.tipo === 'num' ? 'numeric' : c.tipo === 'preco' ? 'decimal' : undefined} placeholder={c.tipo === 'preco' ? 'ex.: 1044,40 ou -' : undefined} onChange={x => set(c.k, x.target.value)} onKeyDown={x => { if (x.key === 'Enter' && !ultima) setI(i + 1) }} style={campoCss} />{c.lista && <datalist id={lid}>{c.lista.map(o => <option key={o} value={o} />)}</datalist>}</label>
  }
  const btn = (bg: string, fg: string, bd?: string): React.CSSProperties => ({ border: bd ? `1px solid ${bd}` : 'none', background: bg, color: fg, borderRadius: 999, padding: '.5rem 1.2rem', fontWeight: 800, cursor: 'pointer', fontSize: '.84rem' })

  return (
    <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,.55)', zIndex: 60, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', overflow: 'auto', padding: '2.5rem 1rem' }}>
      <div style={{ background: '#fff', borderRadius: 16, maxWidth: 680, width: '100%', padding: '1.2rem 1.4rem', boxShadow: '0 20px 50px rgba(0,0,0,.35)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '.6rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 900 }}>Nova escola · Reajustes 2027</h2>
          <button onClick={onFechar} aria-label="Fechar" style={{ marginLeft: 'auto', border: 'none', background: 'none', fontSize: '1.3rem', cursor: 'pointer' }}>×</button>
        </div>

        {fim ? (
          <div style={{ display: 'grid', gap: '.7rem' }}>
            <div style={{ background: '#f0fdf4', border: '2px solid #86efac', borderRadius: 12, padding: '.8rem 1rem', color: '#14532d', fontWeight: 800 }}>✓ {nome} foi salva na tabela.{fim.length ? '' : ' Tudo que você preencheu foi gravado.'}</div>
            {fim.length > 0 && <div style={{ color: '#92400e', fontSize: '.82rem', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: '.6rem .8rem' }}>A escola foi criada, mas {fim.length} campo(s) não foram gravados. Complete-os direto na tabela:<ul style={{ margin: '.3rem 0 0 1rem' }}>{fim.map(f => <li key={f}>{f}</li>)}</ul></div>}
            <p style={{ margin: 0, fontSize: '.82rem', color: '#475569' }}>O que ficou em branco pode ser preenchido depois, clicando na célula da tabela.</p>
            <div style={{ textAlign: 'right' }}><button onClick={onFechar} style={btn('#16a34a', '#fff')}>Fechar</button></div>
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', gap: 4, marginBottom: '.5rem' }}>{etapas.map((_, n) => <div key={n} onClick={() => setI(n)} title={etapas[n].titulo} style={{ flex: 1, height: 5, borderRadius: 4, cursor: 'pointer', background: n === i ? '#0f172a' : n < i ? '#22c55e' : '#e2e8f0' }} />)}</div>
            <div style={{ fontSize: '.7rem', fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: '#94a3b8' }}>Etapa {i + 1} de {etapas.length} · {e.titulo}</div>
            <h3 style={{ margin: '.2rem 0 .3rem', fontSize: '1.15rem', fontWeight: 800 }}>{e.pergunta}</h3>
            {e.dica && <p style={{ margin: '0 0 .7rem', fontSize: '.8rem', color: '#64748b' }}>{e.dica}</p>}
            {e.todasIguais && (
              <div style={{ display: 'flex', gap: 6, marginBottom: '.7rem', alignItems: 'center' }}>
                <input value={todas} onChange={x => setTodas(x.target.value)} placeholder="Mesmo valor em todas (ex.: 1044,40)" style={{ ...campoCss, maxWidth: 260 }} />
                <button onClick={() => { if (!todas.trim()) return; setV(a => { const b = { ...a }; e.campos.forEach(c => { b[c.k] = todas }); return b }) }} style={btn('#f0fdf4', '#15803d', '#bbf7d0')}>Repetir em todas</button>
              </div>
            )}
            <div style={{ display: 'grid', gap: '.65rem', gridTemplateColumns: e.campos.length > 3 ? 'repeat(auto-fit, minmax(190px, 1fr))' : '1fr' }}>{e.campos.map(renderCampo)}</div>
            {repetida && i === 0 && <p style={{ color: '#92400e', fontSize: '.8rem', margin: '.5rem 0 0' }}>Já existe uma linha com esse nome na tabela. Confira antes de salvar para não duplicar.</p>}
            {erro && <p style={{ color: '#991b1b', fontSize: '.82rem', margin: '.6rem 0 0' }}>{erro}</p>}
            <div style={{ display: 'flex', gap: 8, marginTop: '1.1rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <button onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0} style={{ ...btn('#fff', '#334155', '#cbd5e1'), opacity: i === 0 ? .4 : 1 }}>← Voltar</button>
              {!ultima && i > 0 && <button onClick={() => setI(i + 1)} style={btn('#fff', '#64748b', '#e2e8f0')}>Pular</button>}
              <span style={{ marginLeft: 'auto', fontSize: '.74rem', color: '#94a3b8' }}>{preenchidos} campo(s) preenchido(s)</span>
              {!ultima && <button onClick={() => setI(i + 1)} style={btn('#0f172a', '#fff')}>Próxima →</button>}
              <button onClick={salvar} disabled={salvando || !nome} style={{ ...btn(nome ? '#16a34a' : '#cbd5e1', '#fff'), }}>{salvando ? 'Salvando…' : ultima ? 'Salvar escola' : 'Salvar assim mesmo'}</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
