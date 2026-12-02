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

export async function GET(_req: Request, { params }: { params: Promise<{ recurso: string }> }) {
  const { recurso } = await params
  const r = RECURSOS[recurso]
  if (!r) return new Response('Lista não encontrada', { status: 404 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return new Response('Não autorizado', { status: 401 })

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

  let rotulosExtra: Record<string, string> = {}
  if (r.especial === 'reajustes') {
    const { data: cols } = await supabase.from('contratos_reajustes_colunas').select('id, rotulo').order('ordem')
    for (const c of cols ?? []) rotulosExtra[`extra_${c.id}`] = c.rotulo
    for (const l of linhas) {
      for (const c of cols ?? []) l[`extra_${c.id}`] = l.extras?.[c.id] ?? ''
      delete l.extras
    }
  }

  const primeiras = [...(r.primeiras ?? []), 'escola_nome', 'escola_cnpj']
  return respostaXlsx(r.arquivo, [{ nome: r.aba, ws: abaDeLinhas(linhas, primeiras, rotulosExtra) }])
}
