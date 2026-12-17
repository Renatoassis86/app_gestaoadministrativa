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

const descricoes = () => Object.entries(CAMPOS_CONTRATO).map(([k, v]: [string, any]) => `- ${k}: ${v.description}${v.enum ? ' (um de: Boleto, Boleto e Pix, Pix)' : ''}`).join('\n')

const PROMPT = () => `Você lê contratos da Cidade Viva Education com escolas parceiras (kits Paideia por boleto, ano letivo 2027) e extrai dados para o cadastro.
Regras: devolva SOMENTE o que está escrito no documento; se um dado não aparece, use null. Nunca invente nem deduza. Valores monetários e quantidades como número (ponto decimal, sem R$). Datas AAAA-MM-DD.
A CONTRATANTE é a escola (não a Cidade Viva Education nem a Eskolare).
Responda APENAS com um objeto JSON (sem texto antes ou depois, sem markdown) com exatamente estas chaves:
${descricoes()}`

const extrairJson = (t: string): Record<string, unknown> | null => {
  const limpo = t.replace(/^```(?:json)?/i, '').replace(/```\s*$/, '').trim()
  const a = limpo.indexOf('{'), b = limpo.lastIndexOf('}')
  if (a < 0 || b <= a) return null
  try { return JSON.parse(limpo.slice(a, b + 1)) } catch { return null }
}

/** Chamada genérica: manda o PDF/imagem + instruções e devolve o JSON que a IA respondeu. */
export async function lerDocumentoComIA(arquivo: Buffer, extensao: string, prompt: string): Promise<{ ok: true; dados: Record<string, unknown> } | { ok: false; error: string }> {
  // tira espaço, quebra de linha e aspas coladas junto da chave (causa comum de "invalid x-api-key")
  const chave = process.env.ANTHROPIC_API_KEY?.trim().replace(/^["']+|["']+$/g, '').trim()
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
    body: JSON.stringify({ model: 'claude-sonnet-5-5', max_tokens: 8192, messages: [{ role: 'user', content: [bloco, { type: 'text', text: prompt }] }] }),
  })
  const j: any = await resp.json().catch(() => null)
  if (resp.status === 401 || resp.status === 403) return { ok: false, error: 'A leitura automática está indisponível: a chave ANTHROPIC_API_KEY da Vercel foi recusada pela Anthropic (inválida ou sem permissão). Preencha à mão; o arquivo enviado será anexado ao cadastrar.' }
  if (!resp.ok) return { ok: false, error: `Falha ao ler o contrato (${resp.status}): ${j?.error?.message ?? 'erro desconhecido'}. Preencha à mão; o arquivo enviado será anexado ao cadastrar.` }
  const texto = (j?.content ?? []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('\n')
  const dados = extrairJson(texto)
  if (!dados) return { ok: false, error: 'A leitura não devolveu dados no formato esperado. Tente de novo.' }
  return { ok: true, dados }
}

export const lerContratoComIA = (arquivo: Buffer, extensao: string) => lerDocumentoComIA(arquivo, extensao, PROMPT())
