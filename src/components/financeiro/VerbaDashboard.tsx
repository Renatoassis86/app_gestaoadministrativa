'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { baixarExcel, type AbaExcel } from '@/lib/excel-download'
import { fmtMoeda } from '@/lib/vendas-b2b'
import {
  cicloAtual, lerImportacao, linhasPosicao, linhasSerie, nomesDeQuadros, porChave, posicaoAtual, ranking, serieHistorica, somaMetrica, tabelaAtual, valorAtual,
  type Escopo, type LinhaVerba, type Retrato,
} from '@/lib/verba-esk'

const NAVY = '#0f1b33', OURO = '#b08d4c', VERDE = '#15803d', VERMELHO = '#dc2626'
const card: React.CSSProperties = { background: '#fff', border: '1px solid #e8edf4', borderRadius: 16, boxShadow: '0 1px 2px rgba(15,27,51,.04)' }
const campo: React.CSSProperties = { padding: '.5rem .75rem', border: '1px solid #e2e8f0', borderRadius: 10, fontSize: '.8rem', background: '#fff', color: '#334155', fontFamily: 'inherit' }
const cab: React.CSSProperties = { padding: '.6rem .9rem', fontSize: '.64rem', fontWeight: 700, letterSpacing: '.09em', textTransform: 'uppercase', color: '#94a3b8', textAlign: 'left', whiteSpace: 'nowrap', borderBottom: '1px solid #eef2f7' }
const cel: React.CSSProperties = { padding: '.6rem .9rem', borderBottom: '1px solid #f1f5f9', fontSize: '.8rem' }
const botao: React.CSSProperties = { ...campo, cursor: 'pointer', fontWeight: 700, whiteSpace: 'nowrap' }

const dataBR = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
const eMes = (s: string) => /^\d{4}-\d{2}$/.test(s)
const rotuloChave = (s: string) => (eMes(s) ? `${s.slice(5)}/${s.slice(0, 4)}` : s === '-' ? 'Total' : s)

/** Formata conforme a métrica: quantidade, percentual ou reais. */
function fmtValor(metrica: string, v: number | undefined) {
  if (v === undefined) return '—'
  if (/^qtd/i.test(metrica)) return v.toLocaleString('pt-BR')
  if (metrica.includes('%')) return `${v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`
  return fmtMoeda(v)
}

const ESCOPOS: { id: Escopo | 'todos'; nome: string }[] = [{ id: 'todos', nome: 'Todos' }, { id: 'geral', nome: 'Geral' }, { id: 'b2b', nome: 'B2B' }, { id: 'b2c', nome: 'B2C' }]

function BotaoExcel({ onClick, rotulo = 'Baixar Excel' }: { onClick: () => void | Promise<void>; rotulo?: string }) {
  const [ocupado, setOcupado] = useState(false)
  return (
    <button onClick={async () => { setOcupado(true); try { await onClick() } finally { setOcupado(false) } }} disabled={ocupado}
      style={{ ...botao, color: VERDE, borderColor: '#bbf7d0', background: '#f0fdf4', opacity: ocupado ? .6 : 1 }}>
      {ocupado ? 'Gerando…' : `⬇ ${rotulo}`}
    </button>
  )
}

function Quadro({ nome, retratos }: { nome: string; retratos: Retrato[] }) {
  const tabela = useMemo(() => tabelaAtual(retratos, nome), [retratos, nome])
  const [metrica, setMetrica] = useState(tabela.metricas[0] ?? '')
  const [chave, setChave] = useState(tabela.linhas[0]?.chave ?? '-')
  const metricaOk = tabela.metricas.includes(metrica) ? metrica : tabela.metricas[0] ?? ''
  const chaveOk = tabela.linhas.some(l => l.chave === chave) ? chave : tabela.linhas[0]?.chave ?? '-'
  const serie = useMemo(() => serieHistorica(retratos, nome, metricaOk, chaveOk), [retratos, nome, metricaOk, chaveOk])
  const atual = useMemo(() => posicaoAtual(retratos, nome), [retratos, nome])
  const ultima = atual.reduce((m, r) => (r.coletado_em > m ? r.coletado_em : m), '')
  const abas = (): AbaExcel[] => [{ nome: 'Posição atual', linhas: linhasPosicao(retratos, nome) }, { nome: 'Série histórica', linhas: linhasSerie(retratos, nome) }]
  const total = tabela.linhas.length > 1 && tabela.metricas.length
    ? Object.fromEntries(tabela.metricas.map(m => [m, tabela.linhas.reduce((s, l) => s + (l.valores[m] ?? 0), 0)])) : null
  const somavel = (m: string) => !m.includes('%')

  return (
    <section style={{ ...card, padding: '1.1rem 1.2rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '.95rem', color: NAVY }}>{nome}</h2>
          <div style={{ fontSize: '.74rem', color: '#64748b', marginTop: 2 }}>Posição de {ultima ? dataBR(ultima) : '—'}. O Excel traz a posição atual e toda a série histórica.</div>
        </div>
        <BotaoExcel onClick={() => baixarExcel(`verba-${nome.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, abas())} />
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={cab}>Item</th>{tabela.metricas.map(m => <th key={m} style={{ ...cab, textAlign: 'right' }}>{m}</th>)}</tr></thead>
          <tbody>
            {tabela.linhas.map(l => (
              <tr key={l.chave}>
                <td style={{ ...cel, fontWeight: 600, color: NAVY }}>{rotuloChave(l.chave)}</td>
                {tabela.metricas.map(m => <td key={m} style={{ ...cel, textAlign: 'right' }}>{fmtValor(m, l.valores[m])}</td>)}
              </tr>
            ))}
            {total && (
              <tr>
                <td style={{ ...cel, fontWeight: 800, color: NAVY }}>Total</td>
                {tabela.metricas.map(m => <td key={m} style={{ ...cel, textAlign: 'right', fontWeight: 800 }}>{somavel(m) ? fmtValor(m, total[m]) : '—'}</td>)}
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: 14, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: '.74rem', fontWeight: 700, color: '#64748b' }}>Série histórica de</span>
        <select value={metricaOk} onChange={e => setMetrica(e.target.value)} style={campo}>{tabela.metricas.map(m => <option key={m}>{m}</option>)}</select>
        {tabela.linhas.length > 1 && <select value={chaveOk} onChange={e => setChave(e.target.value)} style={{ ...campo, maxWidth: 260 }}>{tabela.linhas.map(l => <option key={l.chave} value={l.chave}>{rotuloChave(l.chave)}</option>)}</select>}
      </div>
      {serie.length < 2
        ? <div style={{ fontSize: '.78rem', color: '#94a3b8', padding: '.7rem 0' }}>{serie.length === 1 ? `Só há uma coleta (${dataBR(serie[0].data)}). A linha aparece a partir da segunda atualização.` : 'Sem coletas para esta combinação.'}</div>
        : (
          <div style={{ height: 200, marginTop: 8 }}>
            <ResponsiveContainer>
              <LineChart data={serie.map(s => ({ ...s, data: dataBR(s.data) }))} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#eef2f7" vertical={false} />
                <XAxis dataKey="data" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={64} tickFormatter={(v: number) => (Math.abs(v) >= 1000 ? `${Math.round(v / 1000)} mil` : String(v))} />
                <Tooltip formatter={(v) => fmtValor(metricaOk, Number(v))} />
                <Line type="monotone" dataKey="valor" name={metricaOk} stroke={OURO} strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
    </section>
  )
}

const eixo = (v: number) => (Math.abs(v) >= 1_000_000 ? `${(v / 1_000_000).toFixed(1).replace('.', ',')} mi` : Math.abs(v) >= 1000 ? `${Math.round(v / 1000)} mil` : String(v))
const curto = (t: string, n = 22) => (t.length > n ? t.slice(0, n - 1) + '…' : t)

function Kpi({ rotulo, valor, nota, cor, destaque }: { rotulo: string; valor: string; nota?: string; cor?: string; destaque?: boolean }) {
  return (
    <div style={{ ...card, padding: '1rem 1.1rem', borderTop: `3px solid ${destaque ? OURO : '#e8edf4'}`, minWidth: 0 }}>
      <div style={{ fontSize: '.64rem', fontWeight: 700, letterSpacing: '.1em', color: '#94a3b8', textTransform: 'uppercase' }}>{rotulo}</div>
      <div style={{ fontSize: '1.3rem', fontWeight: 800, color: cor ?? NAVY, marginTop: 4, lineHeight: 1.15 }}>{valor}</div>
      {nota && <div style={{ fontSize: '.72rem', color: '#64748b', marginTop: 4 }}>{nota}</div>}
    </div>
  )
}

function GraficoBarras({ titulo, sub, dados, formato, retratos, quadro, horizontal, cor = OURO }: {
  titulo: string; sub: string; dados: { chave: string; valor: number }[]; formato: (v: number) => string; retratos: Retrato[]; quadro: string; horizontal?: boolean; cor?: string
}) {
  const linhas = dados.map(d => ({ nome: rotuloChave(d.chave), valor: d.valor }))
  return (
    <section style={{ ...card, padding: '1rem 1.1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div><h3 style={{ margin: 0, fontSize: '.9rem', color: NAVY }}>{titulo}</h3><div style={{ fontSize: '.72rem', color: '#64748b', marginTop: 2 }}>{sub}</div></div>
        <BotaoExcel onClick={() => baixarExcel(`verba-${quadro.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, [{ nome: 'Posição atual', linhas: linhasPosicao(retratos, quadro) }, { nome: 'Série histórica', linhas: linhasSerie(retratos, quadro) }])} rotulo="Excel" />
      </div>
      {linhas.length === 0 ? <div style={{ fontSize: '.8rem', color: '#94a3b8', padding: '1rem 0' }}>Sem dados coletados.</div> : (
        <div style={{ height: horizontal ? Math.max(180, linhas.length * 32) : 220, marginTop: 8 }}>
          <ResponsiveContainer>
            <BarChart data={linhas.map(l => ({ ...l, nome: horizontal ? curto(l.nome, 26) : l.nome }))} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 6, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#eef2f7" horizontal={!horizontal} vertical={!!horizontal} />
              {horizontal
                ? (<><XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={eixo} /><YAxis type="category" dataKey="nome" tick={{ fontSize: 11, fill: '#334155' }} width={150} /></>)
                : (<><XAxis dataKey="nome" tick={{ fontSize: 11, fill: '#64748b' }} /><YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={56} tickFormatter={eixo} /></>)}
              <Tooltip formatter={(v) => formato(Number(v))} />
              <Bar dataKey="valor" fill={cor} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  )
}

/** Painel com os indicadores principais, lidos da coleta mais recente. Cada gráfico tem Excel. */
function PainelPrincipal({ retratos }: { retratos: Retrato[] }) {
  const ciclo = cicloAtual(retratos, 'Geral')
  const g = (m: string) => (ciclo ? valorAtual(retratos, 'Geral', ciclo, m) : undefined)
  const disponivel = valorAtual(retratos, 'Saldo', '-', 'Disponível')
  const aCompensar = valorAtual(retratos, 'Saldo', '-', 'À compensar')
  const comissaoFutura = somaMetrica(retratos, 'Comissões', 'Futura')
  const aut = valorAtual(retratos, 'Aprovação de pagamentos', ciclo ?? '', 'Qtd autorizados'), naut = valorAtual(retratos, 'Aprovação de pagamentos', ciclo ?? '', 'Qtd não autorizados')
  const aprov = aut !== undefined && naut !== undefined && aut + naut > 0 ? (aut / (aut + naut)) * 100 : undefined
  const atraso = ciclo ? valorAtual(retratos, 'Inadimplência B2B', ciclo, 'Valor em atraso') : undefined
  const escolasAtraso = ciclo ? valorAtual(retratos, 'Inadimplência B2B', ciclo, 'Qtd escolas em atraso') : undefined
  const realizado = ciclo ? valorAtual(retratos, 'Acordos de vendas', ciclo, '% vendas realizadas') : undefined
  const previsto = ciclo ? valorAtual(retratos, 'Acordos de vendas', ciclo, 'Vendas previstas') : undefined
  const reemb = valorAtual(retratos, 'Reembolsos e contestações', '-', 'Valor reembolsado')
  const tem = (v: number | undefined, f: (x: number) => string) => (v === undefined ? '—' : f(v))
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div style={{ fontSize: '.78rem', color: '#64748b' }}>Números do ciclo {ciclo ?? '—'} e da coleta mais recente. Onde a tela traz o ciclo, os quadros do Eskolare seguem o ciclo atual.</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12 }}>
        <Kpi destaque rotulo="Vendas do ciclo" valor={tem(g('Vendas totais'), fmtMoeda)} nota={`${tem(g('Qtd pedidos'), String)} pedidos · ticket ${tem(g('Ticket médio'), fmtMoeda)}`} />
        <Kpi rotulo="Saldo disponível" valor={tem(disponivel, fmtMoeda)} nota={`À compensar ${tem(aCompensar, fmtMoeda)}`} />
        <Kpi rotulo="Comissão futura" valor={tem(comissaoFutura, fmtMoeda)} nota="Soma de todas as contas de comissão" />
        <Kpi rotulo="Aprovação de pagamentos" valor={tem(aprov, v => `${v.toFixed(1).replace('.', ',')}%`)} nota={`${tem(aut, String)} aprovados · ${tem(naut, String)} não aprovados`} cor={aprov !== undefined && aprov < 80 ? VERMELHO : undefined} />
        <Kpi rotulo="Carrinhos abandonados" valor={tem(g('Valor carrinhos abandonados'), fmtMoeda)} nota={`${tem(g('Qtd carrinhos abandonados'), String)} carrinhos no ciclo · recuperação ${tem(valorAtual(retratos, 'Carrinhos abandonados', '-', '% recuperação'), v => `${v.toFixed(1).replace('.', ',')}%`)} (histórico)`} />
        <Kpi rotulo="Inadimplência B2B" valor={tem(atraso, fmtMoeda)} nota={`${tem(escolasAtraso, String)} escola(s) em atraso`} cor={atraso ? VERMELHO : VERDE} />
        <Kpi rotulo="Acordos: realizado" valor={tem(realizado, v => `${v.toFixed(1).replace('.', ',')}%`)} nota={`Previsto ${tem(previsto, fmtMoeda)}`} />
        <Kpi rotulo="Avaliação dos clientes (NPS)" valor={tem(ciclo ? valorAtual(retratos, 'Avaliações', ciclo, 'NPS') : undefined, v => v.toFixed(0))} nota={`Nota média ${tem(ciclo ? valorAtual(retratos, 'Avaliações', ciclo, 'Nota média') : undefined, v => v.toFixed(1).replace('.', ','))} · ${tem(ciclo ? valorAtual(retratos, 'Avaliações', ciclo, 'Qtd avaliações') : undefined, String)} avaliações`} />
        <Kpi rotulo="Reembolsos" valor={tem(reemb, fmtMoeda)} nota={`${tem(valorAtual(retratos, 'Reembolsos e contestações', '-', 'Qtd contestações (chargebacks)'), String)} contestação(ões)`} cor={reemb ? VERMELHO : undefined} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(380px,1fr))', gap: 14 }}>
        <GraficoBarras titulo="Vendas autorizadas por mês" sub="Valor autorizado dos pedidos" dados={porChave(retratos, 'Vendas por mês', 'Valor autorizado')} formato={fmtMoeda} retratos={retratos} quadro="Vendas por mês" />
        <GraficoBarras titulo="Saldo a receber por mês" sub="Parcelas a liquidar na conta" dados={porChave(retratos, 'Saldo a receber', 'Saldo')} formato={fmtMoeda} retratos={retratos} quadro="Saldo a receber" cor={VERDE} />
        <GraficoBarras titulo="Comissão futura por escola" sub="Maiores contas de comissão" dados={ranking(retratos, 'Comissões', 'Futura')} formato={fmtMoeda} retratos={retratos} quadro="Comissões" horizontal />
        <GraficoBarras titulo="Taxa de sucesso por escola" sub="Pedidos pagos sobre o total de pedidos (%)" dados={ranking(retratos, 'Conversão por escola', 'Taxa de sucesso %', 10)} formato={v => `${v.toFixed(1).replace('.', ',')}%`} retratos={retratos} quadro="Conversão por escola" horizontal cor={NAVY} />
        <GraficoBarras titulo="Vendas por meio de pagamento" sub="Valor autorizado no ciclo" dados={ranking(retratos, 'Pagamentos por meio', 'Valor autorizado')} formato={fmtMoeda} retratos={retratos} quadro="Pagamentos por meio" horizontal cor={VERDE} />
        <GraficoBarras titulo="Carrinhos por situação" sub="Valor por situação do carrinho (histórico da conta)" dados={porChave(retratos, 'Carrinhos por situação', 'Valor')} formato={fmtMoeda} retratos={retratos} quadro="Carrinhos por situação" cor={VERMELHO} />
        <GraficoBarras titulo="Acordos por escola: vendas previstas" sub="Valor previsto nos acordos de vendas" dados={ranking(retratos, 'Acordos por escola', 'Vendas previstas', 10)} formato={fmtMoeda} retratos={retratos} quadro="Acordos por escola" horizontal cor={OURO} />
      </div>
    </div>
  )
}

type Props = { retratos: Retrato[] }

export function VerbaDashboard({ retratos }: Props) {
  const router = useRouter()
  const [escopo, setEscopo] = useState<Escopo | 'todos'>('todos')
  const [aba, setAba] = useState<'principal' | 'todos'>('principal')
  const [modal, setModal] = useState<'colar' | 'importar' | null>(null)
  const [texto, setTexto] = useState('')
  const [escopoImp, setEscopoImp] = useState<Escopo>('geral')
  const [previa, setPrevia] = useState<{ arquivo: string; linhas: LinhaVerba[]; erros: string[] } | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const [enviando, setEnviando] = useState(false)

  const filtrados = useMemo(() => (escopo === 'todos' ? retratos : retratos.filter(r => r.escopo === escopo)), [retratos, escopo])
  const quadros = useMemo(() => nomesDeQuadros(filtrados), [filtrados])
  const ultima = filtrados.reduce((m, r) => (r.coletado_em > m ? r.coletado_em : m), '')
  const coletas = new Set(filtrados.map(r => r.coletado_em.slice(0, 10))).size

  const fechar = () => { setModal(null); setTexto(''); setPrevia(null); setMsg(null) }
  const enviar = async (corpo: object) => {
    setEnviando(true); setMsg(null)
    try {
      const res = await fetch('/api/verba-esk/sincronizar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setMsg({ ok: false, t: j.error ?? `Erro ${res.status}` }); return }
      setMsg({ ok: true, t: `${j.linhas} linhas gravadas na série histórica.` })
      setTimeout(() => { fechar(); router.refresh() }, 1200)
    } catch { setMsg({ ok: false, t: 'Não foi possível enviar.' }) } finally { setEnviando(false) }
  }
  const enviarColado = () => {
    try { enviar(JSON.parse(texto)) } catch { setMsg({ ok: false, t: 'O texto colado não é um JSON válido.' }) }
  }
  const lerArquivo = async (f: File) => {
    setMsg(null); setPrevia(null)
    try {
      const XLSX = await import('xlsx')
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: true })
      const linhasBrutas = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: '' })
      if (!linhasBrutas.length) { setMsg({ ok: false, t: 'A planilha está vazia.' }); return }
      const r = lerImportacao(linhasBrutas, escopoImp)
      setPrevia({ arquivo: f.name, ...r })
    } catch { setMsg({ ok: false, t: 'Não consegui ler este arquivo. Use .xlsx ou .csv.' }) }
  }
  const tudo = () => baixarExcel('verba-eskolare-completo', quadros.flatMap(q => [
    { nome: q, linhas: linhasPosicao(filtrados, q) }, { nome: `${q} série`, linhas: linhasSerie(filtrados, q) },
  ]))
  const modelo = () => baixarExcel('modelo-importacao-verba', [{
    nome: 'Modelo', linhas: [
      { Quadro: 'Comissões', Chave: 'Escola exemplo', Métrica: 'Futura', Valor: 1000.5, Data: '01/01/2027', Escopo: 'b2c' },
      { Quadro: 'Saldo a receber', Chave: '2027-02', Métrica: 'Saldo', Valor: 32835.85, Data: '01/01/2027', Escopo: 'b2b' },
    ],
  }, { nome: 'Como preencher', linhas: [
    { Coluna: 'Quadro', Regra: 'Nome do indicador, por exemplo Comissões ou Saldo a receber' },
    { Coluna: 'Chave', Regra: 'Mês (AAAA-MM), nome da escola, ou deixe em branco para um total' },
    { Coluna: 'Métrica', Regra: 'O que está sendo medido, por exemplo Futura, Saldo, Crédito' },
    { Coluna: 'Valor', Regra: 'Número. Aceita 1234,56 e R$ 1.234,56' },
    { Coluna: 'Data', Regra: 'Opcional, dd/mm/aaaa. Em branco vale a data de hoje' },
    { Coluna: 'Escopo', Regra: 'Opcional: geral, b2b ou b2c' },
  ] }])

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ ...card, padding: '1.2rem 1.4rem', display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: '.66rem', fontWeight: 700, letterSpacing: '.12em', color: OURO }}>FINANCEIRO · ESKOLARE · VERBA</div>
          <h1 style={{ margin: '4px 0 2px', fontSize: '1.5rem', color: NAVY }}>Verba: saldo, comissões e fluxo de caixa</h1>
          <p style={{ margin: 0, fontSize: '.8rem', color: '#64748b' }}>
            {ultima ? `Última coleta: ${new Date(ultima).toLocaleString('pt-BR')}. ${coletas} dia(s) de coleta guardado(s).` : 'Ainda sem dados.'} Acesso restrito a gerente e supervisor.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button onClick={() => { setModal('colar'); setMsg(null) }} style={{ ...botao, background: OURO, color: '#fff', border: 'none' }}>Atualizar dados</button>
          <button onClick={() => { setModal('importar'); setMsg(null) }} style={{ ...botao, color: NAVY }}>Importar relatório</button>
          {quadros.length > 0 && <BotaoExcel onClick={tudo} rotulo="Excel com tudo" />}
        </div>
      </div>

      {retratos.length === 0 ? (
        <section style={{ ...card, padding: '1.6rem' }}>
          <h2 style={{ margin: 0, fontSize: '1rem', color: NAVY }}>Nenhum dado carregado ainda</h2>
          <ol style={{ fontSize: '.84rem', color: '#475569', lineHeight: 1.7 }}>
            <li>Rode no Supabase o arquivo <b>supabase/add_verba_eskolare.sql</b>.</li>
            <li>Abra a Eskolare logado e rode no Console o script <b>scripts/eskolare-coletar-verba.js</b>.</li>
            <li>Clique em <b>Atualizar dados</b> e cole o resultado. Ou use <b>Importar relatório</b> com uma planilha.</li>
          </ol>
        </section>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: '.74rem', fontWeight: 700, color: '#64748b' }}>Escopo</span>
            {ESCOPOS.map(e => (
              <button key={e.id} onClick={() => setEscopo(e.id)} style={{ ...botao, background: escopo === e.id ? NAVY : '#fff', color: escopo === e.id ? '#fff' : '#475569' }}>{e.nome}</button>
            ))}
          </div>

          <div style={{ display: 'inline-flex', gap: 4, padding: 4, background: '#eef2f7', borderRadius: 12, width: 'fit-content' }}>
            {([['principal', 'Painel principal'], ['todos', `Todos os indicadores (${quadros.length})`]] as const).map(([id, nome]) => (
              <button key={id} onClick={() => setAba(id)} style={{ padding: '.5rem 1.1rem', borderRadius: 10, border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700, fontSize: '.82rem', background: aba === id ? NAVY : 'transparent', color: aba === id ? '#fff' : '#475569' }}>{nome}</button>
            ))}
          </div>
          {aba === 'principal' ? <PainelPrincipal key={escopo} retratos={filtrados} /> : quadros.map(q => <Quadro key={`${escopo}-${q}`} nome={q} retratos={filtrados} />)}
        </>
      )}

      {modal && (
        <div onClick={fechar} style={{ position: 'fixed', inset: 0, background: 'rgba(15,27,51,.55)', display: 'grid', placeItems: 'center', zIndex: 60, padding: 16 }}>
          <div onClick={e => e.stopPropagation()} style={{ ...card, width: 'min(640px, 100%)', maxHeight: '90vh', overflow: 'auto', padding: '1.4rem' }}>
            {modal === 'colar' ? (
              <>
                <h2 style={{ margin: 0, color: NAVY, fontSize: '1.05rem' }}>Atualizar dados da Eskolare</h2>
                <ol style={{ fontSize: '.82rem', color: '#475569', lineHeight: 1.7 }}>
                  <li>Abra a Eskolare logado e rode no Console o script <b>scripts/eskolare-coletar-verba.js</b>.</li>
                  <li>Cole aqui o JSON que ele copiou.</li>
                </ol>
                <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={8} placeholder='{"origem":"tela","escopo":"geral","linhas":[…]}' style={{ ...campo, width: '100%', fontFamily: 'monospace', fontSize: '.72rem' }} />
              </>
            ) : (
              <>
                <h2 style={{ margin: 0, color: NAVY, fontSize: '1.05rem' }}>Importar relatório</h2>
                <p style={{ fontSize: '.82rem', color: '#475569', lineHeight: 1.6 }}>
                  Suba uma planilha (.xlsx ou .csv) com as colunas <b>Quadro, Chave, Métrica, Valor</b> e, se quiser, <b>Data</b> e <b>Escopo</b>. As linhas entram na série histórica e nos painéis. Não apaga nada do que já existe.
                </p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
                  <label style={{ fontSize: '.78rem', fontWeight: 700, color: '#64748b' }}>Escopo padrão</label>
                  <select value={escopoImp} onChange={e => { setEscopoImp(e.target.value as Escopo); setPrevia(null) }} style={campo}>
                    <option value="geral">Geral</option><option value="b2b">B2B</option><option value="b2c">B2C</option>
                  </select>
                  <BotaoExcel onClick={modelo} rotulo="Baixar modelo" />
                </div>
                <input type="file" accept=".xlsx,.xls,.csv" onChange={e => { const f = e.target.files?.[0]; if (f) lerArquivo(f) }} style={{ fontSize: '.8rem' }} />
                {previa && (
                  <div style={{ marginTop: 12, fontSize: '.8rem', color: '#334155' }}>
                    <b>{previa.arquivo}</b>: {previa.linhas.length} linha(s) válida(s) em {new Set(previa.linhas.map(l => l.quadro)).size} quadro(s).
                    {previa.erros.length > 0 && (
                      <div style={{ color: VERMELHO, marginTop: 6 }}>
                        {previa.erros.length} linha(s) com problema, que não serão importadas:
                        <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{previa.erros.slice(0, 5).map(e => <li key={e}>{e}</li>)}{previa.erros.length > 5 && <li>e mais {previa.erros.length - 5}…</li>}</ul>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
            {msg && <div style={{ marginTop: 10, fontSize: '.8rem', fontWeight: 600, color: msg.ok ? VERDE : VERMELHO }}>{msg.t}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
              <button onClick={fechar} style={botao}>Cancelar</button>
              {modal === 'colar'
                ? <button onClick={enviarColado} disabled={!texto.trim() || enviando} style={{ ...botao, background: OURO, color: '#fff', border: 'none', opacity: !texto.trim() || enviando ? .5 : 1 }}>{enviando ? 'Enviando…' : 'Enviar'}</button>
                : <button onClick={() => previa && enviar({ origem: 'importacao', escopo: escopoImp, linhas: previa.linhas })} disabled={!previa || !previa.linhas.length || enviando}
                    style={{ ...botao, background: OURO, color: '#fff', border: 'none', opacity: !previa || !previa.linhas.length || enviando ? .5 : 1 }}>{enviando ? 'Importando…' : 'Importar'}</button>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
