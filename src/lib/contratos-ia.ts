// Leitura do contrato Paideia (PDF/imagem) por IA para preencher o formulário "Novo contrato Paideia".
// Sem 'use server': definições e conversões. As chaves são os nomes dos campos do formulário (ContratoForm).
import { SERIES_CONTRATO } from '@/lib/contratos'

type Tipo = 'texto' | 'numero' | 'data' | 'email' | 'inteiro'
export const CAMPOS_NOVO: Record<string, { rotulo: string; tipo: Tipo; ajuda: string }> = {
  razao_social: { rotulo: 'Razão social', tipo: 'texto', ajuda: 'Razão social da escola contratante' },
  nome_fantasia: { rotulo: 'Nome fantasia', tipo: 'texto', ajuda: 'Nome fantasia / nome pelo qual a escola é conhecida' },
  cnpj: { rotulo: 'CNPJ', tipo: 'texto', ajuda: 'CNPJ da escola contratante (00.000.000/0000-00)' },
  cnae: { rotulo: 'CNAE', tipo: 'texto', ajuda: 'CNAE da escola' },
  registro_mec: { rotulo: 'Registro MEC', tipo: 'texto', ajuda: 'Registro/autorização no MEC ou secretaria de educação, se constar' },
  rua: { rotulo: 'Rua', tipo: 'texto', ajuda: 'Rua/avenida da escola, sem o número' },
  numero: { rotulo: 'Número', tipo: 'texto', ajuda: 'Número do endereço da escola' },
  complemento: { rotulo: 'Complemento', tipo: 'texto', ajuda: 'Complemento do endereço da escola' },
  bairro: { rotulo: 'Bairro', tipo: 'texto', ajuda: 'Bairro da escola' },
  cidade: { rotulo: 'Cidade', tipo: 'texto', ajuda: 'Cidade da escola' },
  estado: { rotulo: 'UF', tipo: 'texto', ajuda: 'Sigla do estado da escola (2 letras)' },
  cep: { rotulo: 'CEP', tipo: 'texto', ajuda: 'CEP da escola' },
  vigencia_inicio: { rotulo: 'Início da vigência', tipo: 'data', ajuda: 'Início da vigência do contrato (AAAA-MM-DD)' },
  vigencia_fim: { rotulo: 'Fim da vigência', tipo: 'data', ajuda: 'Fim da vigência do contrato (AAAA-MM-DD)' },
  data_assinatura: { rotulo: 'Data de assinatura', tipo: 'data', ajuda: 'Data em que o contrato foi assinado (AAAA-MM-DD)' },
  ano_letivo_inicial: { rotulo: '1º ano letivo', tipo: 'inteiro', ajuda: 'Primeiro ano letivo coberto pelo contrato (ex.: 2027)' },
  ano_letivo_final: { rotulo: 'Último ano letivo', tipo: 'inteiro', ajuda: 'Último ano letivo coberto pelo contrato (ex.: 2030)' },
  legal_nome: { rotulo: 'Representante legal', tipo: 'texto', ajuda: 'Nome completo de quem assina pela escola' },
  legal_cpf: { rotulo: 'CPF do representante', tipo: 'texto', ajuda: 'CPF do representante legal' },
  legal_rg: { rotulo: 'RG do representante', tipo: 'texto', ajuda: 'RG do representante legal' },
  legal_cargo: { rotulo: 'Cargo do representante', tipo: 'texto', ajuda: 'Cargo/função do representante legal' },
  legal_email: { rotulo: 'E-mail do representante', tipo: 'email', ajuda: 'E-mail do representante legal' },
  legal_telefone: { rotulo: 'Telefone do representante', tipo: 'texto', ajuda: 'Telefone/WhatsApp do representante legal' },
  legal_cep: { rotulo: 'CEP do representante', tipo: 'texto', ajuda: 'CEP do representante legal' },
  legal_endereco_texto: { rotulo: 'Endereço do representante', tipo: 'texto', ajuda: 'Endereço completo do representante legal' },
  poderes_documento: { rotulo: 'Documento de poderes', tipo: 'texto', ajuda: 'Documento que comprova os poderes de assinatura (ata, estatuto, procuração)' },
  pedagogico_nome: { rotulo: 'Responsável pedagógico', tipo: 'texto', ajuda: 'Nome do responsável pedagógico' },
  pedagogico_cargo: { rotulo: 'Cargo pedagógico', tipo: 'texto', ajuda: 'Cargo do responsável pedagógico' },
  pedagogico_email: { rotulo: 'E-mail pedagógico', tipo: 'email', ajuda: 'E-mail do responsável pedagógico' },
  pedagogico_telefone: { rotulo: 'Telefone pedagógico', tipo: 'texto', ajuda: 'Telefone do responsável pedagógico' },
  financeiro_nome: { rotulo: 'Responsável financeiro', tipo: 'texto', ajuda: 'Nome do responsável financeiro' },
  financeiro_cargo: { rotulo: 'Cargo financeiro', tipo: 'texto', ajuda: 'Cargo do responsável financeiro' },
  financeiro_email: { rotulo: 'E-mail financeiro', tipo: 'email', ajuda: 'E-mail do financeiro' },
  financeiro_telefone: { rotulo: 'Telefone financeiro', tipo: 'texto', ajuda: 'Telefone do financeiro' },
  letivo_inicio: { rotulo: 'Início do ano letivo', tipo: 'data', ajuda: 'Início do ano letivo (AAAA-MM-DD)' },
  letivo_fim: { rotulo: 'Fim do ano letivo', tipo: 'data', ajuda: 'Fim do ano letivo (AAAA-MM-DD)' },
  qtd_alunos_estimado: { rotulo: 'Alunos (estimativa)', tipo: 'inteiro', ajuda: 'Quantidade de alunos da escola' },
  qtd_professores: { rotulo: 'Professores', tipo: 'inteiro', ajuda: 'Quantidade de professores' },
  valor_total: { rotulo: 'Valor total do contrato', tipo: 'numero', ajuda: 'Valor TOTAL do contrato no 1º ano letivo, em reais (número, sem R$)' },
  desconto_bonificacao: { rotulo: 'Descontos / bonificações', tipo: 'texto', ajuda: 'Descontos e bonificações previstos' },
  num_parcelas: { rotulo: 'Número de parcelas', tipo: 'inteiro', ajuda: 'Número de parcelas (se boleto)' },
  valor_parcela: { rotulo: 'Valor da parcela', tipo: 'numero', ajuda: 'Valor de cada parcela em reais (se boleto)' },
  primeiro_vencimento: { rotulo: 'Primeiro vencimento', tipo: 'data', ajuda: 'Data do vencimento da 1ª parcela (AAAA-MM-DD), se boleto' },
  dia_vencimento: { rotulo: 'Dia de vencimento', tipo: 'inteiro', ajuda: 'Dia do mês do vencimento das demais parcelas' },
  parcelas_max_cartao: { rotulo: 'Parcelas máximas no cartão', tipo: 'inteiro', ajuda: 'Parcelas máximas no cartão (se loja virtual/Eskolare)' },
  repasse_valor: { rotulo: 'Valor por kit (repasse)', tipo: 'numero', ajuda: 'Valor líquido fixo por kit pago à escola (se Eskolare)' },
  repasse_pct: { rotulo: 'Percentual (repasse)', tipo: 'numero', ajuda: 'Percentual da venda pago à escola (se Eskolare)' },
  banco: { rotulo: 'Banco', tipo: 'texto', ajuda: 'Banco para repasse/pagamento' },
  agencia: { rotulo: 'Agência', tipo: 'texto', ajuda: 'Agência' },
  conta: { rotulo: 'Conta', tipo: 'texto', ajuda: 'Número da conta' },
  tipo_conta: { rotulo: 'Tipo de conta', tipo: 'texto', ajuda: 'Tipo de conta (corrente/poupança)' },
  titular: { rotulo: 'Titular', tipo: 'texto', ajuda: 'Titular da conta' },
  titular_documento: { rotulo: 'CPF/CNPJ do titular', tipo: 'texto', ajuda: 'CPF ou CNPJ do titular da conta' },
  chave_pix: { rotulo: 'Chave Pix', tipo: 'texto', ajuda: 'Chave Pix' },
  assinatura_email: { rotulo: 'E-mail para assinatura', tipo: 'email', ajuda: 'E-mail usado na assinatura eletrônica' },
  testemunha1_nome: { rotulo: 'Testemunha 1 — nome', tipo: 'texto', ajuda: 'Nome da testemunha 1' },
  testemunha1_cpf: { rotulo: 'Testemunha 1 — CPF', tipo: 'texto', ajuda: 'CPF da testemunha 1' },
  testemunha2_nome: { rotulo: 'Testemunha 2 — nome', tipo: 'texto', ajuda: 'Nome da testemunha 2' },
  testemunha2_cpf: { rotulo: 'Testemunha 2 — CPF', tipo: 'texto', ajuda: 'CPF da testemunha 2' },
  clausulas_especiais: { rotulo: 'Cláusulas especiais', tipo: 'texto', ajuda: 'Cláusulas diferentes do modelo padrão (resumo curto)' },
}

const ids = SERIES_CONTRATO.map(s => `${s.id} (${s.label})`).join(', ')

export const PROMPT_NOVO = () => `Você lê contratos da Cidade Viva Education com escolas parceiras (kits Paideia, ano letivo 2027 em diante) e extrai dados para o cadastro.
Regras: devolva SOMENTE o que está escrito no documento; se um dado não aparece, use null. Nunca invente nem deduza. Valores monetários e quantidades como número (ponto decimal, sem R$). Datas AAAA-MM-DD.
A CONTRATANTE é a escola (não a Cidade Viva Education nem a Associação Cidade Viva, nem a Eskolare).
Responda APENAS com um objeto JSON (sem texto antes ou depois, sem markdown) com exatamente estas chaves:
${Object.entries(CAMPOS_NOVO).map(([k, v]) => `- ${k}: ${v.ajuda}`).join('\n')}
- modalidade: "boleto" se a escola compra e paga por boleto em parcelas; "eskolare" se os pais compram na loja virtual e a escola recebe repasse; null se não der para saber
- veterana: true se o contrato diz que a escola já era parceira antes; false se é nova parceria; null se não consta
- nota_fiscal_repasse: true se a escola emitirá nota fiscal do repasse; null se não consta
- series: lista com um item por série e tipo de kit contratados: {"serie": um de ${ids}, "tipo_kit": "completo" | "sem_ingles" | "so_ingles", "quantidade": número de kits do 1º ano letivo, "valor_unitario": preço por kit em reais ou null}. Lista vazia se não constar.`

const conv = (tipo: Tipo, bruto: unknown): string | null => {
  if (bruto == null) return null
  const t = String(bruto).trim()
  if (!t || /^(null|n\/?a|não consta|-+)$/i.test(t)) return null
  if (tipo === 'data') return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null
  if (tipo === 'inteiro') { const n = Number(String(bruto).replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? String(Math.round(n)) : null }
  if (tipo === 'numero') { const n = typeof bruto === 'number' ? bruto : Number(t.replace(/[R$\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return Number.isFinite(n) ? String(n) : null }
  if (tipo === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t) ? t.toLowerCase() : null
  return t.slice(0, 400)
}

export interface DadosNovoContrato {
  campos: Record<string, string>
  modalidade: 'boleto' | 'eskolare' | null
  veterana: boolean | null
  notaFiscalRepasse: boolean | null
  series: Array<{ serie: string; tipo_kit: string; quantidade: number; valor_unitario: number | null }>
}

/** Converte a resposta da IA em valores prontos para o formulário (descarta o que vier em formato errado). */
export function normalizarNovo(d: Record<string, unknown>): DadosNovoContrato {
  const campos: Record<string, string> = {}
  for (const [k, c] of Object.entries(CAMPOS_NOVO)) { const v = conv(c.tipo, d[k]); if (v != null) campos[k] = v }
  const m = String(d.modalidade ?? '').toLowerCase()
  const validas = new Set(SERIES_CONTRATO.map(s => s.id))
  const series = (Array.isArray(d.series) ? d.series : []).flatMap((s: any) => {
    const q = Number(s?.quantidade), vu = s?.valor_unitario == null ? null : Number(s.valor_unitario)
    if (!validas.has(String(s?.serie)) || !Number.isFinite(q) || q <= 0) return []
    const tipo = ['completo', 'sem_ingles', 'so_ingles'].includes(String(s?.tipo_kit)) ? String(s.tipo_kit) : 'completo'
    return [{ serie: String(s.serie), tipo_kit: tipo, quantidade: Math.round(q), valor_unitario: vu != null && Number.isFinite(vu) ? vu : null }]
  })
  return {
    campos, series,
    modalidade: m === 'boleto' || m === 'eskolare' ? m : null,
    veterana: typeof d.veterana === 'boolean' ? d.veterana : null,
    notaFiscalRepasse: typeof d.nota_fiscal_repasse === 'boolean' ? d.nota_fiscal_repasse : null,
  }
}
