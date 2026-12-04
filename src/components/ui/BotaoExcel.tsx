'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'

// Botão "Baixar em Excel" do topo das páginas. Funciona sozinho:
//  1) se a rota tem uma lista completa no banco (RECURSOS abaixo), baixa tudo de lá, com todas as colunas;
//  2) senão, se a página mostra tabelas, baixa o que está nelas (inclusive o conteúdo dos campos editáveis);
//  3) se não há dado nenhum para exportar, o botão não aparece.
const RECURSO_POR_ROTA: Record<string, string> = {
  '/comercial/escolas': 'escolas',
  '/comercial/leads': 'escolas_resumo',
  '/comercial/tabela': 'escolas_resumo',
  '/comercial/pipeline': 'escolas',
  '/comercial/registros': 'registros',
  '/comercial/contratos': 'contratos',
  '/comercial/contratos-ingles': 'contratos_ingles',
  '/comercial/amostras': 'amostras',
  '/agenda': 'agenda',
  '/transcricoes': 'transcricoes',
  '/marketing/respostas': 'briefing',
  '/contratos': 'contratos',
  '/contratos/visao-geral': 'contratos',
  '/contratos/escolas': 'reajustes',
  '/contratos/b2b': 'b2b_escolas',
  '/contratos/reajustes': 'reajustes',
  '/contratos/repositorio': 'arquivos_contratos',
  '/contratos/bilinguismo': 'bilingue_escolas',
  '/contratos/bilinguismo/escolas': 'bilingue_escolas',
  '/contratos/bilinguismo/painel': 'bilingue_escolas',
}
// Telas que já têm o próprio botão de Excel
const JA_TEM = ['/comercial/proposta', '/comercial/cadastro-eskolare', '/leads-banco']

const estilo: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: '.35rem', padding: '.45rem 1rem', borderRadius: 9999,
  background: '#f0fdf4', color: '#15803d', border: '1px solid #86efac', fontSize: '.78rem', fontWeight: 700,
  fontFamily: 'var(--font-montserrat,sans-serif)', textDecoration: 'none', cursor: 'pointer', whiteSpace: 'nowrap',
}

function textoDaCelula(c: HTMLTableCellElement): string | number {
  const campo = c.querySelector('select, textarea, input:not([type=hidden]):not([type=checkbox]):not([type=file])') as HTMLInputElement | HTMLSelectElement | null
  let t = campo ? ((campo as HTMLSelectElement).selectedOptions?.[0]?.text ?? campo.value) : c.innerText
  t = (t ?? '').replace(/\s+/g, ' ').trim()
  return t
}

function tabelasDaPagina(): HTMLTableElement[] {
  const raiz = document.querySelector('main') ?? document.body
  return Array.from(raiz.querySelectorAll('table')).filter(t => t.querySelectorAll('tbody tr, tr').length > 1) as HTMLTableElement[]
}

export default function BotaoExcel() {
  const pathname = usePathname()
  const recurso = RECURSO_POR_ROTA[pathname.replace(/\/$/, '')]
  const [temTabela, setTemTabela] = useState(false)
  const [gerando, setGerando] = useState(false)

  useEffect(() => {
    if (recurso) return
    const ver = () => setTemTabela(tabelasDaPagina().length > 0)
    ver()
    const t = setTimeout(ver, 800)   // tabelas que chegam depois do carregamento
    return () => clearTimeout(t)
  }, [pathname, recurso])

  if (JA_TEM.some(p => pathname.startsWith(p))) return null
  if (recurso) return <a href={`/api/exportar/${recurso}`} download style={estilo}>⬇ Baixar em Excel</a>
  if (!temTabela) return null

  async function baixar() {
    setGerando(true)
    try {
      const XLSX = await import('xlsx')
      const wb = XLSX.utils.book_new()
      tabelasDaPagina().forEach((tb, i) => {
        const linhas = Array.from(tb.querySelectorAll('tr')).map(tr =>
          Array.from(tr.querySelectorAll('th, td')).map(c => textoDaCelula(c as HTMLTableCellElement)))
        const titulo = (tb.closest('section, div')?.querySelector('h2, h3')?.textContent ?? '').trim()
        const ws = XLSX.utils.aoa_to_sheet(linhas.filter(l => l.some(v => v !== '')))
        XLSX.utils.book_append_sheet(wb, ws, (titulo || `Tabela ${i + 1}`).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || `Tabela ${i + 1}`)
      })
      const nome = (document.querySelector('h1')?.textContent ?? 'Dados').trim().replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 40)
      XLSX.writeFile(wb, `${nome}_${new Date().toISOString().slice(0, 10)}.xlsx`)
    } finally { setGerando(false) }
  }
  return <button type="button" onClick={baixar} disabled={gerando} style={estilo}>{gerando ? 'Gerando…' : '⬇ Baixar em Excel'}</button>
}
