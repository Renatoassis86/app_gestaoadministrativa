// Coleta das vendas B2B direto da API da Eskolare (caminho "API"). Hoje a coleta roda por raspagem (scripts/eskolare-coletar-vendas.js),
// que usa os MESMOS endpoints a partir da aba logada. Quando houver uma chave de API do vendedor, basta chamar coletarDaApi() numa rota agendada.
// Ainda não foi exercitado no servidor: depende de ESKOLARE_API_TOKEN, que hoje só existe como sessão do navegador.
import type { PayloadSync } from './vendas-b2b-sync.ts'
import { alocarRealizado } from './vendas-b2b-sync.ts'
import type { Parcela } from './vendas-b2b.ts'

export const ESKOLARE_BASE = 'https://api.eskolare.com/api/sellers/fundacao-cidade-viva/'

type AcordoApi = { code: string; cycle: number; status: string; type: string; plannedStudents: number; plannedSales: string; performedStudents: number; performedSales: string; partnership: { displayName?: string; institution?: { displayName?: string } } }
type PedidoApi = { orderNumber: string; orderTotal: string; status: string }
type ContratoApi = { orderNumber: string; templateLabel: string }
type ModeloApi = { label: string; paymentTemplates: { referenceDate: string; pricePercent: string }[] }

export type EntradaApi = {
  acordos: AcordoApi[]
  pedidosPorAcordo: Record<string, PedidoApi[]>
  contratos: ContratoApi[]
  modelos: ModeloApi[]
}

const cent = (v: number) => Math.round(v * 100)

/** Transforma as respostas da Eskolare no formato da rota de sincronização. Pura, testável. */
export function montarPayload(e: EntradaApi, fonte: PayloadSync['fonte']): PayloadSync {
  const modelos = new Map(e.modelos.map(m => [m.label, m]))
  const acordos: PayloadSync['acordos'] = []
  const parcelas: Parcela[] = []
  for (const a of e.acordos.filter(x => x.type === 'b2b')) {
    const pedidos = (e.pedidosPorAcordo[a.code] ?? []).filter(p => p.status !== 'canceled')
    const pedido = pedidos[0] ?? null
    const valor = Number(a.plannedSales)
    acordos.push({
      codigo: a.code, escola: a.partnership.institution?.displayName ?? a.partnership.displayName ?? a.code, ciclo: a.cycle,
      status_acordo: a.status, alunos_previstos: a.plannedStudents, alunos_realizados: a.performedStudents,
      valor_contratado: valor, valor_realizado: Number(a.performedSales), pedido_numero: pedido?.orderNumber ?? null, pedido_status: pedido?.status ?? null,
    })
    const modelo = pedido ? modelos.get(e.contratos.find(c => c.orderNumber === pedido.orderNumber)?.templateLabel ?? '') : undefined
    if (!pedido || !modelo) continue
    const total = Number(pedido.orderTotal)
    const datas = [...modelo.paymentTemplates].sort((x, y) => x.referenceDate.localeCompare(y.referenceDate))
    let somado = 0
    const base: Parcela[] = datas.map((d, i) => {
      const ultima = i === datas.length - 1
      const v = ultima ? (cent(total) - somado) / 100 : Math.round(total * Number(d.pricePercent) * 100) / 100
      somado += cent(v)
      return { acordo_codigo: a.code, numero: i + 1, vencimento: d.referenceDate.slice(0, 10), valor_previsto: v, valor_pago: 0, pago_em: null, cancelada: false }
    })
    parcelas.push(...alocarRealizado(base, Number(a.performedSales)))
  }
  return { fonte, acordos, parcelas }
}

/** Busca tudo na API e devolve o payload. `token` é o token do vendedor (Authorization: Token ...). */
export async function coletarDaApi(token: string, fonte: PayloadSync['fonte'] = 'api', f: typeof fetch = fetch): Promise<PayloadSync> {
  const H = { Authorization: `Token ${token}` }
  const get = async <T,>(p: string): Promise<T> => {
    const r = await f(ESKOLARE_BASE + p, { headers: H })
    if (!r.ok) throw new Error(`Eskolare ${r.status} em ${p}`)
    return r.json() as Promise<T>
  }
  const acordos = (await get<{ results: AcordoApi[] }>('sales-agreements/?limit=200')).results
  const contratos = (await get<{ results: ContratoApi[] }>('contracts/?limit=200')).results
  const lista = (await get<{ results: { uid: string; label: string }[] }>('contracts/templates/?limit=200')).results
  const modelos = await Promise.all(lista.map(m => get<ModeloApi>(`contracts/templates/${m.uid}/`)))
  const pedidosPorAcordo: Record<string, PedidoApi[]> = {}
  for (const a of acordos.filter(x => x.type === 'b2b')) pedidosPorAcordo[a.code] = (await get<{ results: PedidoApi[] }>(`sales-agreements/${a.code}/orders/?limit=50`)).results
  return montarPayload({ acordos, pedidosPorAcordo, contratos, modelos }, fonte)
}
