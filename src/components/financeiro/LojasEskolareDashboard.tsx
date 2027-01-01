'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { baixarExcel, type AbaExcel } from '@/lib/excel-download'
import { fmtData, fmtMes, fmtMoeda, fmtPct } from '@/lib/vendas-b2b'
import {
  FILTRO_ESK_VAZIO, ROTULO_PEDIDO, ehCancelado, ehVenda, filtrarEsk, idadeCarrinhos, linhasCancelamentos, linhasCarrinhos, linhasEscolas, linhasFamilias, linhasMeses, linhasPagamentos,
  porEscolaEsk, porMeio, porMesEsk, porParcelas, porStatusPedido, resumirEsk, rotuloMeio, type Carrinho, type FiltroEsk, type MetaEsk, type Pedido,
} from '@/lib/vendas-esk'

const NAVY = '#0f1b33', OURO = '#b08d4c', VERDE = '#15803d', VERMELHO = '#dc2626', AZUL = '#1d4ed8', CINZA = '#94a3b8', ROXO = '#7c3aed', LARANJA = '#ea580c'
const COR_PEDIDO: Record<string, string> = { delivered: VERDE, invoiced: '#65a30d', 'payment-pending': AZUL, 'payment-denied': LARANJA, canceled: VERMELHO, reversed: CINZA }
const PALETA = [NAVY, OURO, VERDE, AZUL, ROXO, LARANJA]
const card: React.CSSProperties = { background: '#fff', border: '1px solid #e8edf4', borderRadius: 16, boxShadow: '0 1px 2px rgba(15,27,51,.04)' }
const campo: React.CSSProperties = { padding: '.5rem .75rem', border: '1px solid #e2e8f0', borderRadius: 10, fontSize: '.8rem', background: '#fff', color: '#334155', fontFamily: 'inherit' }
const cab: React.CSSProperties = { padding: '.65rem .9rem', fontSize: '.64rem', fontWeight: 700, letterSpacing: '.09em', textTransform: 'uppercase', color: '#94a3b8', textAlign: 'left', whiteSpace: 'nowrap', borderBottom: '1px solid #eef2f7' }
const cel: React.CSSProperties = { padding: '.7rem .9rem', borderBottom: '1px solid #f1f5f9', fontSize: '.8rem', verticalAlign: 'middle' }
const eixo = (v: number) => v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1).replace('.', ',')} mi` : v >= 1000 ? `${Math.round(v / 1000)} mil` : String(v)
const curto = (s: string, n = 34) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

type Aba = 'geral' | 'escolas' | 'familias' | 'pagamentos' | 'carrinhos' | 'cancelamentos'
const ABAS: { id: Aba; nome: string }[] = [
  { id: 'geral', nome: 'Visão geral' }, { id: 'escolas', nome: 'Por escola' }, { id: 'familias', nome: 'Famílias' },
  { id: 'pagamentos', nome: 'Pagamentos' }, { id: 'carrinhos', nome: 'Carrinhos' }, { id: 'cancelamentos', nome: 'Cancelamentos' },
]

type Props = { pedidos: Pedido[]; carrinhos: Carrinho[]; meta: MetaEsk | null; atualizadoEm: string | null }

function Kpi({ rotulo, valor, nota, cor, destaque }: { rotulo: string; valor: string; nota?: string; cor?: string; destaque?: boolean }) {
  return (
    <div style={{ ...card, padding: '1rem 1.1rem', borderTop: `3px solid ${destaque ? OURO : '#e8edf4'}`, minWidth: 0 }}>
      <div style={{ fontSize: '.64rem', fontWeight: 700, letterSpacing: '.1em', color: '#94a3b8', textTransform: 'uppercase' }}>{rotulo}</div>
      <div style={{ fontSize: '1.3rem', fontWeight: 800, color: cor ?? NAVY, marginTop: 4, lineHeight: 1.15 }}>{valor}</div>
      {nota && <div style={{ fontSize: '.72rem', color: '#64748b', marginTop: 4 }}>{nota}</div>}
    </div>
  )
}

function BotaoExcel({ onClick, rotulo = 'Baixar Excel' }: { onClick: () => void; rotulo?: string }) {
  const [ocupado, setOcupado] = useState(false)
  return (
    <button onClick={async () => { setOcupado(true); try { await onClick() } finally { setOcupado(false) } }} disabled={ocupado}
      style={{ ...campo, cursor: 'pointer', fontWeight: 700, color: VERDE, borderColor: '#bbf7d0', background: '#f0fdf4', whiteSpace: 'nowrap', opacity: ocupado ? .6 : 1 }}>
      {ocupado ? 'Gerando…' : `⬇ ${rotulo}`}
    </button>
  )
}

const Secao = ({ titulo, sub, children, excel }: { titulo: string; sub?: string; children: React.ReactNode; excel?: React.ReactNode }) => (
  <section style={{ ...card, padding: '1.1rem 1.2rem' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 10, flexWrap: 'wrap' }}>
      <div><h2 style={{ margin: 0, fontSize: '.95rem', color: NAVY }}>{titulo}</h2>{sub && <div style={{ fontSize: '.74rem', color: '#64748b', marginTop: 2 }}>{sub}</div>}</div>{excel}
    </div>{children}
  </section>
)

const Vazio = ({ t }: { t: string }) => <div style={{ fontSize: '.8rem', color: '#94a3b8', padding: '.6rem 0' }}>{t}</div>

export function LojasEskolareDashboard({ pedidos, carrinhos, meta, atualizadoEm }: Props) {
  const router = useRouter()
  const [agora] = useState(() => Date.now())
  const hoje = useMemo(() => new Date(agora).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), [agora])
  const [aba, setAba] = useState<Aba>('geral')
  const [f, setF] = useState<FiltroEsk>(FILTRO_ESK_VAZIO)
  const [abrirEscolas, setAbrirEscolas] = useState(false)
  const [abertas, setAbertas] = useState<string[]>([])
  const [colar, setColar] = useState(false)
  const [texto, setTexto] = useState(''); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null); const [enviando, setEnviando] = useState(false)

  const set = (p: Partial<FiltroEsk>) => setF(x => ({ ...x, ...p }))
  const { pedidos: ped, carrinhos: car } = useMemo(() => filtrarEsk(pedidos, carrinhos, f), [pedidos, carrinhos, f])
  const r = useMemo(() => resumirEsk(ped, car), [ped, car])
  const escolas = useMemo(() => porEscolaEsk(ped, car), [ped, car])
  const meses = useMemo(() => porMesEsk(ped).map(m => ({ ...m, rotulo: fmtMes(m.mes) })), [ped])
  const status = useMemo(() => porStatusPedido(ped), [ped])
  const meios = useMemo(() => porMeio(ped), [ped])
  const parcelas = useMemo(() => porParcelas(ped), [ped])
  const idade = useMemo(() => idadeCarrinhos(car, agora), [car, agora])
  const todasEscolas = useMemo(() => [...new Set([...pedidos.map(p => p.escola), ...carrinhos.map(k => k.escola ?? '').filter(Boolean)])].sort((a, b) => a.localeCompare(b, 'pt-BR')), [pedidos, carrinhos])
  const ciclos = useMemo(() => [...new Set(pedidos.map(p => p.ciclo))].sort((a, b) => b - a), [pedidos])
  const filtrado = JSON.stringify(f) !== JSON.stringify(FILTRO_ESK_VAZIO)

  const familiasPorEscola = useMemo(() => {
    const m = new Map<string, Pedido[]>()
    for (const p of ped.filter(ehVenda)) m.set(p.escola, [...(m.get(p.escola) ?? []), p])
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length)
  }, [ped])

  const nomeArq = (base: string) => `${base}-${f.ciclo || 'todos-os-ciclos'}-${hoje}`
  const abasTudo = (): AbaExcel[] => [
    { nome: 'Por escola', linhas: linhasEscolas(escolas) }, { nome: 'Famílias', linhas: linhasFamilias(ped) }, { nome: 'Pagamentos', linhas: linhasPagamentos(ped) },
    { nome: 'Carrinhos abandonados', linhas: linhasCarrinhos(car, agora) }, { nome: 'Cancelamentos', linhas: linhasCancelamentos(ped) }, { nome: 'Por mês', linhas: linhasMeses(ped) },
  ]

  const enviar = async () => {
    setEnviando(true); setMsg(null)
    try {
      const res = await fetch('/api/vendas-esk/sincronizar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: texto })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setMsg({ ok: false, t: j.error ?? `Erro ${res.status}` }); return }
      setMsg({ ok: true, t: `Atualizado: ${j.pedidos} pedidos e ${j.carrinhos} carrinhos.` }); setTexto(''); router.refresh()
    } catch { setMsg({ ok: false, t: 'Não foi possível enviar.' }) } finally { setEnviando(false) }
  }

  const semDados = pedidos.length === 0
  const escolaGraf = escolas.filter(e => e.valor > 0 || e.valorAbandonado > 0).slice(0, 14).map(e => ({ nome: curto(e.escola), vendido: e.valor, abandonado: e.valorAbandonado }))
  const taxa = r.taxaCancelamento
  const corCanc = taxa === null ? NAVY : taxa <= 0.1 ? VERDE : taxa <= 0.15 ? '#b45309' : VERMELHO

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ ...card, padding: '1.2rem 1.4rem', background: `linear-gradient(135deg, ${NAVY}, #1b2f55)`, color: '#fff', border: 'none' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: '.66rem', letterSpacing: '.2em', color: '#d9c08a', fontWeight: 700 }}>FINANCEIRO · ESKOLARE · LOJAS DAS ESCOLAS</div>
            <h1 style={{ margin: '4px 0 2px', fontSize: '1.5rem' }}>Vendas, pagamentos, carrinhos e famílias por escola</h1>
            <div style={{ fontSize: '.78rem', opacity: .8 }}>
              {atualizadoEm ? `Última atualização: ${new Date(atualizadoEm).toLocaleString('pt-BR')}.` : 'Ainda sem dados da Eskolare.'} Acesso restrito a gerente e supervisor, pois há nome de famílias.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button onClick={() => { setColar(true); setMsg(null) }} style={{ ...campo, background: OURO, color: '#fff', border: 'none', fontWeight: 700, cursor: 'pointer' }}>Atualizar dados</button>
            {!semDados && <BotaoExcel rotulo="Excel com tudo" onClick={() => baixarExcel(nomeArq('lojas-eskolare'), abasTudo())} />}
          </div>
        </div>
      </div>

      {semDados ? (
        <Secao titulo="Nenhum dado carregado ainda">
          <ol style={{ fontSize: '.82rem', color: '#475569', lineHeight: 1.7, paddingLeft: '1.1rem', margin: 0 }}>
            <li>Rode no Supabase o arquivo <b>supabase/add_vendas_eskolare_b2c.sql</b>.</li>
            <li>Abra a Eskolare logado e rode no Console o script <b>scripts/eskolare-coletar-pedidos.js</b>.</li>
            <li>Clique em <b>Atualizar dados</b> e cole o resultado.</li>
          </ol>
        </Secao>
      ) : (<>
        <div style={{ ...card, padding: '.9rem 1.1rem', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <input value={f.busca} onChange={e => set({ busca: e.target.value })} placeholder="Buscar escola, família, aluno ou pedido" style={{ ...campo, minWidth: 250 }} />
          <select value={f.ciclo} onChange={e => set({ ciclo: Number(e.target.value) })} style={campo}>
            <option value={0}>Todos os ciclos</option>{ciclos.map(c => <option key={c} value={c}>Ciclo {c}</option>)}
          </select>
          <div style={{ position: 'relative' }}>
            <button onClick={() => setAbrirEscolas(o => !o)} style={{ ...campo, cursor: 'pointer' }}>{f.escolas.length ? `${f.escolas.length} escola(s)` : 'Todas as escolas'} ▾</button>
            {abrirEscolas && (
              <div style={{ position: 'absolute', zIndex: 20, top: 40, left: 0, width: 320, maxHeight: 320, overflow: 'auto', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, boxShadow: '0 10px 30px rgba(15,27,51,.15)', padding: 8 }}>
                {todasEscolas.map(e => (
                  <label key={e} style={{ display: 'flex', gap: 8, padding: '5px 6px', fontSize: '.8rem', cursor: 'pointer', alignItems: 'center' }}>
                    <input type="checkbox" checked={f.escolas.includes(e)} onChange={() => set({ escolas: f.escolas.includes(e) ? f.escolas.filter(x => x !== e) : [...f.escolas, e] })} />{e}
                  </label>
                ))}
                <button onClick={() => { set({ escolas: [] }); setAbrirEscolas(false) }} style={{ ...campo, width: '100%', marginTop: 6, cursor: 'pointer' }}>Limpar seleção</button>
              </div>
            )}
          </div>
          <label style={{ fontSize: '.75rem', color: '#64748b' }}>De <input type="date" value={f.de} onChange={e => set({ de: e.target.value })} style={campo} /></label>
          <label style={{ fontSize: '.75rem', color: '#64748b' }}>até <input type="date" value={f.ate} onChange={e => set({ ate: e.target.value })} style={campo} /></label>
          {filtrado && <button onClick={() => setF(FILTRO_ESK_VAZIO)} style={{ ...campo, cursor: 'pointer', color: '#b91c1c' }}>Limpar filtros</button>}
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {ABAS.map(a => (
            <button key={a.id} onClick={() => setAba(a.id)} style={{ ...campo, cursor: 'pointer', fontWeight: 700, borderRadius: 99, padding: '.45rem 1rem', background: aba === a.id ? NAVY : '#fff', color: aba === a.id ? '#fff' : '#334155', borderColor: aba === a.id ? NAVY : '#e2e8f0' }}>{a.nome}</button>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
          <Kpi rotulo="Vendas (valor)" valor={fmtMoeda(r.valorVendas)} nota={`${r.vendas} pedidos · ${r.escolas} escolas`} destaque />
          <Kpi rotulo="Confirmado" valor={fmtMoeda(r.confirmadoValor)} nota="Faturado ou entregue" cor={VERDE} destaque />
          <Kpi rotulo="Aguardando pagamento" valor={fmtMoeda(r.pendenteValor)} nota="Boleto ou Pix em aberto" cor={AZUL} destaque />
          <Kpi rotulo="Ticket médio" valor={r.ticket === null ? '-' : fmtMoeda(r.ticket)} nota={`${r.familias} famílias`} destaque />
          <Kpi rotulo="Cancelamento" valor={fmtPct(taxa)} nota={`${r.cancelados} pedido(s) · ${fmtMoeda(r.valorCancelado)}`} cor={corCanc} />
          <Kpi rotulo="Pagamento recusado" valor={String(r.recusados)} nota={fmtMoeda(r.valorRecusado)} cor={r.recusados ? LARANJA : NAVY} />
          <Kpi rotulo="Carrinhos abandonados" valor={String(r.carrinhosAbandonados)} nota={fmtMoeda(r.valorAbandonado)} cor={r.carrinhosAbandonados ? LARANJA : NAVY} />
          <Kpi rotulo="Conversão" valor={fmtPct(r.conversao)} nota="Vendas ÷ (vendas + abandonados)" />
          {meta?.saldo && <Kpi rotulo="Saldo Eskolare" valor={fmtMoeda(meta.saldo.disponivel)} nota={`A receber ${fmtMoeda(meta.saldo.aReceber)}`} />}
        </div>

        {aba === 'geral' && (<>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 16 }}>
            <Secao titulo="Vendas por mês" sub="Colunas: valor vendido. Linha: pedidos cancelados." excel={<BotaoExcel onClick={() => baixarExcel(nomeArq('vendas-por-mes'), [{ nome: 'Por mês', linhas: linhasMeses(ped) }])} />}>
              <div style={{ height: 290 }}>
                <ResponsiveContainer>
                  <ComposedChart data={meses} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
                    <XAxis dataKey="rotulo" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                    <YAxis yAxisId="v" tick={{ fontSize: 11 }} tickFormatter={v => eixo(Number(v))} tickLine={false} axisLine={false} width={56} />
                    <YAxis yAxisId="c" orientation="right" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={32} allowDecimals={false} />
                    <Tooltip formatter={(v, n) => n === 'Valor vendido' ? fmtMoeda(Number(v)) : v} /><Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar yAxisId="v" dataKey="valor" name="Valor vendido" fill={OURO} radius={[4, 4, 0, 0]} />
                    <Line yAxisId="c" dataKey="cancelados" name="Cancelados" stroke={VERMELHO} strokeWidth={2} dot />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </Secao>
            <Secao titulo="Situação dos pedidos" excel={<BotaoExcel onClick={() => baixarExcel(nomeArq('situacao-pedidos'), [{ nome: 'Situação', linhas: status.map(s => ({ Situação: s.rotulo, Pedidos: s.pedidos, 'Valor (R$)': Math.round(s.valor * 100) / 100 })) }])} />}>
              <div style={{ height: 290, display: 'grid', gridTemplateColumns: '1fr 1fr', alignItems: 'center' }}>
                <ResponsiveContainer>
                  <PieChart><Pie data={status} dataKey="pedidos" nameKey="rotulo" innerRadius={52} outerRadius={92} paddingAngle={2}>{status.map(s => <Cell key={s.status} fill={COR_PEDIDO[s.status] ?? CINZA} />)}</Pie>
                    <Tooltip formatter={(v, _n, p) => [`${v} pedidos · ${fmtMoeda((p.payload as { valor: number }).valor)}`, (p.payload as { rotulo: string }).rotulo]} /></PieChart>
                </ResponsiveContainer>
                <div style={{ display: 'grid', gap: 8 }}>{status.map(s => <div key={s.status} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '.8rem' }}><span style={{ width: 10, height: 10, borderRadius: 3, background: COR_PEDIDO[s.status] ?? CINZA }} /><span style={{ flex: 1 }}>{s.rotulo}</span><b>{s.pedidos}</b></div>)}</div>
              </div>
            </Secao>
          </div>
          <Secao titulo="Vendido x carrinho abandonado por escola" sub="As 14 escolas com maior valor." excel={<BotaoExcel onClick={() => baixarExcel(nomeArq('por-escola'), [{ nome: 'Por escola', linhas: linhasEscolas(escolas) }])} />}>
            <div style={{ height: Math.max(240, escolaGraf.length * 30 + 40) }}>
              <ResponsiveContainer>
                <BarChart data={escolaGraf} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={v => eixo(Number(v))} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="nome" tick={{ fontSize: 11 }} width={230} tickLine={false} axisLine={false} />
                  <Tooltip formatter={(v) => fmtMoeda(Number(v))} /><Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="vendido" name="Vendido" fill={NAVY} /><Bar dataKey="abandonado" name="Carrinho abandonado" fill={LARANJA} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Secao>
        </>)}

        {aba === 'escolas' && (
          <Secao titulo="Indicadores por escola" sub={`${escolas.length} escola(s) no filtro`} excel={<BotaoExcel onClick={() => baixarExcel(nomeArq('por-escola'), [{ nome: 'Por escola', linhas: linhasEscolas(escolas) }])} />}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 1100 }}>
                <thead><tr>{['Escola', 'Pedidos', 'Valor', 'Ticket', 'Famílias', 'Cancel.', 'Recusados', 'Abandonados', 'Valor abandonado', 'Conversão', 'Pix', 'Cartão'].map(h => <th key={h} style={cab}>{h}</th>)}</tr></thead>
                <tbody>
                  {escolas.map(e => (
                    <tr key={e.escola}>
                      <td style={{ ...cel, fontWeight: 600, color: NAVY }}>{e.escola}</td><td style={cel}>{e.vendas}</td><td style={{ ...cel, fontWeight: 600 }}>{fmtMoeda(e.valor)}</td>
                      <td style={cel}>{e.ticket === null ? '-' : fmtMoeda(e.ticket)}</td><td style={cel}>{e.familias}</td>
                      <td style={{ ...cel, color: (e.taxaCancelamento ?? 0) > 0.15 ? VERMELHO : '#334155' }}>{e.cancelados} ({fmtPct(e.taxaCancelamento)})</td>
                      <td style={cel}>{e.recusados}</td><td style={{ ...cel, color: e.abandonados ? LARANJA : '#334155' }}>{e.abandonados}</td>
                      <td style={cel}>{fmtMoeda(e.valorAbandonado)}</td><td style={cel}>{fmtPct(e.conversao)}</td><td style={cel}>{fmtPct(e.pixPct)}</td><td style={cel}>{fmtPct(e.cartaoPct)}</td>
                    </tr>
                  ))}
                  {escolas.length === 0 && <tr><td colSpan={12} style={{ ...cel, textAlign: 'center', color: '#94a3b8' }}>Nenhuma escola no filtro.</td></tr>}
                </tbody>
              </table>
            </div>
          </Secao>
        )}

        {aba === 'familias' && (
          <Secao titulo="Famílias que já compraram, por escola" sub={`${r.familias} família(s) em ${familiasPorEscola.length} escola(s). Clique na escola para ver a lista.`}
            excel={<BotaoExcel rotulo="Excel de todas as escolas" onClick={() => baixarExcel(nomeArq('familias'), [{ nome: 'Todas as escolas', linhas: linhasFamilias(ped) }, ...familiasPorEscola.map(([e, l]) => ({ nome: e, linhas: linhasFamilias(l) }))])} />}>
            <div style={{ display: 'grid', gap: 10 }}>
              {familiasPorEscola.map(([escola, lista]) => {
                const aberta = abertas.includes(escola) || f.escolas.length === 1
                const valor = lista.reduce((s, p) => s + p.total, 0)
                return (
                  <div key={escola} style={{ border: '1px solid #e8edf4', borderRadius: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '.7rem 1rem', flexWrap: 'wrap' }}>
                      <button onClick={() => setAbertas(a => a.includes(escola) ? a.filter(x => x !== escola) : [...a, escola])} style={{ flex: 1, minWidth: 200, textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', padding: 0 }}>
                        <span style={{ color: OURO, marginRight: 8 }}>{aberta ? '▼' : '▶'}</span><b style={{ color: NAVY, fontSize: '.88rem' }}>{escola}</b>
                        <span style={{ fontSize: '.76rem', color: '#64748b', marginLeft: 10 }}>{new Set(lista.map(p => (p.responsavel ?? '').toLowerCase())).size} famílias · {lista.length} pedidos · {fmtMoeda(valor)}</span>
                      </button>
                      <BotaoExcel onClick={() => baixarExcel(`familias-${escola.replace(/[^\w]+/g, '-').slice(0, 40)}-${hoje}`, [{ nome: 'Famílias', linhas: linhasFamilias(lista) }])} />
                    </div>
                    {aberta && (
                      <div style={{ overflowX: 'auto', borderTop: '1px solid #eef2f7' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 860 }}>
                          <thead><tr>{['Responsável', 'Aluno', 'Kit', 'Pedido', 'Data', 'Valor', 'Pagamento', 'Situação'].map(h => <th key={h} style={cab}>{h}</th>)}</tr></thead>
                          <tbody>
                            {[...lista].sort((a, b) => (a.responsavel ?? '').localeCompare(b.responsavel ?? '', 'pt-BR')).map(p => (
                              <tr key={p.numero}>
                                <td style={{ ...cel, fontWeight: 600, color: NAVY }}>{p.responsavel ?? '-'}</td><td style={cel}>{p.aluno ?? '-'}</td><td style={cel}>{p.kit ?? '-'}</td><td style={cel}>{p.numero}</td>
                                <td style={cel}>{fmtData(p.criado_em.slice(0, 10))}</td><td style={cel}>{fmtMoeda(p.total)}</td>
                                <td style={cel}>{rotuloMeio(p.meio)}{p.meio === 'creditCard' && p.parcelas ? ` ${p.parcelas}x` : ''}</td>
                                <td style={cel}><span style={{ color: COR_PEDIDO[p.status] ?? CINZA, fontWeight: 700, fontSize: '.74rem' }}>{ROTULO_PEDIDO[p.status] ?? p.status}</span></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )
              })}
              {familiasPorEscola.length === 0 && <Vazio t="Nenhuma compra no filtro." />}
            </div>
          </Secao>
        )}

        {aba === 'pagamentos' && (<>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
            <Secao titulo="Meios de pagamento" sub="Pedidos que viraram venda." excel={<BotaoExcel onClick={() => baixarExcel(nomeArq('meios-pagamento'), [{ nome: 'Meios', linhas: meios.map(m => ({ Meio: m.meio, Pedidos: m.pedidos, 'Valor (R$)': Math.round(m.valor * 100) / 100 })) }])} />}>
              <div style={{ height: 260, display: 'grid', gridTemplateColumns: '1fr 1fr', alignItems: 'center' }}>
                <ResponsiveContainer><PieChart><Pie data={meios} dataKey="pedidos" nameKey="meio" innerRadius={48} outerRadius={88} paddingAngle={2}>{meios.map((m, i) => <Cell key={m.meio} fill={PALETA[i % PALETA.length]} />)}</Pie>
                  <Tooltip formatter={(v, _n, p) => [`${v} pedidos · ${fmtMoeda((p.payload as { valor: number }).valor)}`, (p.payload as { meio: string }).meio]} /></PieChart></ResponsiveContainer>
                <div style={{ display: 'grid', gap: 8 }}>{meios.map((m, i) => <div key={m.meio} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '.8rem' }}><span style={{ width: 10, height: 10, borderRadius: 3, background: PALETA[i % PALETA.length] }} /><span style={{ flex: 1 }}>{m.meio}</span><b>{m.pedidos}</b></div>)}</div>
              </div>
            </Secao>
            <Secao titulo="Parcelamento no cartão" sub="Pedidos por número de parcelas." excel={<BotaoExcel onClick={() => baixarExcel(nomeArq('parcelamento'), [{ nome: 'Parcelas', linhas: parcelas.map(p => ({ Parcelas: p.rotulo, Pedidos: p.pedidos })) }])} />}>
              <div style={{ height: 260 }}>
                <ResponsiveContainer><BarChart data={parcelas} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} /><XAxis dataKey="rotulo" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} width={32} /><Tooltip /><Bar dataKey="pedidos" name="Pedidos" fill={OURO} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
              </div>
            </Secao>
          </div>
          <Secao titulo="Pagamentos por pedido" sub={`${ped.filter(p => p.meio).length} pagamentos no filtro`} excel={<BotaoExcel onClick={() => baixarExcel(nomeArq('pagamentos'), [{ nome: 'Pagamentos', linhas: linhasPagamentos(ped) }])} />}>
            <div style={{ overflowX: 'auto', maxHeight: 420 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 820 }}>
                <thead><tr>{['Escola', 'Pedido', 'Data', 'Valor', 'Meio', 'Parcelas', 'Pagamento', 'Reembolso'].map(h => <th key={h} style={cab}>{h}</th>)}</tr></thead>
                <tbody>{ped.filter(p => p.meio).slice(0, 200).map(p => (
                  <tr key={p.numero}><td style={{ ...cel, fontWeight: 600, color: NAVY }}>{p.escola}</td><td style={cel}>{p.numero}</td><td style={cel}>{fmtData(p.criado_em.slice(0, 10))}</td><td style={cel}>{fmtMoeda(p.total)}</td>
                    <td style={cel}>{rotuloMeio(p.meio)}</td><td style={cel}>{p.parcelas ?? '-'}</td><td style={cel}>{p.status_pagamento ?? '-'}</td><td style={cel}>{p.reembolsado ? fmtMoeda(p.reembolsado) : '-'}</td></tr>
                ))}</tbody>
              </table>
            </div>
            {ped.filter(p => p.meio).length > 200 && <div style={{ fontSize: '.72rem', color: '#64748b', marginTop: 6 }}>Mostrando 200 de {ped.filter(p => p.meio).length}. O Excel traz todos.</div>}
          </Secao>
        </>)}

        {aba === 'carrinhos' && (<>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
            <Secao titulo="Idade dos carrinhos abandonados" sub="Tempo desde a última atividade. Até 7 dias ainda é recuperável." excel={<BotaoExcel onClick={() => baixarExcel(nomeArq('idade-carrinhos'), [{ nome: 'Idade', linhas: idade.map(i => ({ Faixa: i.faixa, Carrinhos: i.carrinhos })) }])} />}>
              <div style={{ height: 240 }}>
                <ResponsiveContainer><BarChart data={idade} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} /><XAxis dataKey="faixa" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} width={32} /><Tooltip />
                  <Bar dataKey="carrinhos" name="Carrinhos" radius={[4, 4, 0, 0]}>{idade.map((_, i) => <Cell key={i} fill={[VERDE, '#65a30d', LARANJA, VERMELHO][i]} />)}</Bar></BarChart></ResponsiveContainer>
              </div>
            </Secao>
            <Secao titulo="Funil de carrinhos">
              <div style={{ display: 'grid', gap: 10, fontSize: '.85rem' }}>
                <div>Carrinhos enviados (viraram pedido): <b>{meta?.carrinhosEnviados ?? '-'}</b></div>
                <div>Abandonados com valor (no filtro): <b style={{ color: LARANJA }}>{r.carrinhosAbandonados}</b> · {fmtMoeda(r.valorAbandonado)}</div>
                <div>Recuperáveis (até 7 dias): <b>{idade[0].carrinhos + idade[1].carrinhos}</b></div>
                <div style={{ fontSize: '.74rem', color: '#64748b' }}>Carrinhos vazios (sem valor) não entram na conta.</div>
              </div>
            </Secao>
          </div>
          <Secao titulo="Carrinhos abandonados por escola" sub="Lista para contato e recuperação." excel={<BotaoExcel onClick={() => baixarExcel(nomeArq('carrinhos-abandonados'), [{ nome: 'Carrinhos', linhas: linhasCarrinhos(car, agora) }, { nome: 'Por escola', linhas: linhasEscolas(escolas.filter(e => e.abandonados)) }])} />}>
            <div style={{ overflowX: 'auto', maxHeight: 440 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 720 }}>
                <thead><tr>{['Escola', 'Responsável', 'Itens', 'Valor', 'Criado', 'Dias parado'].map(h => <th key={h} style={cab}>{h}</th>)}</tr></thead>
                <tbody>{[...car].sort((a, b) => (a.escola ?? '').localeCompare(b.escola ?? '', 'pt-BR') || b.total - a.total).map(k => {
                  const dias = Math.max(0, Math.floor((agora - Date.parse(k.atualizado_em_eskolare ?? k.criado_em)) / 864e5))
                  return <tr key={k.uid}><td style={{ ...cel, fontWeight: 600, color: NAVY }}>{k.escola ?? 'Sem escola'}</td><td style={cel}>{k.responsavel ?? '-'}</td><td style={cel}>{k.itens}</td><td style={cel}>{fmtMoeda(k.total)}</td>
                    <td style={cel}>{fmtData(k.criado_em.slice(0, 10))}</td><td style={{ ...cel, color: dias > 30 ? VERMELHO : dias > 7 ? LARANJA : VERDE, fontWeight: 700 }}>{dias}</td></tr>
                })}</tbody>
              </table>
              {car.length === 0 && <Vazio t="Nenhum carrinho abandonado no filtro." />}
            </div>
          </Secao>
        </>)}

        {aba === 'cancelamentos' && (<>
          <Secao titulo="Cancelamento por escola" sub="Taxa = cancelados ÷ pedidos da escola." excel={<BotaoExcel onClick={() => baixarExcel(nomeArq('cancelamentos'), [{ nome: 'Pedidos', linhas: linhasCancelamentos(ped) }, { nome: 'Por escola', linhas: linhasEscolas(escolas.filter(e => e.cancelados || e.recusados)) }])} />}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 640 }}>
                <thead><tr>{['Escola', 'Pedidos', 'Cancelados', 'Taxa', 'Recusados'].map(h => <th key={h} style={cab}>{h}</th>)}</tr></thead>
                <tbody>{[...escolas].filter(e => e.cancelados || e.recusados).sort((a, b) => b.cancelados - a.cancelados).map(e => (
                  <tr key={e.escola}><td style={{ ...cel, fontWeight: 600, color: NAVY }}>{e.escola}</td><td style={cel}>{e.pedidos}</td><td style={cel}>{e.cancelados}</td>
                    <td style={{ ...cel, fontWeight: 700, color: (e.taxaCancelamento ?? 0) > 0.15 ? VERMELHO : '#334155' }}>{fmtPct(e.taxaCancelamento)}</td><td style={cel}>{e.recusados}</td></tr>
                ))}</tbody>
              </table>
            </div>
          </Secao>
          <Secao titulo="Pedidos cancelados, recusados e reembolsados" sub={`${linhasCancelamentos(ped).length} pedido(s)`} excel={<BotaoExcel onClick={() => baixarExcel(nomeArq('pedidos-cancelados'), [{ nome: 'Pedidos', linhas: linhasCancelamentos(ped) }])} />}>
            <div style={{ overflowX: 'auto', maxHeight: 420 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 820 }}>
                <thead><tr>{['Escola', 'Responsável', 'Aluno', 'Pedido', 'Data', 'Valor', 'Situação', 'Reembolso'].map(h => <th key={h} style={cab}>{h}</th>)}</tr></thead>
                <tbody>{ped.filter(p => ehCancelado(p) || p.status === 'payment-denied' || p.reembolsado > 0).slice(0, 200).map(p => (
                  <tr key={p.numero}><td style={{ ...cel, fontWeight: 600, color: NAVY }}>{p.escola}</td><td style={cel}>{p.responsavel ?? '-'}</td><td style={cel}>{p.aluno ?? '-'}</td><td style={cel}>{p.numero}</td>
                    <td style={cel}>{fmtData(p.criado_em.slice(0, 10))}</td><td style={cel}>{fmtMoeda(p.total)}</td>
                    <td style={cel}><span style={{ color: COR_PEDIDO[p.status] ?? CINZA, fontWeight: 700, fontSize: '.74rem' }}>{ROTULO_PEDIDO[p.status] ?? p.status}</span></td><td style={cel}>{p.reembolsado ? fmtMoeda(p.reembolsado) : '-'}</td></tr>
                ))}</tbody>
              </table>
            </div>
          </Secao>
        </>)}
      </>)}

      {colar && (
        <div onClick={() => setColar(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,27,51,.55)', zIndex: 50, display: 'grid', placeItems: 'center', padding: 16 }}>
          <div onClick={e => e.stopPropagation()} style={{ ...card, width: 'min(640px, 100%)', padding: '1.3rem' }}>
            <h2 style={{ margin: 0, color: NAVY, fontSize: '1.05rem' }}>Atualizar dados das lojas da Eskolare</h2>
            <ol style={{ fontSize: '.8rem', color: '#475569', lineHeight: 1.6, paddingLeft: '1.1rem' }}>
              <li>Abra a Eskolare logado (eskolare.com/sellers/fundacao-cidade-viva).</li>
              <li>No Console do navegador (F12), rode o script <b>scripts/eskolare-coletar-pedidos.js</b>. Ele copia o resultado.</li>
              <li>Cole aqui e envie.</li>
            </ol>
            <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={7} placeholder='{"fonte":"raspagem","pedidos":[...],"carrinhos":[...],"meta":{...}}' style={{ ...campo, width: '100%', fontFamily: 'monospace', fontSize: '.72rem' }} />
            {msg && <div style={{ marginTop: 8, fontSize: '.8rem', color: msg.ok ? VERDE : '#b91c1c' }}>{msg.t}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
              <button onClick={() => setColar(false)} style={{ ...campo, cursor: 'pointer' }}>Fechar</button>
              <button onClick={enviar} disabled={enviando || !texto.trim()} style={{ ...campo, background: NAVY, color: '#fff', border: 'none', cursor: 'pointer', fontWeight: 700, opacity: enviando || !texto.trim() ? .5 : 1 }}>{enviando ? 'Enviando…' : 'Enviar'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
