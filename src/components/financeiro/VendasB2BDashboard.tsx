'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { baixarExcel } from '@/lib/excel-download'
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  FILTROS_VAZIOS, ROTULO_SITUACAO, ROTULO_STATUS, filtrar, fmtData, fmtMes, fmtMoeda, fmtPct, hojeBrasilia, porEscola, porMes, porStatus, resumir, statusParcela,
  type Acordo, type Filtros, type LinhaEscola, type Parcela, type StatusParcela,
} from '@/lib/vendas-b2b'

const NAVY = '#0f1b33', OURO = '#b08d4c', VERDE = '#15803d', VERMELHO = '#dc2626', AZUL = '#1d4ed8', CINZA = '#94a3b8'
const COR_STATUS: Record<StatusParcela, string> = { paga: VERDE, parcial: '#65a30d', a_vencer: AZUL, atrasada: VERMELHO, cancelada: CINZA }
const COR_SITUACAO: Record<LinhaEscola['situacao'], { fg: string; bg: string }> = {
  sem_pedido: { fg: '#475569', bg: '#f1f5f9' }, aguardando: { fg: '#1d4ed8', bg: '#eff6ff' }, em_dia: { fg: '#15803d', bg: '#f0fdf4' }, atrasada: { fg: '#b91c1c', bg: '#fef2f2' }, quitada: { fg: '#166534', bg: '#dcfce7' },
}
const card: React.CSSProperties = { background: '#fff', border: '1px solid #e8edf4', borderRadius: 16, boxShadow: '0 1px 2px rgba(15,27,51,.04)' }
const campo: React.CSSProperties = { padding: '.5rem .75rem', border: '1px solid #e2e8f0', borderRadius: 10, fontSize: '.8rem', background: '#fff', color: '#334155', fontFamily: 'inherit' }
const cab: React.CSSProperties = { padding: '.65rem .9rem', fontSize: '.64rem', fontWeight: 700, letterSpacing: '.09em', textTransform: 'uppercase', color: '#94a3b8', textAlign: 'left', whiteSpace: 'nowrap', borderBottom: '1px solid #eef2f7' }
const cel: React.CSSProperties = { padding: '.8rem .9rem', borderBottom: '1px solid #f1f5f9', fontSize: '.82rem', verticalAlign: 'middle' }

type Props = { acordos: Acordo[]; parcelas: Parcela[]; ultimaSync: { fonte: string; iniciado_em: string; ok: boolean; erro: string | null } | null }

function Kpi({ rotulo, valor, nota, destaque, cor }: { rotulo: string; valor: string; nota?: string; destaque?: boolean; cor?: string }) {
  return (
    <div style={{ ...card, padding: '1rem 1.1rem', borderTop: `3px solid ${destaque ? OURO : '#e8edf4'}`, minWidth: 0 }}>
      <div style={{ fontSize: '.64rem', fontWeight: 700, letterSpacing: '.1em', color: '#94a3b8', textTransform: 'uppercase' }}>{rotulo}</div>
      <div style={{ fontSize: '1.3rem', fontWeight: 800, color: cor ?? NAVY, marginTop: 4, lineHeight: 1.15 }}>{valor}</div>
      {nota && <div style={{ fontSize: '.72rem', color: '#64748b', marginTop: 4 }}>{nota}</div>}
    </div>
  )
}

const eixo = (v: number) => v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1).replace('.', ',')} mi` : v >= 1000 ? `${Math.round(v / 1000)} mil` : String(v)

const Secao = ({ titulo, sub, children, direita }: { titulo: string; sub?: string; children: React.ReactNode; direita?: React.ReactNode }) => (
  <section style={{ ...card, padding: '1.1rem 1.2rem' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 10 }}>
      <div><h2 style={{ margin: 0, fontSize: '.95rem', color: NAVY }}>{titulo}</h2>{sub && <div style={{ fontSize: '.74rem', color: '#64748b', marginTop: 2 }}>{sub}</div>}</div>{direita}
    </div>{children}
  </section>
)

export function VendasB2BDashboard({ acordos, parcelas, ultimaSync }: Props) {
  const router = useRouter()
  const hoje = useMemo(() => hojeBrasilia(), [])
  const [f, setF] = useState<Filtros>(FILTROS_VAZIOS)
  const [abrirEscolas, setAbrirEscolas] = useState(false)
  const [colar, setColar] = useState(false)
  const [texto, setTexto] = useState(''); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null); const [enviando, setEnviando] = useState(false)

  const { acordos: ac, parcelas: pa } = useMemo(() => filtrar(acordos, parcelas, f, hoje), [acordos, parcelas, f, hoje])
  const r = useMemo(() => resumir(ac, pa, hoje), [ac, pa, hoje])
  const meses = useMemo(() => porMes(pa).map(m => ({ ...m, rotulo: fmtMes(m.mes) })), [pa])
  const escolas = useMemo(() => porEscola(ac, pa, hoje), [ac, pa, hoje])
  const status = useMemo(() => porStatus(pa, hoje), [pa, hoje])
  const proximas = useMemo(() => pa.filter(p => !p.cancelada && statusParcela(p, hoje) !== 'paga').sort((a, b) => a.vencimento.localeCompare(b.vencimento)).slice(0, 8), [pa, hoje])
  const nomes = useMemo(() => new Map(acordos.map(a => [a.codigo, a.escola])), [acordos])
  const estimado = acordos.some(a => a.fonte !== 'carga' && a.valor_realizado > 0)
  const grafEscolas = escolas.filter(e => e.contratado > 0).map(e => ({ nome: e.escola.length > 36 ? e.escola.slice(0, 35) + '…' : e.escola, realizado: e.realizado, aReceber: Math.max(e.contratado - e.realizado, 0) }))
  const pendentes = acordos.filter(a => a.status_acordo !== 'active')

  const set = (p: Partial<Filtros>) => setF(x => ({ ...x, ...p }))
  const filtrado = JSON.stringify(f) !== JSON.stringify(FILTROS_VAZIOS)
  const alternaStatus = (s: StatusParcela) => set({ status: f.status.includes(s) ? f.status.filter(x => x !== s) : [...f.status, s] })
  const alternaEscola = (c: string) => set({ escolas: f.escolas.includes(c) ? f.escolas.filter(x => x !== c) : [...f.escolas, c] })

  const exportar = () => baixarExcel(`vendas-b2b-${hoje}`, [
    { nome: 'Parcelas', linhas: pa.map(p => ({ Escola: nomes.get(p.acordo_codigo) ?? '', Acordo: p.acordo_codigo, Parcela: p.numero, Vencimento: fmtData(p.vencimento), 'Previsto (R$)': p.valor_previsto, 'Pago (R$)': p.valor_pago, Situação: ROTULO_STATUS[statusParcela(p, hoje)] })) },
    { nome: 'Por escola', linhas: escolas.map(e => ({ Escola: e.escola, Acordo: e.codigo, Alunos: e.alunos, 'Contratado (R$)': e.contratado, 'Previsto até hoje (R$)': e.previstoAteHoje, 'Realizado (R$)': e.realizado, 'Recebido (%)': Math.round(e.percentualRecebido * 1000) / 10, Parcelas: e.parcelas, Pagas: e.pagas, 'Próximo vencimento': e.proximoVencimento ? fmtData(e.proximoVencimento) : '', Situação: ROTULO_SITUACAO[e.situacao] })) },
    { nome: 'Por mês', linhas: meses.map(m => ({ Mês: m.rotulo, 'Previsto (R$)': m.previsto, 'Realizado (R$)': m.realizado, 'Previsto acumulado (R$)': m.previstoAcum, 'Realizado acumulado (R$)': m.realizadoAcum })) },
    { nome: 'Situação das parcelas', linhas: status.map(s => ({ Situação: ROTULO_STATUS[s.status], Parcelas: s.quantidade, 'Valor (R$)': s.valor })) },
  ])

  const enviar = async () => {
    setEnviando(true); setMsg(null)
    try {
      const res = await fetch('/api/vendas-b2b/sincronizar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: texto })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setMsg({ ok: false, t: j.error ?? `Erro ${res.status}` }); return }
      setMsg({ ok: true, t: `Atualizado: ${j.acordos} acordos e ${j.parcelas} parcelas.` }); setTexto(''); router.refresh()
    } catch { setMsg({ ok: false, t: 'Não foi possível enviar.' }) } finally { setEnviando(false) }
  }

  const ader = r.aderencia
  const corAder = ader === null ? NAVY : ader >= 0.95 ? VERDE : ader >= 0.8 ? '#b45309' : VERMELHO

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {/* Cabeçalho */}
      <div style={{ ...card, padding: '1.2rem 1.4rem', background: `linear-gradient(135deg, ${NAVY}, #1b2f55)`, color: '#fff', border: 'none' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: '.66rem', letterSpacing: '.2em', color: '#d9c08a', fontWeight: 700 }}>FINANCEIRO · ESKOLARE · CICLO 2027</div>
            <h1 style={{ margin: '4px 0 2px', fontSize: '1.5rem' }}>Vendas B2B: previsto x realizado</h1>
            <div style={{ fontSize: '.78rem', opacity: .8 }}>
              Posição de {fmtData(hoje)}. {ultimaSync ? `Última atualização: ${new Date(ultimaSync.iniciado_em).toLocaleString('pt-BR')} (${ultimaSync.fonte}${ultimaSync.ok ? '' : ', com erro'}).` : 'Dados da carga inicial; ainda sem sincronização com a Eskolare.'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button onClick={() => { setColar(true); setMsg(null) }} style={{ ...campo, background: OURO, color: '#fff', border: 'none', fontWeight: 700, cursor: 'pointer' }}>Atualizar dados</button>
            <button onClick={exportar} style={{ ...campo, background: 'rgba(255,255,255,.12)', color: '#fff', border: '1px solid rgba(255,255,255,.3)', cursor: 'pointer' }}>⬇ Baixar Excel</button>
          </div>
        </div>
      </div>

      {/* Filtros */}
      <div style={{ ...card, padding: '.9rem 1.1rem', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <input value={f.busca} onChange={e => set({ busca: e.target.value })} placeholder="Buscar escola ou código" style={{ ...campo, minWidth: 210 }} />
        <div style={{ position: 'relative' }}>
          <button onClick={() => setAbrirEscolas(o => !o)} style={{ ...campo, cursor: 'pointer' }}>{f.escolas.length ? `${f.escolas.length} escola(s)` : 'Todas as escolas'} ▾</button>
          {abrirEscolas && (
            <div style={{ position: 'absolute', zIndex: 20, top: 40, left: 0, width: 290, maxHeight: 300, overflow: 'auto', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, boxShadow: '0 10px 30px rgba(15,27,51,.15)', padding: 8 }}>
              {acordos.filter(a => f.incluirPendentes || a.status_acordo === 'active').map(a => (
                <label key={a.codigo} style={{ display: 'flex', gap: 8, padding: '5px 6px', fontSize: '.8rem', cursor: 'pointer', alignItems: 'center' }}>
                  <input type="checkbox" checked={f.escolas.includes(a.codigo)} onChange={() => alternaEscola(a.codigo)} />{a.escola}
                </label>
              ))}
              <button onClick={() => { set({ escolas: [] }); setAbrirEscolas(false) }} style={{ ...campo, width: '100%', marginTop: 6, cursor: 'pointer' }}>Limpar seleção</button>
            </div>
          )}
        </div>
        <label style={{ fontSize: '.75rem', color: '#64748b' }}>Vencimento de <input type="date" value={f.de} onChange={e => set({ de: e.target.value })} style={campo} /></label>
        <label style={{ fontSize: '.75rem', color: '#64748b' }}>até <input type="date" value={f.ate} onChange={e => set({ ate: e.target.value })} style={campo} /></label>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {(['a_vencer', 'atrasada', 'parcial', 'paga'] as StatusParcela[]).map(s => (
            <button key={s} onClick={() => alternaStatus(s)} style={{ ...campo, cursor: 'pointer', padding: '.4rem .7rem', borderColor: f.status.includes(s) ? COR_STATUS[s] : '#e2e8f0', color: f.status.includes(s) ? '#fff' : '#334155', background: f.status.includes(s) ? COR_STATUS[s] : '#fff', fontWeight: 600 }}>{ROTULO_STATUS[s]}</button>
          ))}
        </div>
        {pendentes.length > 0 && <label style={{ fontSize: '.78rem', color: '#475569', display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={f.incluirPendentes} onChange={e => set({ incluirPendentes: e.target.checked })} />Incluir acordos pendentes ({pendentes.length})</label>}
        {filtrado && <button onClick={() => setF(FILTROS_VAZIOS)} style={{ ...campo, cursor: 'pointer', color: '#b91c1c' }}>Limpar filtros</button>}
      </div>

      {/* Indicadores */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
        <Kpi rotulo="Contratado" valor={fmtMoeda(r.contratado)} nota={`${r.escolas} escolas · ${r.alunos.toLocaleString('pt-BR')} alunos`} destaque />
        <Kpi rotulo="Previsto até hoje" valor={fmtMoeda(r.previstoAteHoje)} nota="Parcelas já vencidas" destaque />
        <Kpi rotulo="Realizado" valor={fmtMoeda(r.realizado)} nota={`${fmtPct(r.percentualRecebido)} do contratado`} cor={VERDE} destaque />
        <Kpi rotulo="Aderência" valor={fmtPct(ader)} nota={ader === null ? 'Nenhuma parcela venceu ainda' : 'Realizado ÷ previsto até hoje'} cor={corAder} destaque />
        <Kpi rotulo="Em atraso" valor={fmtMoeda(r.emAtraso)} nota={`${r.parcelasAtrasadas} parcela(s)`} cor={r.emAtraso > 0 ? VERMELHO : NAVY} />
        <Kpi rotulo="A vencer em 30 dias" valor={fmtMoeda(r.aVencer30)} />
        <Kpi rotulo="A receber (total)" valor={fmtMoeda(r.aReceber)} nota={`${r.parcelas - r.parcelasPagas} de ${r.parcelas} parcelas abertas`} />
        <Kpi rotulo="Ticket por aluno" valor={fmtMoeda(r.ticketAluno)} />
      </div>

      {estimado && <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 12, padding: '.7rem 1rem', fontSize: '.78rem', color: '#92400e' }}>O pagamento por parcela é estimado: a Eskolare informa o total recebido de cada acordo e o app aplica da parcela mais antiga para a mais nova.</div>}

      {/* Gráficos */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 16 }}>
        <Secao titulo="Previsto x realizado por mês" sub="Colunas: valor do mês. Linhas: acumulado.">
          <div style={{ height: 300 }}>
            <ResponsiveContainer>
              <ComposedChart data={meses} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
                <XAxis dataKey="rotulo" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis yAxisId="m" tick={{ fontSize: 11 }} tickFormatter={v => eixo(Number(v))} tickLine={false} axisLine={false} width={56} />
                <YAxis yAxisId="a" orientation="right" tick={{ fontSize: 11 }} tickFormatter={v => eixo(Number(v))} tickLine={false} axisLine={false} width={56} />
                <Tooltip formatter={(v) => fmtMoeda(Number(v))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar yAxisId="m" dataKey="previsto" name="Previsto" fill={OURO} radius={[4, 4, 0, 0]} />
                <Bar yAxisId="m" dataKey="realizado" name="Realizado" fill={VERDE} radius={[4, 4, 0, 0]} />
                <Line yAxisId="a" dataKey="previstoAcum" name="Previsto acumulado" stroke={NAVY} strokeWidth={2} dot={false} />
                <Line yAxisId="a" dataKey="realizadoAcum" name="Realizado acumulado" stroke="#16a34a" strokeWidth={2} strokeDasharray="5 4" dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Secao>
        <Secao titulo="Situação das parcelas" sub="Quantidade de parcelas por situação.">
          <div style={{ height: 300, display: 'grid', gridTemplateColumns: '1fr 1fr', alignItems: 'center' }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie data={status} dataKey="quantidade" nameKey="status" innerRadius={55} outerRadius={95} paddingAngle={2}>
                  {status.map(s => <Cell key={s.status} fill={COR_STATUS[s.status]} />)}
                </Pie>
                <Tooltip formatter={(v, _n, p) => [`${v} parcelas · ${fmtMoeda((p.payload as { valor: number }).valor)}`, ROTULO_STATUS[(p.payload as { status: StatusParcela }).status]]} />
              </PieChart>
            </ResponsiveContainer>
            <div style={{ display: 'grid', gap: 8 }}>
              {status.map(s => (
                <div key={s.status} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '.8rem' }}>
                  <span style={{ width: 10, height: 10, borderRadius: 3, background: COR_STATUS[s.status] }} />
                  <span style={{ flex: 1 }}>{ROTULO_STATUS[s.status]}</span><b>{s.quantidade}</b>
                </div>
              ))}
              {status.length === 0 && <span style={{ fontSize: '.8rem', color: '#94a3b8' }}>Sem parcelas no filtro.</span>}
            </div>
          </div>
        </Secao>
      </div>

      <Secao titulo="Contratado por escola" sub="Parte recebida e parte a receber de cada acordo.">
        <div style={{ height: Math.max(240, grafEscolas.length * 30 + 40) }}>
          <ResponsiveContainer>
            <BarChart data={grafEscolas} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={v => eixo(Number(v))} tickLine={false} axisLine={false} />
              <YAxis type="category" dataKey="nome" tick={{ fontSize: 11 }} width={230} tickLine={false} axisLine={false} />
              <Tooltip formatter={(v) => fmtMoeda(Number(v))} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="realizado" name="Recebido" stackId="a" fill={VERDE} />
              <Bar dataKey="aReceber" name="A receber" stackId="a" fill={NAVY} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Secao>

      {/* Tabela por escola */}
      <Secao titulo="Acompanhamento por escola" sub={`${escolas.length} escola(s) no filtro`} direita={<button onClick={exportar} style={{ ...campo, cursor: 'pointer', fontWeight: 700, color: VERDE, borderColor: '#bbf7d0', background: '#f0fdf4' }}>⬇ Baixar Excel</button>}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 900 }}>
            <thead><tr>{['Escola', 'Alunos', 'Contratado', 'Previsto até hoje', 'Realizado', 'Recebido', 'Parcelas', 'Próx. vencimento', 'Situação'].map(h => <th key={h} style={cab}>{h}</th>)}</tr></thead>
            <tbody>
              {escolas.map(e => (
                <tr key={e.codigo}>
                  <td style={{ ...cel, fontWeight: 600, color: NAVY }}>{e.escola}<div style={{ fontSize: '.68rem', color: '#94a3b8', fontWeight: 400 }}>{e.codigo}</div></td>
                  <td style={cel}>{e.alunos}</td>
                  <td style={cel}>{fmtMoeda(e.contratado)}</td>
                  <td style={cel}>{fmtMoeda(e.previstoAteHoje)}</td>
                  <td style={{ ...cel, color: VERDE, fontWeight: 600 }}>{fmtMoeda(e.realizado)}</td>
                  <td style={{ ...cel, minWidth: 130 }}>
                    <div style={{ height: 7, background: '#eef2f7', borderRadius: 4, overflow: 'hidden' }}><div style={{ width: `${Math.min(e.percentualRecebido * 100, 100)}%`, height: '100%', background: VERDE }} /></div>
                    <div style={{ fontSize: '.7rem', color: '#64748b', marginTop: 3 }}>{fmtPct(e.percentualRecebido)}</div>
                  </td>
                  <td style={cel}>{e.pagas}/{e.parcelas}</td>
                  <td style={cel}>{e.proximoVencimento ? fmtData(e.proximoVencimento) : '-'}</td>
                  <td style={cel}><span style={{ fontSize: '.72rem', fontWeight: 700, padding: '.25rem .6rem', borderRadius: 99, color: COR_SITUACAO[e.situacao].fg, background: COR_SITUACAO[e.situacao].bg, whiteSpace: 'nowrap' }}>{ROTULO_SITUACAO[e.situacao]}</span></td>
                </tr>
              ))}
              {escolas.length === 0 && <tr><td colSpan={9} style={{ ...cel, textAlign: 'center', color: '#94a3b8' }}>Nenhuma escola no filtro.</td></tr>}
            </tbody>
          </table>
        </div>
      </Secao>

      <Secao titulo="Próximos vencimentos" sub="As 8 próximas parcelas em aberto no filtro.">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
          {proximas.map(p => {
            const s = statusParcela(p, hoje)
            return (
              <div key={p.acordo_codigo + p.numero} style={{ border: '1px solid #eef2f7', borderLeft: `4px solid ${COR_STATUS[s]}`, borderRadius: 10, padding: '.6rem .8rem' }}>
                <div style={{ fontSize: '.78rem', fontWeight: 700, color: NAVY }}>{nomes.get(p.acordo_codigo)}</div>
                <div style={{ fontSize: '.72rem', color: '#64748b' }}>Parcela {p.numero} · vence {fmtData(p.vencimento)}</div>
                <div style={{ fontSize: '.95rem', fontWeight: 800, marginTop: 2 }}>{fmtMoeda(p.valor_previsto - p.valor_pago)}</div>
              </div>
            )
          })}
          {proximas.length === 0 && <span style={{ fontSize: '.8rem', color: '#94a3b8' }}>Sem parcelas em aberto no filtro.</span>}
        </div>
      </Secao>

      {/* Atualizar dados */}
      {colar && (
        <div onClick={() => setColar(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,27,51,.55)', zIndex: 50, display: 'grid', placeItems: 'center', padding: 16 }}>
          <div onClick={e => e.stopPropagation()} style={{ ...card, width: 'min(640px, 100%)', padding: '1.3rem' }}>
            <h2 style={{ margin: 0, color: NAVY, fontSize: '1.05rem' }}>Atualizar dados da Eskolare</h2>
            <ol style={{ fontSize: '.8rem', color: '#475569', lineHeight: 1.6, paddingLeft: '1.1rem' }}>
              <li>Abra a Eskolare logado (eskolare.com/sellers/fundacao-cidade-viva).</li>
              <li>No Console do navegador (F12), rode o script <b>scripts/eskolare-coletar-vendas.js</b>. Ele copia o resultado.</li>
              <li>Cole aqui e envie.</li>
            </ol>
            <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={7} placeholder='{"fonte":"raspagem","acordos":[...],"parcelas":[...]}' style={{ ...campo, width: '100%', fontFamily: 'monospace', fontSize: '.72rem' }} />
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
