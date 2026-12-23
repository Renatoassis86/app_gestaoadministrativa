// Escolas B2B · Eskolare 2027: campos, validações e cálculos. Sem 'use server': serve ao cliente, às páginas, às ações e à exportação.
import { soDigitos, validarCnpj, validarEmail } from './eskolare-validacao.ts'

export const RESPONSAVEIS = ['Isa', 'Raissa', 'Renato'] as const
export const STATUS = ['A validar', 'Em validação', 'Validado', 'Com pendência'] as const
export const SITUACOES = [
  'Não cadastrada', 'Cadastrada até antes do pedido', 'Cadastrada – pedido gerado com erros',
  'Parceria antiga inativa na Eskolare', 'Pedido gerado', 'Boletos enviados',
] as const
/** Só o Renato gera pedido e boletos, depois do status "Validado". */
export const SITUACOES_APOS_VALIDACAO: readonly string[] = ['Pedido gerado', 'Boletos enviados']
export const FORMAS_PAGAMENTO = ['Boleto', 'Boleto e Pix', 'Pix'] as const
export const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO']

export type TipoCampo = 'texto' | 'longo' | 'cnpj' | 'cep' | 'uf' | 'email' | 'tel' | 'data' | 'int' | 'moeda' | 'pct' | 'sel' | 'simnao' | 'arquivo'
export interface Campo { chave: string; rotulo: string; tipo: TipoCampo; obrig?: boolean; opcoes?: readonly string[]; padrao?: string; ajuda?: string }
export interface Bloco { id: string; titulo: string; campos: Campo[] }

export const SERIES_KITS: { chave: string; rotulo: string; grupo: 'inf' | '1' | '2a5' }[] = [
  { chave: 'k_inf2', rotulo: 'Infantil II', grupo: 'inf' }, { chave: 'k_inf3', rotulo: 'Infantil III', grupo: 'inf' },
  { chave: 'k_inf4', rotulo: 'Infantil IV', grupo: 'inf' }, { chave: 'k_inf5', rotulo: 'Infantil V', grupo: 'inf' },
  { chave: 'k_1ano', rotulo: '1º ano', grupo: '1' }, { chave: 'k_2ano', rotulo: '2º ano', grupo: '2a5' },
  { chave: 'k_3ano', rotulo: '3º ano', grupo: '2a5' }, { chave: 'k_4ano', rotulo: '4º ano', grupo: '2a5' },
  { chave: 'k_5ano', rotulo: '5º ano', grupo: '2a5' },
]

export const BLOCOS: Bloco[] = [
  { id: 'controle', titulo: '1. Controle', campos: [
    { chave: 'numero', rotulo: 'Nº', tipo: 'int' },
    { chave: 'escola', rotulo: 'Escola', tipo: 'texto', obrig: true },
    { chave: 'situacao', rotulo: 'Situação na Eskolare', tipo: 'sel', opcoes: SITUACOES },
    { chave: 'responsavel', rotulo: 'Quem valida', tipo: 'sel', opcoes: RESPONSAVEIS },
    { chave: 'status', rotulo: 'Status da validação', tipo: 'sel', opcoes: STATUS },
  ] },
  { id: 'ident', titulo: '2. Identificação', campos: [
    { chave: 'cnpj', rotulo: 'CNPJ', tipo: 'cnpj', obrig: true },
    { chave: 'razao_social', rotulo: 'Razão social', tipo: 'texto', obrig: true },
    { chave: 'nome_plataforma', rotulo: 'Nome na plataforma', tipo: 'texto', obrig: true },
    { chave: 'logo_enviada', rotulo: 'Logo enviada', tipo: 'simnao' },
    { chave: 'inscricao_estadual', rotulo: 'Inscrição estadual (se tiver)', tipo: 'texto' },
  ] },
  { id: 'endereco', titulo: '3. Endereço (entrega e faturamento)', campos: [
    { chave: 'cep', rotulo: 'CEP', tipo: 'cep', obrig: true, ajuda: 'Ao informar o CEP, rua, bairro, cidade e UF são buscados.' },
    { chave: 'rua', rotulo: 'Rua', tipo: 'texto', obrig: true },
    { chave: 'numero_end', rotulo: 'Número', tipo: 'texto', obrig: true },
    { chave: 'complemento', rotulo: 'Complemento', tipo: 'texto' },
    { chave: 'bairro', rotulo: 'Bairro', tipo: 'texto', obrig: true },
    { chave: 'cidade', rotulo: 'Cidade', tipo: 'texto', obrig: true },
    { chave: 'uf', rotulo: 'UF', tipo: 'uf', obrig: true },
  ] },
  { id: 'portal', titulo: '4. Contato de acesso ao portal', campos: [
    { chave: 'portal_nome', rotulo: 'Nome', tipo: 'texto', obrig: true },
    { chave: 'portal_cargo', rotulo: 'Cargo', tipo: 'texto' },
    { chave: 'portal_email', rotulo: 'E-mail', tipo: 'email', obrig: true },
    { chave: 'portal_telefone', rotulo: 'Telefone (com DDD)', tipo: 'tel', obrig: true },
  ] },
  { id: 'financeiro', titulo: '5. Financeiro (recebe os boletos)', campos: [
    { chave: 'fin_nome', rotulo: 'Nome', tipo: 'texto', obrig: true },
    { chave: 'fin_email', rotulo: 'E-mail', tipo: 'email', obrig: true },
    { chave: 'fin_telefone', rotulo: 'Telefone (com DDD)', tipo: 'tel', obrig: true },
  ] },
  { id: 'recebimento', titulo: '6. Recebimento dos kits', campos: [
    { chave: 'rec_nome', rotulo: 'Quem recebe', tipo: 'texto', obrig: true },
    { chave: 'rec_telefone', rotulo: 'Telefone (com DDD)', tipo: 'tel', obrig: true },
    { chave: 'rec_horario', rotulo: 'Horário de recebimento', tipo: 'texto' },
  ] },
  { id: 'legal', titulo: '7. Representante legal', campos: [
    { chave: 'legal_nome', rotulo: 'Nome', tipo: 'texto' },
    { chave: 'legal_email', rotulo: 'E-mail', tipo: 'email' },
  ] },
  { id: 'contrato', titulo: '8. Contrato e cobrança', campos: [
    { chave: 'contrato_pdf', rotulo: 'Contrato assinado (PDF)', tipo: 'arquivo', obrig: true },
    { chave: 'valor_contrato', rotulo: 'Valor total do contrato (R$)', tipo: 'moeda', obrig: true },
    { chave: 'num_parcelas', rotulo: 'Nº de parcelas', tipo: 'int', obrig: true },
    { chave: 'primeira_parcela', rotulo: 'Data da 1ª parcela', tipo: 'data', obrig: true },
    { chave: 'parcelas_mesmo_dia', rotulo: 'Demais parcelas no mesmo dia dos meses seguintes', tipo: 'simnao' },
    { chave: 'forma_pagamento', rotulo: 'Forma de pagamento', tipo: 'sel', opcoes: FORMAS_PAGAMENTO, obrig: true },
    { chave: 'juros_mes', rotulo: 'Juros ao mês (%)', tipo: 'pct', padrao: '1' },
    { chave: 'multa', rotulo: 'Multa (%)', tipo: 'pct', padrao: '2' },
    { chave: 'descontos', rotulo: 'Descontos e bonificações', tipo: 'longo' },
  ] },
  { id: 'pedido', titulo: '9. Pedido principal · kits por série', campos: [
    ...SERIES_KITS.map(s => ({ chave: s.chave, rotulo: s.rotulo, tipo: 'int' as const })),
    { chave: 'esp_desc', rotulo: 'Kits especiais · descrição', tipo: 'texto' },
    { chave: 'esp_qtd', rotulo: 'Kits especiais · quantidade', tipo: 'int' },
  ] },
  { id: 'precos', titulo: '10. Preços acordados por kit (R$)', campos: [
    { chave: 'p_infantil', rotulo: 'Infantil', tipo: 'moeda', obrig: true },
    { chave: 'p_1ano', rotulo: '1º ano', tipo: 'moeda' },
    { chave: 'p_2a5', rotulo: '2º ao 5º ano', tipo: 'moeda' },
    { chave: 'p_especial', rotulo: 'Kit especial', tipo: 'moeda' },
  ] },
  { id: 'outros', titulo: '11. Outros', campos: [
    { chave: 'inicio_ano_letivo', rotulo: 'Início do ano letivo', tipo: 'data' },
    { chave: 'divergencias', rotulo: 'Pontos para validar / divergências', tipo: 'longo' },
  ] },
]
export const TODOS_CAMPOS: Campo[] = BLOCOS.flatMap(b => b.campos)
export const CAMPO = (chave: string) => TODOS_CAMPOS.find(c => c.chave === chave)
export const CHAVES_GRAVAVEIS = new Set(TODOS_CAMPOS.map(c => c.chave).filter(c => c !== 'contrato_pdf'))
const NUMERICOS = new Set(TODOS_CAMPOS.filter(c => ['int', 'moeda', 'pct'].includes(c.tipo)).map(c => c.chave))
export const ehNumerico = (chave: string) => NUMERICOS.has(chave)

export type Registro = Record<string, any> & { id: string; a_conferir?: string[] | null; contrato_anexado?: boolean; contratos_diretos?: { id: string; nome: string; path: string; tipo?: string }[] }

// ───────────── máscaras e validações
export const fmtCnpj = (v: string) => { const d = soDigitos(v).slice(0, 14); return d.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2') }
export const fmtCep = (v: string) => soDigitos(v).slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2')
export const fmtTel = (v: string) => {
  const d = soDigitos(v).slice(0, 11)
  if (d.length <= 2) return d
  return d.length > 10 ? d.replace(/^(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3') : d.replace(/^(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3')
}
export const telefoneValido = (v: string) => { const d = soDigitos(v); return d.length === 10 || d.length === 11 }
export const cepValido = (v: string) => soDigitos(v).length === 8
export const fmtMoeda = (n: number | null | undefined) => (n == null ? '' : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\s/g, ' '))
export const fmtData = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '')

/** Mensagem de erro de formato, ou null se estiver ok (campo vazio não é erro de formato). */
export function erroDeFormato(c: Campo, valor: unknown): string | null {
  const v = valor == null ? '' : String(valor).trim()
  if (!v) return null
  switch (c.tipo) {
    case 'cnpj': return validarCnpj(v) ? null : 'CNPJ inválido (dígito verificador não confere)'
    case 'cep': return cepValido(v) ? null : 'CEP deve ter 8 dígitos'
    case 'email': return validarEmail(v) ? null : 'E-mail inválido'
    case 'tel': return telefoneValido(v) ? null : 'Telefone deve ter DDD + número (10 ou 11 dígitos)'
    case 'uf': return UFS.includes(v.toUpperCase()) ? null : 'UF inválida'
    default: return null
  }
}

// ───────────── cálculos (somente leitura)
const n = (v: unknown) => (v == null || v === '' ? 0 : Number(v) || 0)
export interface Calculos {
  totalKits: number; valorPedido: number; diferenca: number | null; valorParcela: number | null
  datasParcelas: string[]; semPrecoParaKits: boolean
}
export function adicionarMeses(iso: string, meses: number): string {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number)
  const alvo = new Date(Date.UTC(a, m - 1 + meses, 1))
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate()   // 31/01 + 1 mês = 28/02
  return `${alvo.getUTCFullYear()}-${String(alvo.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(d, ultimo)).padStart(2, '0')}`
}
export function calcular(r: Record<string, any>): Calculos {
  const inf = SERIES_KITS.filter(s => s.grupo === 'inf').reduce((t, s) => t + n(r[s.chave]), 0)
  const k1 = n(r.k_1ano)
  const k2a5 = SERIES_KITS.filter(s => s.grupo === '2a5').reduce((t, s) => t + n(r[s.chave]), 0)
  const esp = n(r.esp_qtd)
  const totalKits = inf + k1 + k2a5 + esp
  const valorPedido = Math.round((inf * n(r.p_infantil) + k1 * n(r.p_1ano) + k2a5 * n(r.p_2a5) + esp * n(r.p_especial)) * 100) / 100
  const semPrecoParaKits = (inf > 0 && !n(r.p_infantil)) || (k1 > 0 && !n(r.p_1ano)) || (k2a5 > 0 && !n(r.p_2a5)) || (esp > 0 && !n(r.p_especial))
  const vc = r.valor_contrato == null || r.valor_contrato === '' ? null : Number(r.valor_contrato)
  const diferenca = vc == null ? null : Math.round((valorPedido - vc) * 100) / 100
  const np = n(r.num_parcelas)
  const valorParcela = np > 0 && valorPedido > 0 ? Math.round((valorPedido / np) * 100) / 100 : null
  const datasParcelas = np > 0 && r.primeira_parcela ? Array.from({ length: np }, (_, i) => adicionarMeses(String(r.primeira_parcela), i)) : []
  return { totalKits, valorPedido, diferenca, valorParcela, datasParcelas, semPrecoParaKits }
}

// ───────────── preenchimento e pendências
const vazio = (r: Record<string, any>, c: Campo) => {
  if (c.tipo === 'arquivo') return !r.contrato_anexado
  const v = r[c.chave]
  return v == null || String(v).trim() === ''
}
export function obrigatoriosEmBranco(r: Record<string, any>): Campo[] {
  return TODOS_CAMPOS.filter(c => c.obrig && vazio(r, c))
}
export function percentualPreenchido(r: Record<string, any>): number {
  const obr = TODOS_CAMPOS.filter(c => c.obrig)
  return Math.round(((obr.length - obrigatoriosEmBranco(r).length) / obr.length) * 100)
}
export function errosDeFormato(r: Record<string, any>): { campo: Campo; erro: string }[] {
  return TODOS_CAMPOS.flatMap(c => { const e = erroDeFormato(c, r[c.chave]); return e ? [{ campo: c, erro: e }] : [] })
}
/** O que impede o status "Validado" (lista vazia = pode validar). */
export function impedimentosParaValidar(r: Record<string, any>): string[] {
  const m: string[] = []
  const falta = obrigatoriosEmBranco(r)
  if (falta.length) m.push(`${falta.length} campo(s) obrigatório(s) em branco: ${falta.map(c => c.rotulo.replace(/ \(.*/, '')).join(', ')}`)
  for (const e of errosDeFormato(r)) m.push(`${e.campo.rotulo.replace(/ \(.*/, '')}: ${e.erro}`)
  const c = calcular(r)
  if (c.diferenca == null) m.push('Sem valor total do contrato para comparar com o pedido')
  else if (c.diferenca !== 0) m.push(`Diferença entre o pedido e o contrato: ${fmtMoeda(c.diferenca)}`)
  if (c.semPrecoParaKits) m.push('Há kits sem o preço correspondente')
  return m
}
/** Dados completos e conferidos: a loja já pode ser criada na Eskolare (mesmas regras do botão de salvar o cadastro). */
export const aptaParaLoja = (r: Record<string, any>) => impedimentosParaValidar(r).length === 0

/** Dias até a 1ª parcela (negativo = já venceu). */
export function diasAte(iso: string | null | undefined, hoje = new Date()): number | null {
  if (!iso) return null
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number)
  const alvo = Date.UTC(a, m - 1, d), base = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
  return Math.round((alvo - base) / 86400000)
}
export function alertaPrazo(r: Record<string, any>, hoje = new Date()): string | null {
  if (r.status === 'Validado') return null
  const d = diasAte(r.primeira_parcela, hoje)
  if (d == null) return null
  if (d < 0) return `1ª parcela venceu há ${-d} dia(s) e a escola não está validada`
  if (d < 15) return `1ª parcela vence em ${d} dia(s) e a escola não está validada`
  return null
}

/** Valor "padrão" mostrado quando o campo está em branco (juros e multa). */
export const aConferir = (r: Record<string, any>, chave: string) => (r.a_conferir ?? []).includes(chave)

export interface Pendencia { faltam: Campo[]; erros: { campo: Campo; erro: string }[]; aConferir: number; diferenca: number | null; alerta: string | null; impedimentos: string[] }
export function pendenciasDe(r: Record<string, any>, hoje = new Date()): Pendencia {
  const c = calcular(r)
  return { faltam: obrigatoriosEmBranco(r), erros: errosDeFormato(r), aConferir: (r.a_conferir ?? []).length, diferenca: c.diferenca, alerta: alertaPrazo(r, hoje), impedimentos: impedimentosParaValidar(r) }
}
export const rotuloCurto = (c: Campo) => c.rotulo.replace(/ \(.*/, '')
