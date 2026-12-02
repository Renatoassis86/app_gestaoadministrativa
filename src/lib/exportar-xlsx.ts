import * as XLSX from 'xlsx'
import { SERIES_PEDIDOS, TIPOS_KIT, colunaQtd } from '@/lib/pedidos'

// Exportação em Excel dos formulários preenchidos pelas escolas: uma linha por formulário, todas as colunas.

const ROTULOS: Record<string, string> = {
  created_at: 'Enviado em', data_envio: 'Enviado em', updated_at: 'Atualizado em', status: 'Status',
  email_responsavel: 'E-mail de quem preencheu', nome_escola: 'Escola', nome_fantasia: 'Nome fantasia',
  nome_instituicao: 'Instituição', cnpj: 'CNPJ', rua: 'Rua', numero: 'Número', complemento: 'Complemento',
  bairro: 'Bairro', cidade: 'Cidade', estado: 'UF', cep: 'CEP', endereco: 'Endereço',
  mesmo_endereco_entrega: 'Entrega no mesmo endereço', endereco_entrega_material: 'Endereço de entrega do material',
  representante_legal: 'Representante legal', responsavel_nome: 'Responsável', responsavel_telefone: 'Telefone do responsável',
  ano_letivo: 'Ano letivo', data_inicio_letivo: 'Início do ano letivo', data_fim_letivo: 'Fim do ano letivo',
  formato_calendario: 'Formato do calendário', formato_ano_letivo: 'Formato do ano letivo', series_adotadas: 'Séries adotadas',
  observacoes: 'Observações', ticket_medio_mensalidade: 'Ticket médio da mensalidade (R$)',
  investimento_sistema_atual: 'Investimento atual no sistema de ensino (R$)',
  nome_representante_legal: 'Representante legal', legal_cargo: 'Cargo do representante legal',
  pacote_interesse: 'Pacote de interesse', vencimento_primeira_parcela: 'Vencimento da 1ª parcela', numero_parcelas: 'Nº de parcelas',
  escola_nome: 'Escola', escola_cnpj: 'CNPJ da escola', ordem: 'Ordem', categoria: 'Categoria', modelo: 'Modelo',
  inf2: 'Infantil 2', inf3: 'Infantil 3', inf4: 'Infantil 4', inf5: 'Infantil 5', valor_kit: 'Valor do kit (atual)',
  reaj_infantil: 'Reajuste Infantil', reaj_1ano: 'Reajuste 1º ano', reaj_incompleto: 'Reajuste kit incompleto',
  valor_contrato: 'Valor do contrato', valor_parcela: 'Valor da parcela', vencimento: 'Vencimento',
  parcelamentos: 'Parcelamentos', data_primeira_parcela: 'Data da 1ª parcela', email_aditivo: 'E-mail para envio do aditivo',
  aditivo_enviado: 'Aditivo enviado', linha: 'Linha (Paideia/Bilinguismo)', nome: 'Nome',
  infantil2_qtd: 'Infantil 2', infantil3_qtd: 'Infantil 3', infantil4_qtd: 'Infantil 4', infantil5_qtd: 'Infantil 5',
  fund1_ano1_qtd: '1º ano Fund I', fund1_ano2_qtd: '2º ano Fund I', fund1_ano3_qtd: '3º ano Fund I',
  fund1_ano4_qtd: '4º ano Fund I', fund1_ano5_qtd: '5º ano Fund I',
}
const PESSOAS: Record<string, string> = { legal: 'Representante legal', fin: 'Representante financeiro', ped: 'Representante pedagógico' }
const CAMPOS_PESSOA: Record<string, string> = {
  nome: 'nome', cpf: 'CPF', rg: 'RG', orgao: 'órgão emissor', rua: 'rua', numero: 'número', complemento: 'complemento',
  bairro: 'bairro', cidade: 'cidade', estado: 'UF', cep: 'CEP', email: 'e-mail', celular: 'celular',
}

export function rotulo(chave: string): string {
  if (ROTULOS[chave]) return ROTULOS[chave]
  const m = chave.match(/^(legal|fin|ped)_(.+)$/)
  if (m && CAMPOS_PESSOA[m[2]]) return `${PESSOAS[m[1]]} · ${CAMPOS_PESSOA[m[2]]}`
  for (const s of SERIES_PEDIDOS) for (const t of TIPOS_KIT) {
    if (chave === colunaQtd(s.id, t)) return `${s.label} · ${t.label}`
  }
  const txt = chave.replace(/_/g, ' ')
  return txt.charAt(0).toUpperCase() + txt.slice(1)
}

const ISO = /^\d{4}-\d{2}-\d{2}T/
function valor(v: unknown): string | number {
  if (v === null || v === undefined) return ''
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não'
  if (typeof v === 'number') return v
  if (Array.isArray(v)) return v.join('; ')
  if (typeof v === 'object') return JSON.stringify(v)
  if (typeof v === 'string' && ISO.test(v)) return new Date(v).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  return String(v)
}

// Ordem das colunas: as primeiras (identificação) vêm na frente; o restante segue a ordem do banco. `id` não sai.
export function abaDeLinhas(linhas: Record<string, any>[], primeiras: string[] = [], rotulosExtra: Record<string, string> = {}) {
  const chaves: string[] = []
  for (const k of primeiras) if (linhas.some(l => k in l)) chaves.push(k)
  for (const l of linhas) for (const k of Object.keys(l)) if (k !== 'id' && !chaves.includes(k)) chaves.push(k)
  const titulos = chaves.map(k => rotulosExtra[k] ?? rotulo(k))
  const dados = linhas.map(l => chaves.map(k => valor(l[k])))
  const ws = XLSX.utils.aoa_to_sheet([titulos, ...dados])
  ws['!cols'] = titulos.map((t, i) => ({ wch: Math.max(12, Math.min(40, Math.max(t.length, ...dados.slice(0, 50).map(r => String(r[i]).length)) + 2)) }))
  ws['!freeze'] = { xSplit: 0, ySplit: 1 } as any
  return ws
}

export function respostaXlsx(nomeBase: string, abas: { nome: string; ws: XLSX.WorkSheet }[]) {
  const wb = XLSX.utils.book_new()
  for (const a of abas) XLSX.utils.book_append_sheet(wb, a.ws, a.nome.slice(0, 31))
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${nomeBase}_${new Date().toISOString().slice(0, 10)}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  })
}
