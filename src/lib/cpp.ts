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

// Painel Oikos: de Infantil 2 ao 5º ano do Fundamental. A escola marca as séries que tem e informa os alunos de cada uma.
export const SERIES = ['Infantil 2', 'Infantil 3', 'Infantil 4', 'Infantil 5', '1º ano', '2º ano', '3º ano', '4º ano', '5º ano']
// Séries marcadas pela escola: série → quantidade de alunos (null enquanto não informada). Série não marcada não aparece.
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
  if (p.papel_novo === 'professor' && !p.curriculos) f.push('série')
  return f
}

// O que impede o envio. Quem já está cadastrado e não recebeu resposta fica como "continua".
export function pendenciasEnvio(pessoas: Pessoa[], series: SeriesAlunos = {}): string[] {
  const f: string[] = []
  if (Object.keys(series).length === 0) f.push('Escolha a série de ao menos um professor na tabela e informe os alunos no fim da página.')
  for (const [serie, qtd] of Object.entries(series)) {
    if (!qtd || qtd < 1) f.push(`Informe a quantidade de alunos de ${serie} (ou remova a série com o ✕).`)
  }
  for (const p of pessoas.filter(x => x.origem === 'nova' && !novaVazia(x))) {
    const m = faltaNaNova(p)
    if (p.curriculos && !(p.curriculos in series)) m.push(`a série ${p.curriculos} está desmarcada`)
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
      if (p.curriculos) manuais.push(`SÉRIE de ${p.nome}: ${p.curriculos}.`)
      continue
    }
    if (p.decisao === 'desligar') { manuais.push(`DESATIVAR: ${p.nome} <${p.email}> → Inativar na ficha da Empresa.`); continue }
    if (p.email_novo) manuais.push(`TROCAR E-MAIL: ${p.nome}: ${p.email} → ${p.email_novo}. Inativar o antigo e cadastrar o novo (edição de e-mail não confirmada na plataforma).`)
    if (p.papel_novo) manuais.push(`MUDAR ACESSO: ${p.nome} <${p.email_novo || p.email}>: ${p.papel_atual} → ${p.papel_novo}.`)
    if (p.curriculos) manuais.push(`SÉRIE de ${p.nome}: ${p.curriculos}.`)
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
  if (p.curriculos) a.push(`série ${p.curriculos}`)
  return a.length ? 'Continua; ' + a.join('; ') : 'Continua'
}
