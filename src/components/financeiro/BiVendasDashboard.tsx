'use client'

import { useEffect, useRef, useState, type ReactElement } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from 'recharts'
import { baixarExcel } from '@/lib/excel-download'
import {
  linhasBoletos, linhasBoletosEscola, linhasBoletosMes, linhasCarrinhosIdade, linhasEscolasB2C, linhasFamilias, linhasFamiliasEscola, linhasInsights, linhasKits, linhasPagamento, linhasRegua,
  type BiVendas, type Pendencia,
} from '@/lib/bi-vendas'
import { fmtMoeda, fmtMoedaCurta, fmtMes, ROTULO_STATUS } from '@/lib/vendas-b2b'
import s from './BiVendas.module.css'

const NAVY = '#0f1b33', OURO = '#b08d4c', AREIA = '#e6dcc4'
const pct = (v: number | null, c = 1) => (v === null ? 'sem base' : `${(v * 100).toFixed(c).replace('.', ',')}%`)
const num = (v: number) => v.toLocaleString('pt-BR')
const dataBR = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')


// Mede a largura do contêiner e entrega ao gráfico com tamanho explícito (funciona em qualquer tela, inclusive após girar o aparelho).
function Grafico({ altura = 230, children }: { altura?: number; children: (largura: number, altura: number) => ReactElement }) {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ler = () => setW(Math.floor(el.clientWidth))
    ler()
    const ro = new ResizeObserver(ler)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return <div ref={ref} className={s.graf} style={{ height: altura }}>{w > 0 && children(w, altura)}</div>
}

function BotaoExcel({ onClick, rotulo = 'Baixar Excel' }: { onClick: () => void | Promise<void>; rotulo?: string }) {
  const [ocupado, setOcupado] = useState(false)
  return <button className={s.btnExcel} disabled={ocupado} onClick={async () => { setOcupado(true); try { await onClick() } finally { setOcupado(false) } }}>{ocupado ? 'Gerando…' : `⬇ ${rotulo}`}</button>
}

function Kpi({ rotulo, valor, nota, progresso, destaque }: { rotulo: string; valor: string; nota?: string; progresso?: number; destaque?: boolean }) {
  return (
    <div className={`${s.kpi} ${destaque ? s.kpiDestaque : ''}`}>
      <div className={s.kpiRot}>{rotulo}</div>
      <div className={s.kpiVal}>{valor}</div>
      {nota && <div className={s.kpiNota}>{nota}</div>}
      {progresso !== undefined && <div className={s.trilha} role="progressbar" aria-valuenow={Math.round(progresso * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.min(Math.max(progresso, 0), 1) * 100}%` }} /></div>}
    </div>
  )
}

function Secao({ id, titulo, sub, acao, children }: { id: string; titulo: string; sub?: string; acao?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className={s.secao}>
      <div className={s.secCab}>
        <div><h2 className={s.secTit}>{titulo}</h2>{sub && <div className={s.secSub}>{sub}</div>}</div>
        {acao}
      </div>
      {children}
    </section>
  )
}

export function BiVendasDashboard({ bi, pendencias, pendenciasPosicao, atualizadoB2C, atualizadoB2B }: { bi: BiVendas; pendencias: Pendencia[]; pendenciasPosicao: string; atualizadoB2C: string | null; atualizadoB2B: string | null }) {
  const [filtroBoleto, setFiltroBoleto] = useState<'todos' | 'vencidos' | 'a_vencer' | 'pagos'>('todos')
  const [escolaAberta, setEscolaAberta] = useState<string | null>(null)
  const reguaB2C = bi.regua.filter(l => l.canal === 'B2C')
  const maxPrev = Math.max(...reguaB2C.map(l => l.previsto), 1)
  const faltaB2C = Math.max(bi.b2c.previsto - bi.b2c.vendido, 0)
  const totalIdade = bi.idade.reduce((t, i) => t + i.carrinhos, 0)
  const CORES_IDADE = ['#15803d', '#65a30d', '#b45309', '#94a3b8']
  const CORES_MEIO = [NAVY, OURO, '#64748b', '#cbd5e1']
  const maxParc = Math.max(...bi.parcelas.map(p => p.pedidos), 1), maxKit = Math.max(...bi.kits.map(k => k.quantidade), 1)
  const bol = bi.boletos, rb = bol.resumo
  const boletosVisiveis = bol.lista.filter(x => filtroBoleto === 'todos' || (filtroBoleto === 'vencidos' && x.status === 'atrasada') || (filtroBoleto === 'pagos' && x.status === 'paga') || (filtroBoleto === 'a_vencer' && (x.status === 'a_vencer' || x.status === 'parcial')))
  const COR_STATUS: Record<string, string> = { paga: '#15803d', atrasada: '#b91c1c', a_vencer: '#64748b', parcial: '#b45309', cancelada: '#94a3b8' }
  const nomeArquivo = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

  const excelTudo = () => baixarExcel('bi-vendas-eskolare-2027', [
    { nome: 'B2C previsto x vendido', linhas: linhasRegua({ ...bi, regua: reguaB2C }) }, { nome: 'B2C por escola', linhas: linhasEscolasB2C(bi) }, { nome: 'Famílias que compraram', linhas: linhasFamilias(bi) },
    { nome: 'B2B boletos', linhas: linhasBoletos(bi) }, { nome: 'B2B por escola', linhas: linhasBoletosEscola(bi) }, { nome: 'B2B por mês', linhas: linhasBoletosMes(bi) },
    { nome: 'Carrinhos por idade', linhas: linhasCarrinhosIdade(bi) },
    { nome: 'Kits por série', linhas: linhasKits(bi) }, { nome: 'Pagamento', linhas: linhasPagamento(bi) },
    { nome: 'Insights', linhas: linhasInsights(bi) }, { nome: 'Sem acordo e motivos', linhas: pendencias.map(p => ({ Escola: p.escola, Motivo: p.motivo })) },
  ])

  return (
    <div className={s.raiz}>
      <header className={s.hero}>
        <div>
          <div className={s.kicker}>Gestão financeira · Vendas Eskolare · Ciclo 2027</div>
          <h1 className={s.titulo}>BI de vendas: lojas das escolas e boletos</h1>
          <div className={s.meta}>Posição de {dataBR(bi.hoje)}. B2C atualizado em {atualizadoB2C ?? 'data não informada'}; B2B em {atualizadoB2B ?? 'data não informada'}. {bi.total.acordos} acordos ativos, {num(bi.total.alunos)} alunos previstos. Acesso restrito a gerente e supervisor.</div>
        </div>
        <div className={s.acoes}><BotaoExcel rotulo="Excel com tudo" onClick={excelTudo} /></div>
      </header>

      <nav className={s.nav} aria-label="Seções do BI">
        <a href="#visao">Visão executiva</a><a href="#regua">Régua B2C</a><a href="#b2c">B2C</a><a href="#b2b">B2B boletos</a><a href="#familias">Famílias</a><a href="#insights">Insights</a><a href="#pendencias">Sem acordo</a>
      </nav>

      <div id="visao" className={s.grupoTit}>B2C · lojas das escolas (famílias compram pelo site)</div>
      <div className={s.kpis}>
        <Kpi destaque rotulo="Previsto nos acordos" valor={fmtMoeda(bi.b2c.previsto)} nota={`${bi.b2c.acordos} escolas · ${num(bi.b2c.alunos)} alunos previstos`} />
        <Kpi destaque rotulo="Vendido até hoje" valor={fmtMoeda(bi.b2c.vendido)} nota={`${pct(bi.b2c.pct)} do previsto`} progresso={bi.b2c.pct} />
        <Kpi rotulo="Alunos que compraram" valor={`${num(bi.b2c.alunosComprados)} de ${num(bi.b2c.alunos)}`} nota={pct(bi.b2c.alunos ? bi.b2c.alunosComprados / bi.b2c.alunos : null) + ' dos alunos previstos'} progresso={bi.b2c.alunos ? bi.b2c.alunosComprados / bi.b2c.alunos : 0} />
        <Kpi rotulo="Falta vender" valor={fmtMoedaCurta(faltaB2C)} nota="Previsto menos vendido" />
        <Kpi rotulo="Carrinhos abertos" valor={fmtMoeda(bi.funil.valorCarrinhos)} nota={`${num(bi.funil.carrinhos)} carrinhos · conversão ${pct(bi.funil.conversao)}`} />
      </div>

      <div className={s.grupoTit}>B2B · escolas que pagam por boleto</div>
      <div className={s.kpis}>
        <Kpi destaque rotulo="Contratado" valor={fmtMoeda(rb.contratado)} nota={`${bi.b2b.acordos} escolas · ${num(rb.total)} boletos`} />
        <Kpi destaque rotulo="Recebido (pago)" valor={fmtMoeda(rb.recebido)} nota={`${rb.pagas} de ${rb.total} boletos pagos`} progresso={rb.contratado ? rb.recebido / rb.contratado : 0} />
        <Kpi rotulo="Vencido em aberto" valor={fmtMoeda(rb.emAtraso)} nota={rb.atrasadas ? `${rb.atrasadas} boletos vencidos` : 'Nenhum boleto vencido'} />
        <Kpi rotulo="A vencer em 30 dias" valor={fmtMoeda(rb.aVencer30)} nota={bi.b2b.primeiraParcela ? `1ª parcela em ${dataBR(bi.b2b.primeiraParcela)}` : undefined} />
        <Kpi rotulo="A vencer no ano" valor={fmtMoeda(rb.aVencer)} nota={`${rb.aVencerQtd} boletos`} />
      </div>

      <Secao id="regua" titulo="Régua B2C: alunos e vendas por escola" sub="Barra clara é o previsto no acordo. Barra escura é o vendido (faturado). Abaixo de cada escola, quantos alunos já compraram. O B2B tem quadro próprio, de boletos, mais abaixo."
        acao={<BotaoExcel onClick={() => baixarExcel('regua-b2c', [{ nome: 'Régua B2C', linhas: linhasRegua({ ...bi, regua: reguaB2C }) }])} />}>
        {!bi.temAcordosB2C && <div className={s.nota}>Os acordos B2C ainda não foram coletados. Em Financeiro › Verba, use “Atualizar dados” com o coletor da Eskolare para trazer previsto e vendido por escola.</div>}
        <div className={s.regua}>
          {reguaB2C.length === 0 && <div className={s.vazio}>Sem acordos B2C.</div>}
          {reguaB2C.map(l => (
            <div key={l.escola} className={s.rLinha}>
              <div className={s.rNome}>{l.escola}<small>{num(l.alunosRealizados)} de {num(l.alunosPrevistos)} alunos compraram</small></div>
              <div className={s.rBarra} style={{ width: `${Math.max(l.previsto / maxPrev, 0.12) * 100}%` }} title={`Previsto ${fmtMoeda(l.previsto)}`}>
                <i style={{ width: `${Math.min(l.pct, 1) * 100}%` }} />
              </div>
              <div className={s.rVal}><b>{fmtMoeda(l.vendido)}</b> de {fmtMoeda(l.previsto)} · {pct(l.pct)}</div>
            </div>
          ))}
        </div>
        <div className={s.legenda}><span style={{ ['--c' as string]: AREIA }}>Previsto</span><span style={{ ['--c' as string]: NAVY }}>Vendido</span>
          <span>Total B2C: {fmtMoeda(bi.b2c.vendido)} de {fmtMoeda(bi.b2c.previsto)}</span></div>
      </Secao>

      <Secao id="b2c" titulo="B2C: famílias, carrinhos e pagamento" sub={`Pedidos do ciclo 2027 nas lojas das escolas. ${num(bi.b2c.pedidos)} pedidos, ${num(bi.b2c.familias)} famílias${bi.b2c.ticket ? `, ticket médio ${fmtMoeda(bi.b2c.ticket)}` : ''}.`}>
        <div className={s.grade2}>
          <div className={s.bloco}>
            <h3 className={s.blocoTit}>Funil de conversão</h3>
            <div className={s.funil}>
              <div className={s.fPasso}><span>Alunos previstos nos acordos</span><b>{num(bi.funil.alunosPrevistos)}</b></div>
              <div className={s.fPasso} style={{ background: '#243a66', width: `${Math.min(Math.max(bi.funil.alunosComprados / Math.max(bi.funil.alunosPrevistos, 1), .2), 1) * 100}%`, minWidth: 'min(100%, 220px)' }}><span>Alunos com compra</span><b>{num(bi.funil.alunosComprados)}</b></div>
              <div className={s.fPasso} style={{ background: OURO, width: `${Math.min(Math.max(bi.funil.pedidos / Math.max(bi.funil.alunosPrevistos, 1), .2), 1) * 100}%`, minWidth: 'min(100%, 200px)' }}><span>Pedidos gerados</span><b>{num(bi.funil.pedidos)}</b></div>
            </div>
            <table className={s.tabTexto}><tbody>
              <tr><td>Penetração de alunos</td><td>{pct(bi.funil.alunosPrevistos ? bi.funil.alunosComprados / bi.funil.alunosPrevistos : null)}</td></tr>
              <tr><td>Conversão (vendas ÷ vendas + carrinhos)</td><td>{pct(bi.funil.conversao)}</td></tr>
              <tr><td>Falta vender no B2C</td><td>{fmtMoeda(faltaB2C)}</td></tr>
            </tbody></table>
          </div>
          <div className={s.bloco}>
            <h3 className={s.blocoTit}>Carrinhos abertos por tempo parado</h3>
            <div className={s.pilha} role="img" aria-label="Carrinhos por faixa de tempo">{bi.idade.map((i, n) => <i key={i.faixa} title={`${i.faixa}: ${i.carrinhos}`} style={{ width: `${totalIdade ? (i.carrinhos / totalIdade) * 100 : 0}%`, background: CORES_IDADE[n] }} />)}</div>
            <table className={s.tabTexto}><tbody>{bi.idade.map((i, n) => <tr key={i.faixa}><td><span className={s.ponto} style={{ ['--c' as string]: CORES_IDADE[n] }} />{i.faixa}</td><td>{num(i.carrinhos)} · {fmtMoeda(i.valor)}</td></tr>)}</tbody></table>
            <div className={s.secSub} style={{ marginTop: '.5rem' }}>Quanto mais recente, maior a chance de recuperar. Os nomes ficam na aba Carrinhos do Financeiro B2C.</div>
          </div>
          <div className={s.bloco}>
            <h3 className={s.blocoTit}>Vendas por dia</h3>
            {bi.dias.length < 2 ? <div className={s.vazio}>Poucos dias com venda.</div> : (
              <Grafico>{(w, h) => (
                <AreaChart width={w} height={h} data={bi.dias.map(d => ({ ...d, rot: dataBR(d.dia).slice(0, 5) }))} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                  <defs><linearGradient id="gArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={OURO} stopOpacity={.45} /><stop offset="100%" stopColor={OURO} stopOpacity={0} /></linearGradient></defs>
                  <CartesianGrid stroke="#ece7da" vertical={false} />
                  <XAxis dataKey="rot" tick={{ fontSize: 10, fill: '#64748b' }} interval="preserveStartEnd" minTickGap={18} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748b' }} width={48} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)} mil` : String(v))} />
                  <Tooltip formatter={(v) => fmtMoeda(Number(v))} labelFormatter={(l) => `Dia ${l}`} />
                  <Area isAnimationActive={false} type="monotone" dataKey="valor" name="Vendido" stroke={OURO} strokeWidth={2.5} fill="url(#gArea)" />
                </AreaChart>)}</Grafico>)}
          </div>
          <div className={s.bloco}>
            <h3 className={s.blocoTit}>Meio de pagamento e parcelas</h3>
            <div className={s.pilha} role="img" aria-label="Meios de pagamento">{bi.meios.map((m, n) => <i key={m.meio} title={`${m.meio}: ${pct(m.pct)}`} style={{ width: `${m.pct * 100}%`, background: CORES_MEIO[n % CORES_MEIO.length] }} />)}</div>
            <table className={s.tabTexto}><tbody>{bi.meios.map((m, n) => <tr key={m.meio}><td><span className={s.ponto} style={{ ['--c' as string]: CORES_MEIO[n % CORES_MEIO.length] }} />{m.meio}</td><td>{pct(m.pct)} · {num(m.pedidos)} pedidos</td></tr>)}</tbody></table>
            <div className={s.colunas} aria-label="Parcelas no cartão">{bi.parcelas.map(p => <div key={p.rotulo} className={s.col}><span>{pct(p.pct, 0)}</span><i style={{ height: `${(p.pedidos / maxParc) * 100}%` }} /><em>{p.rotulo}</em></div>)}</div>
          </div>
          <div className={s.bloco}>
            <h3 className={s.blocoTit}>Kits vendidos por série (controle de livros)</h3>
            {bi.kits.length === 0 ? <div className={s.vazio}>Sem kits.</div> : <div className={s.colunas} aria-label="Kits por série">{bi.kits.map(k => <div key={k.kit} className={s.col}><span>{k.quantidade}</span><i style={{ height: `${(k.quantidade / maxKit) * 100}%` }} /><em>{k.kit.replace('Infantil ', 'Inf. ')}</em></div>)}</div>}
          </div>
          <div className={s.bloco}>
            <h3 className={s.blocoTit}>Cancelamentos</h3>
            <table className={s.tabTexto}><tbody>
              <tr><td>Pedidos cancelados</td><td>{num(bi.cancel.cancelados)} · {fmtMoeda(bi.cancel.valor)}</td></tr>
              <tr><td>Taxa de cancelamento</td><td>{pct(bi.cancel.taxa)}</td></tr>
              <tr><td>Pagamentos recusados</td><td>{num(bi.cancel.recusados)}</td></tr>
              <tr><td>Reembolsado</td><td>{fmtMoeda(bi.cancel.reembolsado)}</td></tr>
            </tbody></table>
          </div>
        </div>
        <div style={{ marginTop: '1rem' }} className={s.tw}>
          <table className={s.tab}>
            <thead><tr><th>Escola</th><th className={s.d}>Pedidos</th><th className={s.d}>Vendido</th><th className={s.d}>Carrinhos</th><th className={s.d}>Valor em carrinhos</th><th className={s.d}>Conversão</th><th className={s.d}>Cancelados</th></tr></thead>
            <tbody>{bi.escolasB2C.map(l => <tr key={l.escola}><td><b>{l.escola || 'Sem escola'}</b></td><td className={s.d}>{num(l.pedidos)}</td><td className={s.d}>{fmtMoeda(l.valor)}</td><td className={s.d}>{num(l.abandonados)}</td><td className={s.d}>{fmtMoeda(l.valorAbandonado)}</td><td className={s.d}>{pct(l.conversao)}</td><td className={s.d}>{num(l.cancelados)}</td></tr>)}</tbody>
          </table>
        </div>
        <div style={{ marginTop: '.6rem' }}><BotaoExcel onClick={() => baixarExcel('b2c-por-escola', [{ nome: 'B2C por escola', linhas: linhasEscolasB2C(bi) }])} /></div>
      </Secao>

      <Secao id="b2b" titulo="B2B: boletos a vencer e pagos" sub={`${bi.b2b.acordos} escolas, ${fmtMoeda(rb.contratado)} contratados em ${num(rb.total)} boletos.${bi.b2b.primeiraParcela ? ` Primeira parcela em ${dataBR(bi.b2b.primeiraParcela)}.` : ''} Cada boleto passa a “pago” quando a baixa entra na Eskolare e a coleta é atualizada.`}
        acao={<BotaoExcel onClick={() => baixarExcel('b2b-boletos', [{ nome: 'Boletos', linhas: linhasBoletos(bi) }, { nome: 'Por escola', linhas: linhasBoletosEscola(bi) }, { nome: 'Por mês', linhas: linhasBoletosMes(bi) }])} />}>
        <h3 className={s.blocoTit}>Por mês de vencimento</h3>
        <Grafico altura={250}>{(w, h) => (
          <BarChart width={w} height={h} data={bol.meses.map(m => ({ ...m, rot: fmtMes(m.mes) }))} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#ece7da" vertical={false} />
            <XAxis dataKey="rot" tick={{ fontSize: 10, fill: '#64748b' }} interval={0} />
            <YAxis tick={{ fontSize: 10, fill: '#64748b' }} width={48} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)} mil` : String(v))} />
            <Tooltip formatter={(v) => fmtMoeda(Number(v))} />
            <Bar isAnimationActive={false} stackId="m" dataKey="pago" name="Pago" fill="#15803d" />
            <Bar isAnimationActive={false} stackId="m" dataKey="emAtraso" name="Vencido" fill="#b91c1c" />
            <Bar isAnimationActive={false} stackId="m" dataKey="aVencer" name="A vencer" fill={AREIA} radius={[4, 4, 0, 0]} />
            <Legend iconType="square" wrapperStyle={{ fontSize: 11 }} />
          </BarChart>)}</Grafico>

        <h3 className={s.blocoTit} style={{ marginTop: '1.2rem' }}>Por escola</h3>
        <div className={s.tw}>
          <table className={s.tab}>
            <thead><tr><th>Escola</th><th className={s.d}>Contratado</th><th className={s.d}>Pago</th><th className={s.d}>Vencido</th><th className={s.d}>A vencer</th><th className={s.d}>Próximo boleto</th><th className={s.d}>Parcelas pagas</th></tr></thead>
            <tbody>{bol.escolas.map(e => (
              <tr key={e.escola}><td><b>{e.escola}</b></td><td className={s.d}>{fmtMoeda(e.contratado)}</td><td className={s.d}>{fmtMoeda(e.pago)}</td>
                <td className={s.d} style={{ color: e.emAtraso > 0 ? '#b91c1c' : undefined, fontWeight: e.emAtraso > 0 ? 700 : undefined }}>{fmtMoeda(e.emAtraso)}</td>
                <td className={s.d}>{fmtMoeda(e.aVencer)}</td><td className={s.d}>{e.proximoVenc ? `${dataBR(e.proximoVenc)} · ${fmtMoeda(e.proximoValor)}` : '—'}</td><td className={s.d}>{e.pagas}/{e.total}</td></tr>))}</tbody>
          </table>
        </div>

        <div className={s.soTela}>
        <h3 className={s.blocoTit} style={{ marginTop: '1.2rem' }}>Todos os boletos</h3>
        <div className={s.chips} role="group" aria-label="Filtrar boletos" style={{ marginBottom: '.6rem' }}>
          {([['todos', 'Todos'], ['vencidos', 'Vencidos'], ['a_vencer', 'A vencer'], ['pagos', 'Pagos']] as const).map(([k, r]) => <button key={k} className={`${s.chip} ${filtroBoleto === k ? s.chipOn : ''}`} onClick={() => setFiltroBoleto(k)}>{r}</button>)}
        </div>
        <div className={s.tw} style={{ maxHeight: 420, overflowY: 'auto' }}>
          <table className={s.tab}>
            <thead><tr><th>Escola</th><th className={s.d}>Parcela</th><th className={s.d}>Vencimento</th><th className={s.d}>Valor</th><th className={s.d}>Pago</th><th>Situação</th></tr></thead>
            <tbody>
              {boletosVisiveis.length === 0 && <tr><td colSpan={6} className={s.vazio}>Nenhum boleto neste filtro.</td></tr>}
              {boletosVisiveis.map(x => (
                <tr key={`${x.codigo}-${x.numero}`}><td><b>{x.escola}</b></td><td className={s.d}>{x.numero}/{x.total}</td><td className={s.d}>{dataBR(x.vencimento)}</td><td className={s.d}>{fmtMoeda(x.valor)}</td>
                  <td className={s.d}>{x.pago > 0 ? `${fmtMoeda(x.pago)}${x.pagoEm ? ` em ${dataBR(x.pagoEm)}` : ''}` : '—'}</td>
                  <td><span style={{ color: COR_STATUS[x.status], fontWeight: 700 }}>● {ROTULO_STATUS[x.status]}</span></td></tr>))}
            </tbody>
          </table>
        </div>
        </div>
      </Secao>

      <Secao id="familias" titulo="Famílias que compraram, por escola" sub="Clique na escola para ver os responsáveis que já compraram, com aluno, kits, valor e data. O Excel de cada escola sai sempre com a lista atual."
        acao={<BotaoExcel rotulo="Excel de todas as escolas" onClick={() => baixarExcel('familias-que-compraram', [{ nome: 'Todas as escolas', linhas: linhasFamilias(bi) }])} />}>
        {bi.familias.length === 0 && <div className={s.vazio}>Ainda não há compras.</div>}
        <div className={s.famLista}>
          {bi.familias.map(f => {
            const aberta = escolaAberta === f.escola
            return (
              <div key={f.escola} className={s.famItem}>
                <button className={`${s.famCab} ${aberta ? s.famCabOn : ''}`} aria-expanded={aberta} onClick={() => setEscolaAberta(aberta ? null : f.escola)}>
                  <span className={s.famNome}>{f.escola}</span>
                  <span className={s.famNum}>{num(f.familias.length)} famílias · {fmtMoeda(f.total)}</span>
                  <span className={s.famSeta} aria-hidden>{aberta ? '▴' : '▾'}</span>
                </button>
                {aberta && (
                  <div className={s.famCorpo}>
                    <div style={{ marginBottom: '.6rem' }}><BotaoExcel rotulo={`Excel de ${f.escola}`} onClick={() => baixarExcel(`familias-${nomeArquivo(f.escola)}`, [{ nome: 'Famílias', linhas: linhasFamiliasEscola(f) }])} /></div>
                    <div className={s.tw}>
                      <table className={s.tab}>
                        <thead><tr><th>Responsável</th><th>Aluno</th><th>Kits</th><th className={s.d}>Pedidos</th><th className={s.d}>Total</th><th className={s.d}>Última compra</th><th>Pagamento</th></tr></thead>
                        <tbody>{f.familias.map(x => (
                          <tr key={x.responsavel}><td><b>{x.responsavel}</b></td><td>{x.alunos || '—'}</td><td>{x.kits || '—'}</td><td className={s.d}>{x.pedidos}</td><td className={s.d}>{fmtMoeda(x.total)}</td><td className={s.d}>{dataBR(x.ultima)}</td><td>{x.pagamento}</td></tr>))}</tbody>
                      </table>
                    </div>
                  </div>)}
              </div>)
          })}
        </div>
      </Secao>

      <Secao id="insights" titulo="Insights para intervenção" sub="Leituras calculadas com os dados atuais, para apoiar as escolas em vendas, gestão e controle de livros."
        acao={<BotaoExcel onClick={() => baixarExcel('insights-vendas', [{ nome: 'Insights', linhas: linhasInsights(bi) }])} />}>
        <div className={s.insights}>
          {bi.insights.map(i => (
            <article key={i.titulo} className={`${s.insight} ${i.tom === 'atencao' ? s.tAtencao : i.tom === 'oportunidade' ? s.tOportunidade : ''}`}>
              <div className={s.tag}>{i.tom === 'atencao' ? 'Atenção' : i.tom === 'oportunidade' ? 'Oportunidade' : 'Leitura'}</div>
              <h3>{i.titulo}</h3><p>{i.texto}</p>
            </article>
          ))}
        </div>
      </Secao>

      <Secao id="pendencias" titulo="Escolas sem acordo e motivos" sub={`Posição de ${pendenciasPosicao}. Só entra aqui o que tem motivo conhecido; o restante aguarda contrato ou aditivo.`}
        acao={<BotaoExcel onClick={() => baixarExcel('sem-acordo-motivos', [{ nome: 'Sem acordo', linhas: pendencias.map(p => ({ Escola: p.escola, Motivo: p.motivo })) }])} />}>
        <div className={s.tw}><table className={s.tab}><thead><tr><th>Escola</th><th>Situação e motivo</th></tr></thead>
          <tbody>{pendencias.map(p => <tr key={p.escola}><td style={{ minWidth: 160 }}><b>{p.escola}</b></td><td>{p.motivo}</td></tr>)}</tbody></table></div>
        <p className={s.nota} style={{ marginTop: '.9rem' }}>Fontes: acordos e vendas por escola da Eskolare (Financeiro › Verba), pedidos, carrinhos e pagamentos do Financeiro B2C, carteira e parcelas do Financeiro B2B. Os nomes das famílias aparecem só no quadro “Famílias que compraram”, restrito a gerente e supervisor.</p>
      </Secao>
    </div>
  )
}
