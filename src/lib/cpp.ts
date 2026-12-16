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

export const CURRICULOS = [
  'Paideia Infantil 2', 'Paideia Infantil 3', 'Paideia Infantil 4', 'Paideia Infantil 5',
  'Paideia Fundamental 1 (1º ao 5º ano)',
  'Oikos Nível 2', 'Oikos Nível 3', 'Oikos Nível 4', 'Oikos Nível 5',
  'Inglês Infantil II', 'Inglês Infantil III', 'Inglês Infantil IV', 'Inglês Infantil V',
]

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

export const listaCurriculos = (t: string | null | undefined) => (t ?? '').split(',').map(x => x.trim()).filter(Boolean)

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\bnivel\b/g, '').replace(/\s+/g, ' ').trim()

// Reconhece nomes de currículo digitados de qualquer jeito ("paideia infantil 3", "Oikos 4"...). Devolve o que casou e o que não entendeu.
export function casarCurriculos(texto: string): { ok: string[]; desconhecidos: string[] } {
  const ok: string[] = []; const desconhecidos: string[] = []
  for (const parte of texto.split(/[,;|\n]/).map(x => x.trim()).filter(Boolean)) {
    const n = semAcento(parte)
    const achou = CURRICULOS.find(c => semAcento(c) === n)
      ?? CURRICULOS.find(c => semAcento(c).startsWith(n) && n.length >= 8)
      ?? CURRICULOS.find(c => { const x = semAcento(c).replace(/\(.*\)/, '').trim(); return n.includes(x) || (n.length >= 8 && x.includes(n)) })
    if (achou) { if (!ok.includes(achou)) ok.push(achou) } else desconhecidos.push(parte)
  }
  return { ok, desconhecidos }
}

export const papelDoTexto = (t: string): Papel | null => {
  const n = semAcento(t)
  if (n.startsWith('gest') || n.startsWith('coord') || n.startsWith('dir')) return 'gestor'
  if (n.startsWith('prof')) return 'professor'
  return null
}

// Linha nova ainda totalmente em branco (a escola abriu e não preencheu): é descartada no envio.
export const novaVazia = (p: Pessoa) => p.origem === 'nova' && !p.nome.trim() && !p.email.trim() && !p.papel_novo && !p.cargo && !p.curriculos

// Obrigatórios de quem entra: nome, e-mail, nível de acesso (gestor/professor) e ao menos um currículo. O resto é opcional.
export function faltaNaNova(p: Pessoa): string[] {
  const f: string[] = []
  if (limpa(p.nome).length < 3) f.push('nome completo')
  if (!emailValido(p.email)) f.push('e-mail válido')
  if (p.papel_novo !== 'gestor' && p.papel_novo !== 'professor') f.push('nível de acesso')
  if (listaCurriculos(p.curriculos).length === 0) f.push('currículo')
  return f
}

// O que impede o envio. Quem já está cadastrado e não recebeu resposta fica como "continua".
export function pendenciasEnvio(pessoas: Pessoa[]): string[] {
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
      if (p.curriculos) manuais.push(`CURRÍCULOS de ${p.nome}: ${p.curriculos}.`)
      continue
    }
    if (p.decisao === 'desligar') { manuais.push(`DESATIVAR: ${p.nome} <${p.email}> → Inativar na ficha da Empresa.`); continue }
    if (p.email_novo) manuais.push(`TROCAR E-MAIL: ${p.nome}: ${p.email} → ${p.email_novo}. Inativar o antigo e cadastrar o novo (edição de e-mail não confirmada na plataforma).`)
    if (p.papel_novo) manuais.push(`MUDAR ACESSO: ${p.nome} <${p.email_novo || p.email}>: ${p.papel_atual} → ${p.papel_novo}.`)
    if (p.curriculos) manuais.push(`CURRÍCULOS de ${p.nome}: ${p.curriculos}.`)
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
  if (p.curriculos) a.push('currículos informados')
  return a.length ? 'Continua; ' + a.join('; ') : 'Continua'
}
