import { SERIES, TIPOS_KIT, alunos, precoTexto, totalAlunos, valorEstimado } from '@/lib/reajustes-campos'
import { carregarReajustes } from '@/lib/reajustes-dados'
import { createClient } from '@/lib/supabase/server'
import { abaDeLinhas, respostaXlsx } from '@/lib/exportar-xlsx'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Exportação em Excel de qualquer lista do site. Só entram tabelas desta lista (nada de usuários, senhas ou logs).
// Quem baixa precisa estar logado; as regras de acesso do banco (RLS) continuam valendo.
interface Recurso { tabela: string; arquivo: string; aba: string; ordem?: string | null; primeiras?: string[]; especial?: 'reajustes' }

const RECURSOS: Record<string, Recurso> = {
  escolas:            { tabela: 'escolas',                    arquivo: 'Escolas',                  aba: 'Escolas', ordem: 'nome', primeiras: ['nome', 'cnpj', 'cidade', 'estado'] },
  escolas_resumo:     { tabela: 'escolas_resumo',             arquivo: 'Escolas_Resumo',           aba: 'Escolas', ordem: null },
  registros:          { tabela: 'registros',                  arquivo: 'Registros',                aba: 'Registros' },
  contratos:          { tabela: 'contratos',                  arquivo: 'Contratos_Paideia',        aba: 'Contratos' },
  contratos_ingles:   { tabela: 'contratos_bilinguismo',      arquivo: 'Contratos_Bilinguismo',    aba: 'Contratos' },
  amostras:           { tabela: 'solicitacoes_amostras',      arquivo: 'Solicitacoes_de_Amostras', aba: 'Amostras' },
  agenda:             { tabela: 'agenda_eventos',             arquivo: 'Agenda',                   aba: 'Eventos' },
  transcricoes:       { tabela: 'transcricoes_reunioes',      arquivo: 'Transcricoes_de_Reunioes', aba: 'Transcrições' },
  briefing:           { tabela: 'marketing_briefing_respostas', arquivo: 'Respostas_Briefing',     aba: 'Respostas' },
  arquivos_contratos: { tabela: 'contratos_arquivos',         arquivo: 'Arquivos_de_Contratos',    aba: 'Arquivos' },
  aditivos:           { tabela: 'contratos_aditivos',         arquivo: 'Aditivos',                 aba: 'Aditivos' },
  reajustes:          { tabela: 'contratos_reajustes',        arquivo: 'Reajustes_2027',           aba: 'Reajustes 2027', ordem: 'ordem', especial: 'reajustes' },
  bilingue_escolas:   { tabela: 'contratos_bilingue_escolas', arquivo: 'Escolas_do_Bilinguismo',   aba: 'Escolas', ordem: 'ordem' },
}

async function lerTudo(supabase: Awaited<ReturnType<typeof createClient>>, tabela: string, ordem: string | null | undefined) {
  const linhas: Record<string, any>[] = []
  for (let de = 0; ; de += 1000) {
    let q = supabase.from(tabela).select('*').range(de, de + 999)
    if (ordem !== null) q = q.order(ordem ?? 'id')
    const { data, error } = await q
    if (error) {
      // sem coluna de ordenação (ex.: visão): tenta de novo sem ordenar
      if (ordem !== null && de === 0) return lerTudo(supabase, tabela, null)
      return { erro: error.message, linhas }
    }
    linhas.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  return { erro: null as string | null, linhas }
}

export async function GET(req: Request, { params }: { params: Promise<{ recurso: string }> }) {
  const { recurso } = await params
  if (recurso === 'b2b_escolas') return Response.redirect(new URL('/contratos/b2b/exportar', req.url), 307)   // lote B2B tem exportação própria, na ordem das colunas da ficha
  const r = RECURSOS[recurso]
  if (!r) return new Response('Lista não encontrada', { status: 404 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return new Response('Não autorizado', { status: 401 })

  if (recurso === 'reajustes') return exportarReajustes(supabase)

  const { erro, linhas } = await lerTudo(supabase, r.tabela, r.ordem)
  if (erro) return new Response(erro, { status: 500 })

  // Linhas ligadas a uma escola ganham o nome e o CNPJ dela nas primeiras colunas
  const ids = [...new Set(linhas.map(l => l.escola_id).filter(Boolean))] as string[]
  if (ids.length) {
    const mapa = new Map<string, { nome: string; cnpj: string | null }>()
    for (let i = 0; i < ids.length; i += 100) {
      const { data } = await supabase.from('escolas').select('id, nome, cnpj').in('id', ids.slice(i, i + 100))
      for (const e of data ?? []) mapa.set(e.id, e)
    }
    for (const l of linhas) {
      const e = mapa.get(l.escola_id)
      if (e) { l.escola_nome = e.nome; l.escola_cnpj = e.cnpj }
    }
  }

  const rotulosExtra: Record<string, string> = {}

  const primeiras = [...(r.primeiras ?? []), 'escola_nome', 'escola_cnpj']
  return respostaXlsx(r.arquivo, [{ nome: r.aba, ws: abaDeLinhas(linhas, primeiras, rotulosExtra) }])
}

// Reajustes 2027: uma linha por escola juntando as tabelas por tema (escola, alunos, preços, pagamento, aditivo) e as colunas criadas pelo usuário.
async function exportarReajustes(supabase: Awaited<ReturnType<typeof createClient>>) {
  const [{ erro, linhas }, { data: cols }] = await Promise.all([
    carregarReajustes(supabase),
    supabase.from('contratos_reajustes_colunas').select('id, rotulo').order('ordem'),
  ])
  if (erro) return new Response(erro, { status: 500 })
  const rotulos: Record<string, string> = {}
  const dmy = (d: string | null) => (d ? d.split('-').reverse().join('/') : '')
  const rows = linhas.map(l => {
    const o: Record<string, any> = {
      escola: l.escola, categoria: l.categoria ?? '', modelo: l.modelo ?? '',
    }
    rotulos.escola = 'Escola'; rotulos.categoria = 'Categoria'; rotulos.modelo = 'Modelo contratual'
    for (const s of SERIES) { o[`alunos_${s.id}`] = alunos(l, s.id) ?? ''; rotulos[`alunos_${s.id}`] = `Alunos ${s.longo}` }
    o.alunos_total = totalAlunos(l); rotulos.alunos_total = 'Total de alunos'
    for (const t of TIPOS_KIT) for (const s of SERIES) { const k = `preco_${t.id}_${s.id}`; o[k] = precoTexto(l, t.id, s.id); rotulos[k] = `${t.rotulo} · ${s.longo}` }
    o.valor_estimado = valorEstimado(l).total; rotulos.valor_estimado = 'Valor estimado (kit completo)'
    const p = l.pagamento
    Object.assign(o, { parcelamento: p.parcelamento ?? '', primeira_parcela: dmy(p.primeira_parcela) || (p.primeira_parcela_obs ?? ''), vencimento: p.vencimento ?? '', valor_parcela: p.valor_parcela ?? '', valor_contrato: p.valor_contrato ?? '',
      email_aditivo: l.aditivo.email ?? '', aditivo_enviado: l.aditivo.enviado == null ? '' : l.aditivo.enviado ? 'sim' : 'não', aditivo_data_envio: dmy(l.aditivo.data_envio), observacoes: l.observacoes ?? '' })
    Object.assign(rotulos, { parcelamento: 'Parcelamento', primeira_parcela: '1ª parcela', vencimento: 'Vencimento', valor_parcela: 'Valor da parcela', valor_contrato: 'Valor do contrato (informado)',
      email_aditivo: 'E-mail do aditivo', aditivo_enviado: 'Aditivo enviado?', aditivo_data_envio: 'Data do envio do aditivo', observacoes: 'Observações' })
    for (const c of cols ?? []) { o[`extra_${c.id}`] = l.extras?.[c.id] ?? ''; rotulos[`extra_${c.id}`] = c.rotulo }
    return o
  })
  return respostaXlsx('Reajustes_2027', [{ nome: 'Reajustes 2027', ws: abaDeLinhas(rows, ['escola'], rotulos) }])
}
