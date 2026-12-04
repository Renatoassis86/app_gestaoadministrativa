import { createClient } from '@/lib/supabase/server'
import { carregarB2B } from '@/lib/b2b-escolas-dados'
import { abaDeLinhas, respostaXlsx } from '@/lib/exportar-xlsx'
import { BLOCOS, calcular, fmtData, percentualPreenchido, type Campo } from '@/lib/b2b-escolas'

export const dynamic = 'force-dynamic'

// Lote em Excel: uma linha por escola, colunas na ordem dos blocos da ficha (1 a 11), seguidas dos cálculos.
const valorExcel = (c: Campo, v: unknown): string | number => {
  if (v == null) return ''
  if (c.tipo === 'data') return fmtData(String(v))
  if (c.tipo === 'simnao') return v === true ? 'sim' : v === false ? 'não' : ''
  return typeof v === 'number' ? v : String(v)
}
export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return new Response('Não autorizado', { status: 401 })
  const { erro, registros } = await carregarB2B(supabase)
  if (erro) return new Response(erro, { status: 500 })
  const rotulos: Record<string, string> = {}
  const linhas = registros.slice().sort((a, b) => (a.numero ?? 999) - (b.numero ?? 999)).map(r => {
    const o: Record<string, string | number> = {}
    for (const b of BLOCOS) for (const c of b.campos) {
      const k = `${b.id}__${c.chave}`; rotulos[k] = `${b.titulo.replace(/^\d+\. /, '')} · ${c.rotulo}`
      o[k] = c.tipo === 'arquivo' ? (r.contrato_anexado ? 'sim' : 'não') : valorExcel(c, r[c.chave])
    }
    const calc = calcular(r)
    Object.assign(o, { calc_total: calc.totalKits, calc_valor: calc.valorPedido, calc_dif: calc.diferenca ?? '', calc_parcela: calc.valorParcela ?? '', calc_pct: `${percentualPreenchido(r)}%`, calc_conferir: (r.a_conferir ?? []).length })
    Object.assign(rotulos, { calc_total: 'Cálculo · Total de kits', calc_valor: 'Cálculo · Valor do pedido', calc_dif: 'Cálculo · Diferença para o contrato', calc_parcela: 'Cálculo · Valor de cada parcela', calc_pct: 'Cálculo · % preenchido', calc_conferir: 'Campos a conferir' })
    return o
  })
  return respostaXlsx('Escolas_B2B_Eskolare_2027', [{ nome: 'Escolas_B2B', ws: abaDeLinhas(linhas, [], rotulos) }])
}
