import * as XLSX from 'xlsx'
import { createClient } from '@/lib/supabase/server'
import { respostaXlsx } from '@/lib/exportar-xlsx'
import dados from '@/lib/fichas-b2b-2027.json'

export const dynamic = 'force-dynamic'

// Fichas B2B 2027 (só o lote a subir para a Eskolare): uma linha por escola, um campo por coluna (valor) e as fontes em uma segunda aba.
export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return new Response('Não autorizado', { status: 401 })

  const lote = dados.escolas.filter(e => e.lote)
  const linhas = lote.map(e => {
    const l: Record<string, string> = { Escola: e.escola, 'Situação 2027': e.status }
    for (const b of e.blocos) for (const [rot, val] of b.campos) l[`${b.titulo.split('. ')[0]}. ${rot}`] = val
    l['Observações / divergências'] = e.nota
    return l
  })
  const ws = XLSX.utils.json_to_sheet(linhas)
  ws['!cols'] = Object.keys(linhas[0]).map(() => ({ wch: 40 }))

  const fontes: Record<string, string>[] = []
  for (const e of lote) for (const b of e.blocos) for (const [rot, val, fonte] of b.campos)
    fontes.push({ Escola: e.escola, Bloco: b.titulo, Campo: rot, Valor: val, Fonte: fonte || (val === 'não tenho' ? 'Não existe na plataforma' : '') })
  const wf = XLSX.utils.json_to_sheet(fontes)
  wf['!cols'] = [{ wch: 36 }, { wch: 26 }, { wch: 34 }, { wch: 70 }, { wch: 60 }]
  return respostaXlsx('Fichas_B2B_Eskolare_2027', [{ nome: 'Fichas B2B 2027', ws }, { nome: 'Campos e fontes', ws: wf }])
}
