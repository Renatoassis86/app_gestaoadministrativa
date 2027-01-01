// Baixa um arquivo Excel (.xlsx) a partir de linhas já calculadas na tela. Uma aba por quadro.
export type AbaExcel = { nome: string; linhas: Record<string, string | number>[] }

export async function baixarExcel(arquivo: string, abas: AbaExcel[]) {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  const usados = new Set<string>()
  for (const aba of abas) {
    const linhas = aba.linhas.length ? aba.linhas : [{ Aviso: 'Sem dados no filtro atual' }]
    const ws = XLSX.utils.json_to_sheet(linhas)
    const cols = Object.keys(linhas[0])
    ws['!cols'] = cols.map(c => ({ wch: Math.min(48, Math.max(c.length + 2, ...linhas.slice(0, 200).map(l => String(l[c] ?? '').length + 2))) }))
    let nome = aba.nome.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31).trim() || 'Dados'
    for (let i = 2; usados.has(nome.toLowerCase()); i++) nome = `${nome.slice(0, 28)} ${i}`
    usados.add(nome.toLowerCase())
    XLSX.utils.book_append_sheet(wb, ws, nome)
  }
  XLSX.writeFile(wb, arquivo.endsWith('.xlsx') ? arquivo : `${arquivo}.xlsx`)
}
