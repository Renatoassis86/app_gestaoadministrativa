// Cadastro Plataforma Educacional (Campus Virtual): constantes, tipos e validações compartilhadas.
// Sem imports de projeto, para poder ser usado no servidor e no navegador.

export type Papel = 'gestor' | 'professor'
export type Decisao = 'manter' | 'desligar' | 'trocar_email' | 'mudar_papel'
export type StatusCadastro = 'rascunho' | 'enviado' | 'em_preenchimento' | 'respondido' | 'aplicado'

export const PAPEIS: Record<Papel, { nome: string; resumo: string; pode: string[]; naoPode: string[] }> = {
  gestor: {
    nome: 'Gestor (Equipe da escola)',
    resumo: 'Cuida da escola dentro da plataforma educacional.',
    pode: [
      'Ver Professores, Livros e Matriz da própria escola',
      'Cadastrar, desativar e reativar professores',
      'Dar ou tirar currículos de cada professor',
    ],
    naoPode: ['Ver outras escolas', 'Alterar o que a Cidade Viva liberou para a escola'],
  },
  professor: {
    nome: 'Professor',
    resumo: 'Usa o material pedagógico em sala.',
    pode: ['Abrir os livros e planos de aula dos currículos liberados para ele', 'Acompanhar as formações'],
    naoPode: ['Cadastrar ou desativar pessoas', 'Ver currículos que não foram liberados para ele'],
  },
}

export const DECISOES: Record<Decisao, string> = {
  manter: 'Continua na escola',
  desligar: 'Saiu da escola (desativar acesso)',
  trocar_email: 'Continua, mas com outro e-mail',
  mudar_papel: 'Continua, mas muda o nível de acesso',
}

// Séries do Paideia: do Infantil 2 ao 5º ano do Fundamental. Cada professor tem uma série.
// Disciplinas do Fundamental I (kit Paideia) e currículos do Infantil. O professor não tem acesso a todos os livros: só aos dele.
export const DISCIPLINAS_FUND = ['Português', 'Matemática', 'História', 'Geografia', 'Ciências', 'Artes', 'Música']
export const CURRICULOS_INFANTIL = ['Currículo interdisciplinar', 'Inglês', 'Música']
export const ehInfantil = (serie: string) => serie.startsWith('Infantil')
// O professor pode dar aula em várias séries (ex.: inglês em todos os infantis): as opções são a soma das séries escolhidas.
export function opcoesCurriculo(series: string[]): string[] {
  const inf = series.some(ehInfantil), fund = series.some(s => !ehInfantil(s))
  return [...(inf ? CURRICULOS_INFANTIL : []), ...(fund ? DISCIPLINAS_FUND : [])]
}
export const rotuloCurriculo = (series: string[]) => series.length && series.every(ehInfantil) ? 'Currículo' : series.some(ehInfantil) ? 'Currículo/disciplina' : 'Disciplina'
// Séries e disciplinas/currículos ficam juntos no campo "curriculos" (ex.: "Infantil 2,Infantil 3|Inglês"), sem mudar o banco.
export function lerCurr(v: string | null | undefined): { series: string[]; serie: string; itens: string[] } {
  const [a = '', resto = ''] = String(v ?? '').split('|')
  const series = SERIES.filter(x => a.split(',').map(y => y.trim()).includes(x))
  const ok = opcoesCurriculo(series)
  return { series, serie: series.join(', '), itens: resto.split(',').map(x => x.trim()).filter(x => ok.includes(x)) }
}
export const montarCurr = (series: string[], itens: string[]): string | null => {
  const ss = SERIES.filter(x => series.includes(x))
  if (!ss.length) return null
  const sel = opcoesCurriculo(ss).filter(x => itens.includes(x))
  return sel.length ? `${ss.join(',')}|${sel.join(',')}` : ss.join(',')
}
export function descCurr(v: string | null | undefined): string {
  const { serie, itens } = lerCurr(v)
  return !serie ? '' : itens.length ? `${serie} — ${itens.join(', ')}` : serie
}
/** Entende o texto livre da planilha ("Português e Matemática", "inglês / interdisciplinar"). */
export function itensDoTexto(series: string[], texto: string): string[] {
  const n = semAcento(texto || '')
  return opcoesCurriculo(series).filter(o => {
    const k = semAcento(o)
    return n.includes(k) || (k.startsWith('curriculo') && n.includes('interdisc')) || (k === 'artes' && /\barte\b/.test(n))
  })
}
/** Várias séries na mesma célula: "Infantil 2, 3 e 4", "Infantil 2 ao 5", "todos os infantis", "1º, 2º ano". */
export function casarSeries(texto: string): string[] {
  const n = semAcento(texto || '')
  const out = new Set<string>()
  if (/todos? (os )?infantis?|infantil (todos|geral)/.test(n)) CURRICULOS_INFANTIL && ['2', '3', '4', '5'].forEach(k => out.add(`Infantil ${k}`))
  const faixa = n.match(/infantil\s*([2-5])\s*(?:a|ao|ate)\s*(?:infantil\s*)?([2-5])/)
  if (faixa) for (let k = +faixa[1]; k <= +faixa[2]; k++) out.add(`Infantil ${k}`)
  const inf = n.match(/infantil\s*((?:[2-5]|iii|ii|iv|v)(?:\s*(?:,|;|\/|e)\s*(?:[2-5]|iii|ii|iv|v))*)/)
  if (inf) for (const m of inf[1].matchAll(/iii|ii|iv|v|[2-5]/g)) out.add(`Infantil ${({ ii: '2', iii: '3', iv: '4', v: '5' } as Record<string, string>)[m[0]] ?? m[0]}`)
  const temInf = out.size > 0 || /infantil/.test(n)
  for (const pedaco of n.split(/[,;/]| e /)) { if (temInf && /^\s*(?:[2-5]|iii|ii|iv|v)\s*$/.test(pedaco)) continue; const c = casarSerie(pedaco); if (c) out.add(c) }
  const anos = n.match(/\b([1-5](?:\s*(?:,|;|\/|e)\s*[1-5])+)\s*(?:[º°o])?\s*ano/)
  if (anos) for (const m of anos[1].matchAll(/[1-5]/g)) out.add(`${m[0]}º ano`)
  return SERIES.filter(x => out.has(x))
}

export const SERIES = ['Infantil 2', 'Infantil 3', 'Infantil 4', 'Infantil 5', '1º ano', '2º ano', '3º ano', '4º ano', '5º ano']
// Legado (coluna series_alunos): não é mais usado nem pedido à escola.
export type SeriesAlunos = Record<string, number | null>

export const RESPONSAVEIS = ['Emanuel', 'Renato', 'Raissa', 'Jesse'] as const

export const STATUS_TEXTO: Record<StatusCadastro, string> = {
  rascunho: 'Não enviado à escola',
  enviado: 'Link enviado, aguardando a escola',
  em_preenchimento: 'Escola preenchendo (não enviou)',
  respondido: 'Escola enviou as respostas',
  aplicado: 'Aplicado na plataforma',
}

export interface Pessoa {
  id: string; cadastro_id: string; origem: 'existente' | 'nova'
  nome: string; email: string; papel_atual: Papel | null
  decisao: Decisao | null; email_novo: string | null; papel_novo: Papel | null
  cargo: string | null; curriculos: string | null
}

const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const emailValido = (e: string) => RE_EMAIL.test(e.trim())
export const normEmail = (e: string) => e.trim().toLowerCase()
export const limpa = (v: unknown, max = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

// Reconhece a série digitada de qualquer jeito ("infantil 3", "Infantil III", "2o ano", "2º"...). null se não entender.
export function casarSerie(texto: string): string | null {
  const n = semAcento(texto)
  if (!n) return null
  const romano: Record<string, string> = { ii: '2', iii: '3', iv: '4', v: '5' }
  const inf = n.match(/infantil\s*(2|3|4|5|iii|ii|iv|v)\b/)
  if (inf) return `Infantil ${romano[inf[1]] ?? inf[1]}`
  const ano = n.match(/^([1-5])\s*(?:[º°o]|a)?\s*(?:ano|serie)?\s*$/)
  if (ano) return `${ano[1]}º ano`
  return SERIES.find(x => semAcento(x) === n) ?? null
}

export const papelDoTexto = (t: string): Papel | null => {
  const n = semAcento(t)
  if (n.startsWith('gest') || n.startsWith('coord') || n.startsWith('dir')) return 'gestor'
  if (n.startsWith('prof')) return 'professor'
  return null
}

// Linha nova ainda totalmente em branco (a escola abriu e não preencheu): é descartada no envio.
export const novaVazia = (p: Pessoa) => p.origem === 'nova' && !p.nome.trim() && !p.email.trim() && !p.papel_novo && !p.cargo && !p.curriculos

// Obrigatórios de quem entra: nome, e-mail, nível de acesso (gestor/professor) e, para professor, a série dele. O resto é opcional.
export function faltaNaNova(p: Pessoa): string[] {
  const f: string[] = []
  if (limpa(p.nome).length < 3) f.push('nome completo')
  if (!emailValido(p.email)) f.push('e-mail válido')
  if (p.papel_novo !== 'gestor' && p.papel_novo !== 'professor') f.push('nível de acesso')
  if (p.papel_novo === 'professor') {
    const c = lerCurr(p.curriculos)
    if (!c.series.length) f.push('série')
    else if (!c.itens.length) f.push(c.series.every(ehInfantil) ? 'currículo (interdisciplinar, inglês e/ou música)' : 'disciplina que ministra')
  }
  return f
}

// O que impede o envio. Quem já está cadastrado e não recebeu resposta fica como "continua".
export function pendenciasEnvio(pessoas: Pessoa[], _series: SeriesAlunos = {}): string[] {
  const f: string[] = []
  for (const p of pessoas.filter(x => x.origem === 'nova' && !novaVazia(x))) {
    const m = faltaNaNova(p)
    if (m.length) f.push(`${p.nome.trim() || 'Pessoa sem nome'}: falta ${m.join(', ')}.`)
  }
  return f
}

const csv = (v: string | null | undefined) => `"${(v ?? '').replace(/"/g, '""')}"`

// Saídas para a equipe: o que dá para importar em lote e o que é tarefa manual.
export function montarSaidas(escola: { nome: string; cnpj: string | null }, pessoas: Pessoa[]) {
  const escolaRef = escola.cnpj || escola.nome
  const entram: Pessoa[] = [], manuais: string[] = []
  for (const p of pessoas) {
    if (p.origem === 'nova') {
      if (faltaNaNova(p).length) continue
      if (p.papel_novo === 'professor') entram.push(p)
      else manuais.push(`ADICIONAR GESTOR: ${p.nome} <${p.email}>${p.cargo ? ` (${p.cargo})` : ''} → ficha da Empresa › Equipe e professores › Adicionar pessoa › papel "Equipe da escola".`)
      if (p.curriculos) manuais.push(`SÉRIE/${rotuloCurriculo(lerCurr(p.curriculos).series).toUpperCase()} de ${p.nome}: ${descCurr(p.curriculos)}${lerCurr(p.curriculos).series.some(ehInfantil) && lerCurr(p.curriculos).itens.includes('Música') ? ' (Música: liberar o currículo interdisciplinar; a marcação serve para contar os professores de música.)' : ''}.`)
      continue
    }
    if (p.decisao === 'desligar') { manuais.push(`DESATIVAR: ${p.nome} <${p.email}> → Inativar na ficha da Empresa.`); continue }
    if (p.email_novo) manuais.push(`TROCAR E-MAIL: ${p.nome}: ${p.email} → ${p.email_novo}. Inativar o antigo e cadastrar o novo (edição de e-mail não confirmada na plataforma).`)
    if (p.papel_novo) manuais.push(`MUDAR ACESSO: ${p.nome} <${p.email_novo || p.email}>: ${p.papel_atual} → ${p.papel_novo}.`)
    if (p.curriculos) manuais.push(`SÉRIE/${rotuloCurriculo(lerCurr(p.curriculos).series).toUpperCase()} de ${p.nome}: ${descCurr(p.curriculos)}${lerCurr(p.curriculos).series.some(ehInfantil) && lerCurr(p.curriculos).itens.includes('Música') ? ' (Música: liberar o currículo interdisciplinar; a marcação serve para contar os professores de música.)' : ''}.`)
  }
  const professoresCsv = ['nome;email;escola', ...entram.map(p => [p.nome, p.email, escolaRef].map(x => csv(x)).join(';'))].join('\r\n')
  return { professoresCsv, manuais, qtdProfessoresNovos: entram.length }
}

// Texto curto do que a escola pediu para cada linha (usado na tela da equipe e na planilha).
export function acaoTexto(p: Pessoa): string {
  if (p.origem === 'nova') return faltaNaNova(p).length ? 'Novo (incompleto)' : `Entra como ${p.papel_novo === 'gestor' ? 'gestor' : 'professor'}`
  if (p.decisao === 'desligar') return 'Sai da escola (desativar)'
  const a: string[] = []
  if (p.email_novo) a.push(`trocar e-mail para ${p.email_novo}`)
  if (p.papel_novo) a.push(`mudar acesso para ${p.papel_novo}`)
  if (p.curriculos) a.push(`série ${descCurr(p.curriculos)}`)
  return a.length ? 'Continua; ' + a.join('; ') : 'Continua'
}
