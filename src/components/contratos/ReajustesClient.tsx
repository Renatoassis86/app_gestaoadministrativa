'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { NovaEscolaReajuste } from '@/components/contratos/NovaEscolaReajuste'
import { adicionarColunaReajuste, editarColunaReajuste, removerColunaReajuste, removerReajuste, salvarAditivo, salvarAluno, salvarCampoReajuste, salvarExtraReajuste, salvarPagamento, salvarPreco, salvarPrecosLote } from '@/lib/contratos-reajustes'
import { filtrarBusca } from '@/lib/busca-inteligente'
import {
  SERIES, TIPOS_KIT, alunos, fmtBRL, normalizarPreco, pendencias, precoTexto, preco, totalAlunos, valorEstimado, ROTULO_SECAO,
  type LinhaReajuste, type Secao, type Serie, type TipoKit,
} from '@/lib/reajustes-campos'

export type { LinhaReajuste } from '@/lib/reajustes-campos'
export interface ColunaExtra { id: string; rotulo: string; tipo: 'texto' | 'numero' | 'data' | 'lista'; opcoes: string[]; ordem: number }

const CATEGORIAS = [['nova', 'Nova'], ['veterana', 'Veterana']]
const MODELOS = ['Boleto', 'Eskolare']
const PARCELAS = ['Eskolare', '4x', '5x', '6x', '8x', '10x', '12x']
const ADITIVO = ['sim', 'não']

// Uma coluna da tabela. `destino` diz em qual tabela do banco o valor é gravado; `get` é o valor mostrado.
type Destino = 'nucleo' | 'aluno' | 'preco' | 'pagto' | 'aditivo' | 'extra'
interface Col {
  campo: string; rotulo: string; w: number; destino: Destino; tipo?: 'num' | 'sel' | 'lista' | 'texto' | 'data' | 'preco'
  opcoes?: string[][]; lista?: string[]; extra?: ColunaExtra; tipoKit?: TipoKit; serie?: Serie
  get: (l: LinhaReajuste) => string; somar?: (l: LinhaReajuste) => number
}
interface Grupo { titulo: string; cor: string; cols: Col[] }

const valorDe = (l: LinhaReajuste, c: Col): string => c.get(l)
const txt = (v: unknown) => (v == null ? '' : String(v))
const reais = (n: number | null) => (n == null ? '' : fmtBRL(n))
function colDeExtra(x: ColunaExtra): Col {
  const base = { campo: x.id, rotulo: x.rotulo, w: 150, extra: x, destino: 'extra' as const, get: (l: LinhaReajuste) => txt(l.extras?.[x.id]) }
  if (x.tipo === 'lista') return { ...base, tipo: 'sel', opcoes: x.opcoes.map(o => [o, o]) }
  if (x.tipo === 'numero') return { ...base, tipo: 'num', w: 110 }
  if (x.tipo === 'data') return { ...base, tipo: 'data', w: 140 }
  return { ...base, w: 180 }
}

const colAluno = (s: typeof SERIES[number]): Col => ({
  campo: s.id, rotulo: s.curto, w: 78, tipo: 'num', destino: 'aluno', serie: s.id,
  get: l => txt(alunos(l, s.id)), somar: l => alunos(l, s.id) ?? 0,
})
const colPreco = (t: TipoKit, s: typeof SERIES[number]): Col => ({
  campo: `${t}_${s.id}`, rotulo: s.curto, w: 116, tipo: 'preco', destino: 'preco', tipoKit: t, serie: s.id,
  get: l => precoTexto(l, t, s.id),
})

const nuc = (campo: 'escola' | 'categoria' | 'modelo' | 'observacoes') => (l: LinhaReajuste) => txt(l[campo])
const GRUPO_ESCOLA: Grupo = { titulo: 'Escola', cor: '#15803d', cols: [
  { campo: 'escola', rotulo: 'Escola', w: 260, destino: 'nucleo', get: nuc('escola') },
  { campo: 'categoria', rotulo: 'Categoria', w: 120, destino: 'nucleo', tipo: 'sel', opcoes: CATEGORIAS, get: nuc('categoria') },
  { campo: 'modelo', rotulo: 'Modelo contratual', w: 140, destino: 'nucleo', tipo: 'sel', opcoes: MODELOS.map(m => [m, m]), get: nuc('modelo') },
] }
const GRUPO_ALUNOS: Grupo[] = [
  { titulo: 'Educação Infantil', cor: '#0f766e', cols: SERIES.filter(s => s.infantil).map(colAluno) },
  { titulo: 'Ensino Fundamental (adesão)', cor: '#166534', cols: SERIES.filter(s => !s.infantil).map(colAluno) },
]
const GRUPO_PAGTO: Grupo = { titulo: 'Pagamento', cor: '#0f172a', cols: [
  { campo: 'parcelamento', rotulo: 'Parcelamento', w: 120, destino: 'pagto', tipo: 'lista', lista: PARCELAS, get: l => txt(l.pagamento.parcelamento) },
  { campo: 'primeira_parcela', rotulo: '1ª parcela', w: 140, destino: 'pagto', tipo: 'data', get: l => txt(l.pagamento.primeira_parcela) },
  { campo: 'vencimento', rotulo: 'Vencimento', w: 120, destino: 'pagto', get: l => txt(l.pagamento.vencimento) },
  { campo: 'valor_parcela', rotulo: 'Valor da parcela', w: 130, destino: 'pagto', tipo: 'preco', get: l => reais(l.pagamento.valor_parcela) },
  { campo: 'valor_contrato', rotulo: 'Valor do contrato (informado)', w: 170, destino: 'pagto', tipo: 'preco', get: l => reais(l.pagamento.valor_contrato) },
] }
const GRUPO_ADITIVO: Grupo = { titulo: 'Aditivo e observações', cor: '#0f172a', cols: [
  { campo: 'email', rotulo: 'E-mail para envio do aditivo', w: 300, destino: 'aditivo', get: l => txt(l.aditivo.email) },
  { campo: 'enviado', rotulo: 'Aditivo enviado?', w: 130, destino: 'aditivo', tipo: 'sel', opcoes: ADITIVO.map(a => [a, a]), get: l => l.aditivo.enviado == null ? '' : l.aditivo.enviado ? 'sim' : 'não' },
  { campo: 'data_envio', rotulo: 'Data do envio', w: 140, destino: 'aditivo', tipo: 'data', get: l => txt(l.aditivo.data_envio) },
  { campo: 'observacoes', rotulo: 'Observações', w: 300, destino: 'nucleo', tipo: 'texto', get: nuc('observacoes') },
] }

const base: React.CSSProperties = { width: '100%', padding: '.4rem .5rem', fontSize: '.8rem', border: '1px solid transparent', borderRadius: 6, background: 'transparent', color: '#0f172a', fontFamily: 'inherit', minWidth: 0 }

function Celula({ linha, col, onSalvar }: { linha: LinhaReajuste; col: Col; onSalvar: (c: Col, v: string) => void }) {
  const atual = valorDe(linha, col)
  const [v, setV] = useState(atual)
  const sair = () => { if (v !== atual) onSalvar(col, v) }
  const foco = (e: React.FocusEvent<HTMLElement>) => { e.currentTarget.style.border = '1px solid #22c55e'; e.currentTarget.style.background = '#fff' }
  const desfoco = (e: React.FocusEvent<HTMLElement>) => { e.currentTarget.style.border = '1px solid transparent'; e.currentTarget.style.background = 'transparent' }

  if (col.tipo === 'sel') {
    const ops = col.opcoes ?? []
    const extra = v && !ops.some(o => o[0] === v) ? [[v, v]] : []
    return (
      <select value={v} style={base} onChange={e => { setV(e.target.value); onSalvar(col, e.target.value) }}>
        <option value="">—</option>
        {[...ops, ...extra].map(o => <option key={o[0]} value={o[0]}>{o[1]}</option>)}
      </select>
    )
  }
  if (col.tipo === 'texto') {
    return <textarea value={v} rows={Math.max(1, Math.ceil(v.length / 34))} style={{ ...base, resize: 'vertical', lineHeight: 1.3 }}
      onChange={e => setV(e.target.value)} onFocus={foco} onBlur={e => { desfoco(e); sair() }} />
  }
  const listId = col.tipo === 'lista' ? `dl-${col.campo}` : undefined
  return (
    <>
      <input value={v} list={listId} type={col.tipo === 'data' ? 'date' : 'text'} inputMode={col.tipo === 'num' ? 'numeric' : col.tipo === 'preco' ? 'decimal' : undefined}
        placeholder={col.tipo === 'preco' ? '—' : undefined}
        style={{ ...base, textAlign: col.tipo === 'num' ? 'center' : 'left' }}
        onChange={e => setV(e.target.value)} onFocus={foco} onBlur={e => { desfoco(e); sair() }} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
      {col.lista && <datalist id={listId}>{col.lista.map(o => <option key={o} value={o} />)}</datalist>}
    </>
  )
}

const TIPOS_COLUNA: [ColunaExtra['tipo'], string][] = [['texto', 'Texto'], ['numero', 'Número'], ['data', 'Data'], ['lista', 'Lista suspensa']]
const btn: React.CSSProperties = { padding: '.45rem 1rem', borderRadius: 9999, border: 'none', background: '#16a34a', color: '#fff', fontWeight: 700, fontSize: '.8rem', cursor: 'pointer' }
const btnSec: React.CSSProperties = { ...btn, background: '#fff', color: '#15803d', border: '1px solid #bbf7d0' }
const inp: React.CSSProperties = { ...base, border: '1px solid #cbd5e1', background: '#fff' }
const th: React.CSSProperties = { padding: '.5rem', fontSize: '.72rem', fontWeight: 700, color: '#334155', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', verticalAlign: 'bottom' }
const rod: React.CSSProperties = { background: '#f1f5f9', borderTop: '2px solid #cbd5e1' }
const mini: React.CSSProperties = { border: 'none', background: 'transparent', cursor: 'pointer', fontSize: '.72rem', padding: '0 .2rem', fontWeight: 800 }

type Aba = 'geral' | 'escola' | 'alunos' | 'precos' | 'pagamento' | 'aditivo' | 'extras'
const ABAS: { id: Aba; rotulo: string; secao?: Secao }[] = [
  { id: 'geral', rotulo: 'Visão geral' },
  { id: 'escola', rotulo: '1. Escolas', secao: 'escola' },
  { id: 'alunos', rotulo: '2. Alunos por série', secao: 'alunos' },
  { id: 'precos', rotulo: '3. Preços por kit', secao: 'precos' },
  { id: 'pagamento', rotulo: '4. Pagamento', secao: 'pagamento' },
  { id: 'aditivo', rotulo: '5. Aditivo', secao: 'aditivo' },
  { id: 'extras', rotulo: 'Campos adicionais' },
]

export function ReajustesClient({ linhas, colunasExtras = [] }: { linhas: LinhaReajuste[]; colunasExtras?: ColunaExtra[] }) {
  const router = useRouter()
  const [pendente, start] = useTransition()
  const [estado, setEstado] = useState<{ tipo: 'ok' | 'erro'; msg: string } | null>(null)
  const [aba, setAba] = useState<Aba>('geral')
  const [filtro, setFiltro] = useState('')
  const [cat, setCat] = useState('')
  const [modelo, setModelo] = useState('')
  const [tipoKit, setTipoKit] = useState<TipoKit>('completo')
  const [novaCol, setNovaCol] = useState<{ rotulo: string; tipo: ColunaExtra['tipo']; opcoes: string } | null>(null)
  const [guiada, setGuiada] = useState(false)
  const [lote, setLote] = useState<{ serie: string; valor: string }>({ serie: 'todas', valor: '' })

  // Equipe editando junto: busca as alterações dos colegas a cada 15 s, sem atrapalhar quem está digitando ou salvando.
  useEffect(() => {
    const t = setInterval(() => {
      const el = document.activeElement
      const digitando = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement
      if (!pendente && !digitando && document.visibilityState === 'visible') router.refresh()
    }, 15000)
    return () => clearInterval(t)
  }, [pendente, router])

  const visiveis = useMemo(() => filtrarBusca(linhas.filter(l =>
    (!cat || l.categoria === cat) && (!modelo || l.modelo === modelo)), filtro, l => l.escola), [linhas, filtro, cat, modelo])

  // quantas escolas já têm cada parte preenchida
  const faltas = useMemo(() => {
    const f: Record<Secao, number> = { escola: 0, alunos: 0, precos: 0, pagamento: 0, aditivo: 0 }
    for (const l of linhas) for (const s of pendencias(l)) f[s]++
    return f
  }, [linhas])

  function exec(fn: () => Promise<{ ok: boolean; error?: string }>, aoOk?: () => void) {
    start(async () => {
      const r = await fn()
      if (!r.ok) setEstado({ tipo: 'erro', msg: r.error ?? 'Erro' })
      else { setEstado({ tipo: 'ok', msg: 'Salvo' }); aoOk?.() }
      router.refresh()
    })
  }
  const salvar = (l: LinhaReajuste, col: Col, valor: string) => {
    switch (col.destino) {
      case 'aluno': return exec(() => salvarAluno(l.id, col.serie!, valor.replace(/\D/g, '')))
      case 'preco': return exec(() => salvarPreco(l.id, col.tipoKit!, col.serie!, valor))
      case 'pagto': return exec(() => salvarPagamento(l.id, col.campo, col.tipo === 'preco' ? normalizarPreco(valor) : valor))
      case 'aditivo': return exec(() => salvarAditivo(l.id, col.campo, valor))
      case 'extra': return exec(() => salvarExtraReajuste(l.id, col.campo, valor))
      default: return exec(() => salvarCampoReajuste(l.id, col.campo, valor))
    }
  }
  function remover(l: LinhaReajuste) {
    if (!confirm(`Remover "${l.escola}" da tabela de reajustes?`)) return
    exec(() => removerReajuste(l.id))
  }
  function criarColuna() {
    if (!novaCol) return
    exec(() => adicionarColunaReajuste(novaCol.rotulo, novaCol.tipo, novaCol.opcoes.split(',')), () => setNovaCol(null))
  }
  function editarColuna(x: ColunaExtra) {
    const nome = prompt('Nome da coluna:', x.rotulo)
    if (nome === null) return
    let ops: string[] | null = null
    if (x.tipo === 'lista') {
      const o = prompt('Itens da lista suspensa (separe por vírgula):', x.opcoes.join(', '))
      if (o === null) return
      ops = o.split(',')
    }
    exec(() => editarColunaReajuste(x.id, nome, ops))
  }
  function removerColuna(x: ColunaExtra) {
    if (!confirm(`Remover a coluna "${x.rotulo}"? Os valores digitados nela deixam de aparecer.`)) return
    exec(() => removerColunaReajuste(x.id))
  }
  function aplicarLote() {
    const valor = normalizarPreco(lote.valor)
    if (!valor) { setEstado({ tipo: 'erro', msg: 'Informe o valor a aplicar' }); return }
    const series = lote.serie === 'todas' ? SERIES : SERIES.filter(s => s.id === lote.serie)
    const rotuloTipo = TIPOS_KIT.find(t => t.id === tipoKit)!.rotulo
    const alvo = series.length === 1 ? series[0].longo : 'todas as séries'
    if (!confirm(`Aplicar ${valor} ao ${rotuloTipo} (${alvo}) em ${visiveis.length} escola(s) da lista atual? Valores já preenchidos serão substituídos.`)) return
    exec(() => salvarPrecosLote(visiveis.map(l => l.id), tipoKit, series.map(s => s.id), valor), () => setLote({ ...lote, valor: '' }))
  }

  const grupos: Grupo[] = aba === 'escola' ? [GRUPO_ESCOLA]
    : aba === 'alunos' ? GRUPO_ALUNOS
    : aba === 'precos' ? [{ titulo: `Preço do ${TIPOS_KIT.find(t => t.id === tipoKit)!.rotulo.toLowerCase()} por série`, cor: '#0f172a', cols: SERIES.map(s => colPreco(tipoKit, s)) }]
    : aba === 'pagamento' ? [GRUPO_PAGTO]
    : aba === 'aditivo' ? [GRUPO_ADITIVO]
    : aba === 'extras' ? (colunasExtras.length ? [{ titulo: 'Campos adicionais', cor: '#166534', cols: colunasExtras.map(colDeExtra) }] : [])
    : []
  const colunas = grupos.flatMap(g => g.cols)
  const nomeCol: Col = { campo: 'escola', rotulo: 'Escola', w: 260, destino: 'nucleo', get: l => l.escola }
  const editaNome = aba === 'escola'
  const primeira = editaNome ? null : nomeCol
  const colunasTab = primeira ? [primeira, ...colunas] : colunas
  const comSoma = colunas.some(c => c.somar)

  return (
    <section>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.75rem', alignItems: 'center', marginBottom: '.7rem' }}>
        <div>
          <h2 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>Reajustes 2027 e novas adesões</h2>
          <p style={{ fontSize: '.78rem', color: '#64748b', margin: '.15rem 0 0' }}>Preencha por partes. Tudo o que for digitado nas partes 1 a 5 já aparece na Visão geral.</p>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: '.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <input value={filtro} onChange={e => setFiltro(e.target.value)} placeholder="Buscar escola…" style={{ ...inp, width: 180 }} />
          <select value={cat} onChange={e => setCat(e.target.value)} style={{ ...inp, width: 150 }}>
            <option value="">Todas as categorias</option>
            {CATEGORIAS.map(c => <option key={c[0]} value={c[0]}>{c[1]}</option>)}
          </select>
          <select value={modelo} onChange={e => setModelo(e.target.value)} style={{ ...inp, width: 130 }}>
            <option value="">Todos os modelos</option>
            {MODELOS.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
          <button onClick={() => setGuiada(true)} style={btn}>+ Nova escola</button>
          <span style={{ fontSize: '.76rem', fontWeight: 700, minWidth: 64, color: estado?.tipo === 'erro' ? '#b91c1c' : '#047857' }}>{pendente ? 'Salvando…' : estado?.tipo === 'ok' ? estado.msg : ''}</span>
        </div>
      </div>
      {estado?.tipo === 'erro' && <p style={{ color: '#991b1b', fontSize: '.82rem' }}>{estado.msg}</p>}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.4rem', marginBottom: '.9rem' }}>
        {ABAS.map(a => {
          const ativa = a.id === aba
          const f = a.secao ? faltas[a.secao] : 0
          return (
            <button key={a.id} onClick={() => setAba(a.id)} style={{ padding: '.45rem .9rem', borderRadius: 9999, fontSize: '.8rem', fontWeight: 700, cursor: 'pointer',
              border: `1px solid ${ativa ? '#15803d' : '#e2e8f0'}`, background: ativa ? '#15803d' : '#fff', color: ativa ? '#fff' : '#334155' }}>
              {a.rotulo}
              {a.secao && <span style={{ marginLeft: 6, fontSize: '.68rem', fontWeight: 800, padding: '.05rem .4rem', borderRadius: 9999,
                background: f ? (ativa ? '#fef3c7' : '#fffbeb') : (ativa ? '#dcfce7' : '#f0fdf4'), color: f ? '#92400e' : '#15803d' }}>{f ? `${f} faltam` : '✓'}</span>}
            </button>
          )
        })}
      </div>

      {aba === 'geral' && <VisaoGeral linhas={linhas} visiveis={visiveis} faltas={faltas} irPara={setAba} onSalvar={salvar} />}

      {aba !== 'geral' && (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.6rem', alignItems: 'center', marginBottom: '.8rem' }}>
            {aba === 'extras' && <button onClick={() => setNovaCol(novaCol ? null : { rotulo: '', tipo: 'texto', opcoes: '' })} style={btnSec}>+ Coluna</button>}
            {aba === 'precos' && (
              <>
                <div style={{ display: 'flex', gap: '.3rem' }}>
                  {TIPOS_KIT.map(t => (
                    <button key={t.id} onClick={() => setTipoKit(t.id)} style={{ ...(tipoKit === t.id ? btn : btnSec), padding: '.4rem .85rem' }}>{t.rotulo}</button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '.4rem', alignItems: 'center', flexWrap: 'wrap', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 12, padding: '.4rem .7rem' }}>
                  <strong style={{ fontSize: '.76rem', color: '#15803d' }}>Preencher em lote</strong>
                  <select value={lote.serie} onChange={e => setLote({ ...lote, serie: e.target.value })} style={{ ...inp, width: 130 }}>
                    <option value="todas">Todas as séries</option>
                    {SERIES.map(s => <option key={s.id} value={s.id}>{s.longo}</option>)}
                  </select>
                  <input value={lote.valor} onChange={e => setLote({ ...lote, valor: e.target.value })} placeholder="Ex.: 1044,40 ou -" style={{ ...inp, width: 110 }} />
                  <button onClick={aplicarLote} disabled={pendente} style={btn}>Aplicar às {visiveis.length} escolas da lista</button>
                </div>
              </>
            )}
            {aba === 'precos' && <span style={{ fontSize: '.74rem', color: '#64748b' }}>Digite “-” se a escola não compra aquele kit nessa série; célula vazia = ainda não preenchido.</span>}
          </div>

          {aba === 'extras' && novaCol && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.5rem', alignItems: 'center', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 12, padding: '.7rem .9rem', marginBottom: '.9rem' }}>
              <strong style={{ fontSize: '.8rem', color: '#15803d' }}>Nova coluna</strong>
              <input autoFocus value={novaCol.rotulo} onChange={e => setNovaCol({ ...novaCol, rotulo: e.target.value })} placeholder="Nome da coluna" style={{ ...inp, width: 220 }} />
              <select value={novaCol.tipo} onChange={e => setNovaCol({ ...novaCol, tipo: e.target.value as ColunaExtra['tipo'] })} style={{ ...inp, width: 150 }}>
                {TIPOS_COLUNA.map(t => <option key={t[0]} value={t[0]}>{t[1]}</option>)}
              </select>
              {novaCol.tipo === 'lista' && <input value={novaCol.opcoes} onChange={e => setNovaCol({ ...novaCol, opcoes: e.target.value })} placeholder="Itens separados por vírgula" style={{ ...inp, width: 260 }} />}
              <button onClick={criarColuna} disabled={pendente || !novaCol.rotulo.trim()} style={btn}>Criar coluna</button>
              <button onClick={() => setNovaCol(null)} style={btnSec}>Cancelar</button>
            </div>
          )}

          {aba === 'extras' && colunas.length === 0 ? (
            <p style={{ fontSize: '.84rem', color: '#64748b' }}>Nenhum campo adicional ainda. Use “+ Coluna” para criar.</p>
          ) : (
            <div style={{ overflow: 'auto', maxHeight: '70vh', border: '1px solid #e2e8f0', borderRadius: 12, background: '#fff' }}>
              <table style={{ borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed', width: 'max-content' }}>
                <colgroup>{colunasTab.map(c => <col key={c.campo} style={{ width: c.w }} />)}{editaNome && <col style={{ width: 76 }} />}</colgroup>
                <thead style={{ position: 'sticky', top: 0, zIndex: 3 }}>
                  <tr>
                    {primeira && <th style={{ background: '#15803d', borderLeft: '2px solid #fff', position: 'sticky', left: 0, zIndex: 4 }} />}
                    {grupos.map(g => (
                      <th key={g.titulo} colSpan={g.cols.length} style={{ padding: '.4rem .6rem', fontSize: '.7rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.05em', color: '#fff', background: g.cor, textAlign: 'left', borderLeft: '2px solid #fff' }}>{g.titulo}</th>
                    ))}
                    {editaNome && <th style={{ background: '#64748b' }} />}
                  </tr>
                  <tr>
                    {colunasTab.map((c, i) => (
                      <th key={c.campo} style={{ ...th, ...(i === 0 ? { position: 'sticky', left: 0, zIndex: 4 } : {}), textAlign: c.tipo === 'num' ? 'center' : 'left' }}>
                        {c.rotulo}
                        {c.extra && (
                          <span style={{ whiteSpace: 'nowrap' }}>
                            <button title="Renomear / editar lista" onClick={() => editarColuna(c.extra!)} style={{ ...mini, color: '#15803d' }}>✎</button>
                            <button title="Remover coluna" onClick={() => removerColuna(c.extra!)} style={{ ...mini, color: '#b91c1c' }}>×</button>
                          </span>
                        )}
                      </th>
                    ))}
                    {editaNome && <th style={th} />}
                  </tr>
                </thead>
                <tbody>
                  {visiveis.map((l, ri) => {
                    const fundo = ri % 2 ? '#fcfdff' : '#fff'
                    return (
                      <tr key={l.id} style={{ background: fundo }}>
                        {colunasTab.map((c, i) => (
                          <td key={c.campo} style={{ padding: '.15rem .2rem', borderBottom: '1px solid #eef2f7', verticalAlign: 'top',
                            ...(i === 0 ? { position: 'sticky', left: 0, zIndex: 1, background: fundo, fontWeight: 700, borderRight: '1px solid #e2e8f0' } : {}) }}>
                            {c === primeira
                              ? <div style={{ padding: '.4rem .5rem', fontSize: '.8rem' }}>{l.escola}</div>
                              : <Celula key={`${l.id}-${c.campo}-${valorDe(l, c)}`} linha={l} col={c} onSalvar={(col, v) => salvar(l, col, v)} />}
                          </td>
                        ))}
                        {editaNome && (
                          <td style={{ borderBottom: '1px solid #eef2f7', textAlign: 'center', verticalAlign: 'top', padding: '.4rem .2rem' }}>
                            <button onClick={() => remover(l)} disabled={pendente} style={{ border: 'none', background: 'transparent', color: '#b91c1c', cursor: 'pointer', fontSize: '.74rem', fontWeight: 700 }}>Remover</button>
                          </td>
                        )}
                      </tr>
                    )
                  })}
                  {visiveis.length === 0 && <tr><td colSpan={colunasTab.length + 1} style={{ padding: '1rem', fontSize: '.84rem', color: '#64748b' }}>Nenhuma escola encontrada.</td></tr>}
                </tbody>
                {comSoma && (
                  <tfoot style={{ position: 'sticky', bottom: 0, zIndex: 3 }}>
                    <tr>
                      <td style={{ ...rod, padding: '.5rem .6rem', fontSize: '.78rem', fontWeight: 800, position: 'sticky', left: 0 }}>{visiveis.length} escolas</td>
                      {colunas.map(c => <td key={c.campo} style={{ ...rod, textAlign: 'center', fontSize: '.8rem', fontWeight: 800 }}>{c.somar ? visiveis.reduce((s, l) => s + c.somar!(l), 0) : ''}</td>)}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </>
      )}
      {guiada && <NovaEscolaReajuste nomesExistentes={linhas.map(l => l.escola)} colunasExtras={colunasExtras} onFechar={() => setGuiada(false)} />}
      <p style={{ fontSize: '.74rem', color: '#64748b', marginTop: '.6rem' }}>Legenda: “-” = não adere àquele ano / não compra aquele kit · “Eskolare” = pagamento pela loja virtual · ** = parcelamento ou vencimento renegociado em 2026 para 2027.</p>
    </section>
  )
}

// ───────────────────────────── Visão geral: painel enxuto + planilha geral (só leitura)
const card: React.CSSProperties = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '.9rem 1.1rem', minWidth: 0 }
const rotuloCard: React.CSSProperties = { fontSize: '.64rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.06em', color: '#94a3b8' }
const numCard: React.CSSProperties = { fontSize: '1.5rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }
const sub: React.CSSProperties = { fontSize: '.74rem', color: '#64748b' }

function VisaoGeral({ linhas, visiveis, faltas, irPara, onSalvar }: { linhas: LinhaReajuste[]; visiveis: LinhaReajuste[]; faltas: Record<Secao, number>; irPara: (a: Aba) => void; onSalvar: (l: LinhaReajuste, c: Col, v: string) => void }) {
  const dados = useMemo(() => {
    const porSerie = SERIES.map(s => ({ s, q: visiveis.reduce((t, l) => t + (alunos(l, s.id) ?? 0), 0) }))
    const maxQ = Math.max(1, ...porSerie.map(p => p.q))
    const inf = visiveis.reduce((t, l) => t + totalAlunos(l, 'inf'), 0)
    const fund = visiveis.reduce((t, l) => t + totalAlunos(l, 'fund'), 0)
    const est = visiveis.map(l => ({ l, ...valorEstimado(l) }))
    const receita = est.reduce((t, e) => t + e.total, 0)
    const porModelo = ['Boleto', 'Eskolare'].map(m => ({ m, n: visiveis.filter(l => l.modelo === m).length, v: est.filter(e => e.l.modelo === m).reduce((t, e) => t + e.total, 0) }))
    const nov = visiveis.filter(l => l.categoria === 'nova').length
    const vet = visiveis.filter(l => l.categoria === 'veterana').length
    const bol = visiveis.filter(l => l.modelo !== 'Eskolare')
    const adEnv = bol.filter(l => l.aditivo.enviado === true).length
    return { porSerie, maxQ, inf, fund, est, receita, porModelo, nov, vet, bol: bol.length, adEnv }
  }, [visiveis])
  const totalEscolas = linhas.length
  const ed = (l: LinhaReajuste, c: Col) => <Celula key={`${l.id}-${c.campo}-${valorDe(l, c)}`} linha={l} col={c} onSalvar={(col, v) => onSalvar(l, col, v)} />

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '.8rem' }}>
        <div style={card}><div style={rotuloCard}>Escolas</div><div style={numCard}>{visiveis.length}</div><div style={sub}>{dados.vet} veteranas · {dados.nov} novas{visiveis.length !== totalEscolas ? ` (de ${totalEscolas})` : ''}</div></div>
        <div style={card}><div style={rotuloCard}>Alunos / kits 2027</div><div style={numCard}>{(dados.inf + dados.fund).toLocaleString('pt-BR')}</div><div style={sub}>Infantil {dados.inf.toLocaleString('pt-BR')} · Fundamental {dados.fund.toLocaleString('pt-BR')}</div></div>
        <div style={card}><div style={rotuloCard}>Receita estimada (kit completo)</div><div style={numCard}>{fmtBRL(dados.receita)}</div><div style={sub}>{dados.porModelo.map(p => `${p.m}: ${fmtBRL(p.v)}`).join(' · ')}</div></div>
        <div style={card}><div style={rotuloCard}>Aditivos (boleto)</div><div style={numCard}>{dados.adEnv}/{dados.bol}</div><div style={sub}>enviados · {dados.bol - dados.adEnv} pendentes</div></div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '.8rem' }}>
        <div style={card}>
          <div style={{ ...rotuloCard, marginBottom: '.5rem' }}>Alunos por série</div>
          {dados.porSerie.map(p => (
            <div key={p.s.id} style={{ display: 'grid', gridTemplateColumns: '54px 1fr 48px', gap: '.5rem', alignItems: 'center', marginBottom: 4, fontSize: '.78rem' }}>
              <span style={{ color: '#475569' }}>{p.s.curto}</span>
              <div style={{ background: '#f1f5f9', borderRadius: 6, height: 12 }}><div style={{ width: `${(p.q / dados.maxQ) * 100}%`, height: 12, borderRadius: 6, background: p.s.infantil ? '#0f766e' : '#16a34a' }} /></div>
              <strong style={{ textAlign: 'right', color: '#0f172a' }}>{p.q}</strong>
            </div>
          ))}
        </div>
        <div style={card}>
          <div style={{ ...rotuloCard, marginBottom: '.5rem' }}>Andamento do preenchimento</div>
          {(Object.keys(ROTULO_SECAO) as Secao[]).map((sec, i) => {
            const ok = totalEscolasOk(linhas, sec)
            const pct = linhas.length ? Math.round((ok / linhas.length) * 100) : 0
            const aba: Aba = (['escola', 'alunos', 'precos', 'pagamento', 'aditivo'] as Aba[])[i]
            return (
              <button key={sec} onClick={() => irPara(aba)} style={{ display: 'grid', gridTemplateColumns: '90px 1fr 70px', gap: '.5rem', alignItems: 'center', width: '100%', marginBottom: 6, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer', fontSize: '.78rem', textAlign: 'left' }}>
                <span style={{ color: '#475569' }}>{ROTULO_SECAO[sec]}</span>
                <div style={{ background: '#f1f5f9', borderRadius: 6, height: 12 }}><div style={{ width: `${pct}%`, height: 12, borderRadius: 6, background: pct === 100 ? '#16a34a' : '#f59e0b' }} /></div>
                <span style={{ textAlign: 'right', color: faltas[sec] ? '#92400e' : '#15803d', fontWeight: 700 }}>{ok}/{linhas.length}</span>
              </button>
            )
          })}
          <div style={{ ...sub, marginTop: '.4rem' }}>Clique em uma parte para preencher.</div>
        </div>
      </div>

      <div style={{ overflow: 'auto', maxHeight: '60vh', border: '1px solid #e2e8f0', borderRadius: 12, background: '#fff' }}>
        <table style={{ borderCollapse: 'separate', borderSpacing: 0, width: 'max-content', minWidth: '100%', fontSize: '.8rem' }}>
          <thead style={{ position: 'sticky', top: 0, zIndex: 3 }}>
            <tr>
              {['Escola', 'Categoria', 'Modelo', 'Alunos Inf.', 'Alunos Fund.', 'Total', 'Kit completo Infantil', 'Kit completo Fund.', 'Valor estimado', 'Parcelas', '1ª parcela', 'Aditivo', 'Falta preencher'].map((h, i) => (
                <th key={h} style={{ ...th, ...(i === 0 ? { position: 'sticky', left: 0, zIndex: 4 } : {}), textAlign: i >= 3 && i <= 8 ? 'right' : 'left', whiteSpace: 'nowrap' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {dados.est.map(({ l, total, semPreco }, ri) => {
              const fundo = ri % 2 ? '#fcfdff' : '#fff'
              const pend = pendencias(l)
              const pInf = preco(l, 'completo', 'inf2') ?? preco(l, 'completo', 'inf3') ?? preco(l, 'completo', 'inf4') ?? preco(l, 'completo', 'inf5')
              const fundP = SERIES.filter(s => !s.infantil).map(s => preco(l, 'completo', s.id)).filter((x): x is number => x != null)
              const pFund = fundP.length ? (Math.min(...fundP) === Math.max(...fundP) ? fmtBRL(fundP[0]) : `${fmtBRL(Math.min(...fundP))} – ${fmtBRL(Math.max(...fundP))}`) : '—'
              const td: React.CSSProperties = { padding: '.4rem .5rem', borderBottom: '1px solid #eef2f7', background: fundo, whiteSpace: 'nowrap' }
              const dir: React.CSSProperties = { ...td, textAlign: 'right' }
              return (
                <tr key={l.id}>
                  <td style={{ ...td, position: 'sticky', left: 0, zIndex: 1, fontWeight: 700, borderRight: '1px solid #e2e8f0', minWidth: 240, whiteSpace: 'normal' }}>{ed(l, GRUPO_ESCOLA.cols[0])}</td>
                  <td style={{ ...td, minWidth: 120 }}>{ed(l, GRUPO_ESCOLA.cols[1])}</td>
                  <td style={{ ...td, minWidth: 130 }}>{ed(l, GRUPO_ESCOLA.cols[2])}</td>
                  <td style={dir}>{totalAlunos(l, 'inf') || '—'}</td>
                  <td style={dir}>{totalAlunos(l, 'fund') || '—'}</td>
                  <td style={{ ...dir, fontWeight: 800 }}>{totalAlunos(l) || '—'}</td>
                  <td style={dir}>{pInf != null ? fmtBRL(pInf) : '—'}</td>
                  <td style={dir}>{pFund}</td>
                  <td style={{ ...dir, fontWeight: 700 }} title={semPreco.length ? `Sem preço em: ${semPreco.map(s => SERIES.find(x => x.id === s)?.curto).join(', ')}` : undefined}>
                    {total > 0 ? fmtBRL(total) : '—'}{semPreco.length > 0 && total > 0 ? ' *' : ''}
                  </td>
                  <td style={{ ...td, minWidth: 110 }}>{ed(l, GRUPO_PAGTO.cols[0])}</td>
                  <td style={{ ...td, minWidth: 150 }}>{ed(l, GRUPO_PAGTO.cols[1])}{!l.pagamento.primeira_parcela && l.pagamento.primeira_parcela_obs ? <div style={{ fontSize: '.68rem', color: '#92400e', padding: '0 .5rem' }}>obs.: {l.pagamento.primeira_parcela_obs}</div> : null}</td>
                  <td style={{ ...td, minWidth: 120 }}>{ed(l, GRUPO_ADITIVO.cols[1])}</td>
                  <td style={{ ...td, color: pend.length ? '#92400e' : '#15803d', fontWeight: 700 }}>{pend.length ? pend.map(p => ROTULO_SECAO[p]).join(', ') : '✓ completo'}</td>
                </tr>
              )
            })}
            {visiveis.length === 0 && <tr><td colSpan={13} style={{ padding: '1rem', color: '#64748b' }}>Nenhuma escola encontrada.</td></tr>}
          </tbody>
        </table>
      </div>
      <p style={{ ...sub, margin: 0 }}>Escola, categoria, modelo, parcelas, 1ª parcela e aditivo se editam aqui mesmo; as demais colunas são calculadas (edite alunos, preços e pagamento nas partes 2 a 4). * = valor estimado incompleto (há série com alunos e sem preço do kit completo; passe o mouse para ver quais). A estimativa considera todos os alunos como kit completo.</p>
    </div>
  )
}

function totalEscolasOk(linhas: LinhaReajuste[], sec: Secao) {
  return linhas.filter(l => !pendencias(l).includes(sec)).length
}
