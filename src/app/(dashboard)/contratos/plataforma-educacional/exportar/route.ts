import { NextResponse } from 'next/server'
import * as XLSX from 'xlsx'
import { createAdminClient } from '@/lib/supabase/admin'
import { exigirComercial } from '@/lib/eskolare-servidor'
import { STATUS_TEXTO, acaoTexto, type Pessoa, type StatusCadastro } from '@/lib/cpp'

export const dynamic = 'force-dynamic'

// Planilha: uma linha por pessoa. Sem ?id traz todas as escolas; com ?id traz só a escola daquele cadastro.
export async function GET(req: Request) {
  const u = await exigirComercial()
  if (!u) return new NextResponse('Sem permissão', { status: 403 })
  const id = new URL(req.url).searchParams.get('id')
  if (id && !/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse('Inválido', { status: 400 })
  const admin = createAdminClient()
  let q = admin.from('cpp_cadastros').select('id, escola_id, status, responsavel, series_alunos')
  if (id) q = q.eq('id', id)
  const { data: cads } = await q
  const ids = (cads ?? []).map(c => c.id)
  const [{ data: escolas }, { data: ps }] = await Promise.all([
    admin.from('escolas').select('id, nome, cnpj').in('id', (cads ?? []).map(c => c.escola_id)),
    ids.length ? admin.from('cpp_pessoas').select('*').in('cadastro_id', ids).limit(20000) : Promise.resolve({ data: [] as Pessoa[] }),
  ])
  const esc = new Map((escolas ?? []).map(e => [e.id, e]))
  const rotuloPapel = (x: string | null) => x === 'gestor' ? 'Gestor' : x === 'professor' ? 'Professor' : ''
  const linhas: Record<string, string>[] = []
  for (const c of cads ?? []) {
    const e = esc.get(c.escola_id)
    for (const p of ((ps ?? []) as Pessoa[]).filter(x => x.cadastro_id === c.id)) {
      if (p.origem === 'nova' && !p.nome && !p.email) continue
      linhas.push({
        'Escola': e?.nome ?? '', 'CNPJ': e?.cnpj ?? '', 'Situação do cadastro': STATUS_TEXTO[c.status as StatusCadastro] ?? c.status, 'Enviado por': c.responsavel ?? '',
        'Já cadastrado?': p.origem === 'existente' ? 'Sim' : 'Novo',
        'Nome': p.nome, 'E-mail': p.email, 'E-mail novo': p.email_novo ?? '',
        'Acesso': rotuloPapel(p.origem === 'nova' ? p.papel_novo : p.papel_atual), 'Novo acesso': p.origem === 'existente' ? rotuloPapel(p.papel_novo) : '',
        'Série': p.curriculos ?? '', 'Cargo': p.cargo ?? '', 'O que fazer': acaoTexto(p),
      })
    }
  }
  const seriesLinhas: Record<string, string | number>[] = []
  for (const c of cads ?? []) {
    const e = esc.get(c.escola_id)
    for (const [serie, alunos] of Object.entries((c.series_alunos ?? {}) as Record<string, number | null>)) {
      seriesLinhas.push({ 'Escola': e?.nome ?? '', 'CNPJ': e?.cnpj ?? '', 'Série': serie, 'Alunos': alunos ?? '' })
    }
  }
  const ws = XLSX.utils.json_to_sheet(linhas.length ? linhas : [{ Escola: '' }])
  ws['!cols'] = [34, 18, 26, 12, 12, 30, 34, 30, 12, 12, 40, 22, 34].map(wch => ({ wch }))
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Cadastro')
  const ws2 = XLSX.utils.json_to_sheet(seriesLinhas.length ? seriesLinhas : [{ Escola: '' }])
  ws2['!cols'] = [34, 18, 14, 10].map(wch => ({ wch }))
  XLSX.utils.book_append_sheet(wb, ws2, 'Séries e alunos')
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="cadastro-plataforma-educacional${id ? '' : '-todas-escolas'}.xlsx"`, 'Cache-Control': 'no-store',
    },
  })
}
