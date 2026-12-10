// Leitura do contrato (PDF/imagem) por IA para preencher a ficha B2B. Sem 'use server': definições e chamada à API.
const S = (d: string) => ({ type: ['string', 'null'], description: d })
const N = (d: string) => ({ type: ['number', 'null'], description: d })

/** Campos que a IA procura no contrato (chave = coluna de b2b_escolas). Se não estiver escrito no contrato, deve devolver null. */
export const CAMPOS_CONTRATO: Record<string, object> = {
  cnpj: S('CNPJ da escola contratante (com pontuação 00.000.000/0000-00)'),
  razao_social: S('Razão social da escola contratante'),
  nome_plataforma: S('Nome fantasia / nome pelo qual a escola é conhecida'),
  inscricao_estadual: S('Inscrição estadual da escola; "isento" se o contrato disser isento'),
  cep: S('CEP da escola'), rua: S('Rua/avenida (sem o número)'), numero_end: S('Número do endereço'), complemento: S('Complemento'),
  bairro: S('Bairro'), cidade: S('Cidade'), uf: S('Sigla do estado (2 letras)'),
  legal_nome: S('Nome do representante legal que assina pela escola'), legal_email: S('E-mail do representante legal'),
  portal_nome: S('Nome do contato principal/administrativo da escola'), portal_email: S('E-mail do contato principal'), portal_telefone: S('Telefone/WhatsApp do contato principal'),
  fin_nome: S('Nome do responsável financeiro'), fin_email: S('E-mail do financeiro'), fin_telefone: S('Telefone do financeiro'),
  rec_nome: S('Quem recebe os kits na escola'), rec_telefone: S('Telefone de quem recebe os kits'),
  valor_contrato: N('Valor TOTAL do contrato em reais (número, sem R$)'),
  num_parcelas: N('Número de parcelas'),
  primeira_parcela: S('Data de vencimento da 1ª parcela no formato AAAA-MM-DD'),
  forma_pagamento: { type: ['string', 'null'], enum: ['Boleto', 'Boleto e Pix', 'Pix', null], description: 'Forma de pagamento' },
  juros_mes: N('Juros de mora ao mês em % (ex.: 1)'), multa: N('Multa por atraso em % (ex.: 2)'),
  descontos: S('Descontos e bonificações previstos'),
  k_inf2: N('Quantidade de kits/alunos do Infantil II'), k_inf3: N('Infantil III'), k_inf4: N('Infantil IV'), k_inf5: N('Infantil V'),
  k_1ano: N('1º ano'), k_2ano: N('2º ano'), k_3ano: N('3º ano'), k_4ano: N('4º ano'), k_5ano: N('5º ano'),
  esp_desc: S('Descrição de kits especiais (ex.: só Inglês, sem Inglês)'), esp_qtd: N('Quantidade de kits especiais'),
  p_infantil: N('Preço acordado por kit do Infantil (R$)'), p_1ano: N('Preço por kit do 1º ano (R$)'), p_2a5: N('Preço por kit do 2º ao 5º ano (R$)'), p_especial: N('Preço do kit especial (R$)'),
  inicio_ano_letivo: S('Início do ano letivo AAAA-MM-DD'),
}

const PROMPT = `Você lê contratos da Cidade Viva Education com escolas parceiras (kits Paideia por boleto, ano letivo 2027) e extrai dados para o cadastro.
Regras: devolva SOMENTE o que está escrito no documento; se um dado não aparece, use null. Nunca invente nem deduza. Valores monetários em número (ponto decimal). Datas AAAA-MM-DD.
A CONTRATANTE é a escola (não a Cidade Viva Education nem a Eskolare). Use a ferramenta registrar_dados_contrato.`

export async function lerContratoComIA(arquivo: Buffer, extensao: string): Promise<{ ok: true; dados: Record<string, unknown> } | { ok: false; error: string }> {
  const chave = process.env.ANTHROPIC_API_KEY
  if (!chave) return { ok: false, error: 'A leitura automática ainda não foi ativada: falta a chave ANTHROPIC_API_KEY na Vercel (Settings › Environment Variables).' }
  const ext = extensao.toLowerCase()
  const bloco = ext === 'pdf'
    ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: arquivo.toString('base64') } }
    : ['png', 'jpg', 'jpeg'].includes(ext)
      ? { type: 'image', source: { type: 'base64', media_type: ext === 'png' ? 'image/png' : 'image/jpeg', data: arquivo.toString('base64') } }
      : null
  if (!bloco) return { ok: false, error: 'Só é possível ler contrato em PDF, PNG ou JPG (Word não).' }
  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': chave, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: 'claude-sonnet-5-5', max_tokens: 4096,
      tools: [{ name: 'registrar_dados_contrato', description: 'Registra os dados encontrados no contrato', input_schema: { type: 'object', properties: CAMPOS_CONTRATO } }],
      tool_choice: { type: 'tool', name: 'registrar_dados_contrato' },
      messages: [{ role: 'user', content: [bloco, { type: 'text', text: PROMPT }] }],
    }),
  })
  const j: any = await resp.json().catch(() => null)
  if (!resp.ok) return { ok: false, error: `Falha ao ler o contrato (${resp.status}): ${j?.error?.message ?? 'erro desconhecido'}` }
  const uso = (j?.content ?? []).find((c: any) => c.type === 'tool_use')
  if (!uso?.input) return { ok: false, error: 'A leitura não devolveu dados. Tente de novo.' }
  return { ok: true, dados: uso.input as Record<string, unknown> }
}
