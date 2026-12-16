'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { exigirComercial } from '@/lib/eskolare-servidor'
import { BUCKET_CONTRATOS } from '@/lib/contratos'
import { lerDocumentoComIA } from '@/lib/b2b-contrato-ia'

const seguro = (n: string) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-120)
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const soDigitos = (s: unknown) => String(s ?? '').replace(/\D/g, '')
const MIME: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }
const SQL_FALTA = 'Falta rodar o SQL do Bilinguismo (coluna bilingue_id em contratos_arquivos). Peça ao administrador para executá-lo no Supabase.'

async function quem() {
  const u = await exigirComercial(); if (!u) return { erro: 'Sem permissão (somente comercial).' as const }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { erro: 'Sessão expirada. Entre novamente.' as const }
  return { user }
}

const PROMPT = () => `Você lê contratos e termos aditivos do BILINGUISMO (programa de inglês) da Cidade Viva Education com escolas parceiras.
Regras: devolva SOMENTE o que está escrito no documento; se um dado não aparece, use null. Nunca invente. Valores como número (ponto decimal, sem R$). Datas AAAA-MM-DD.
A CONTRATANTE é a escola (não a Cidade Viva Education nem a Associação Cidade Viva).
Responda APENAS com um objeto JSON (sem markdown) com as chaves:
- escola: nome pelo qual a escola é conhecida (nome fantasia; se não houver, razão social)
- razao_social, cnpj, cidade, uf
- tipo_documento: "contrato" ou "aditivo"
- data_assinatura, vigencia_inicio, vigencia_fim
- valor_total: valor total do contrato em reais
- valor_parcela, num_parcelas
- qtd_alunos: quantidade de alunos contratados, se constar
- representante, representante_cargo, representante_email, representante_telefone
- objeto: resumo do que foi contratado, em até 2 frases
- observacoes: condições especiais relevantes, em até 2 frases`

type Extras = Record<string, unknown>
const CHAVES = ['razao_social', 'cnpj', 'cidade', 'uf', 'data_assinatura', 'vigencia_inicio', 'vigencia_fim', 'valor_total', 'valor_parcela', 'num_parcelas', 'qtd_alunos', 'representante', 'representante_cargo', 'representante_email', 'representante_telefone', 'objeto', 'observacoes']

/** 1) Envio direto ao armazenamento por link assinado (não depende da permissão de escrita do usuário). */
export async function prepararUploadBilingue(nomeArquivo: string): Promise<{ ok: boolean; path?: string; token?: string; error?: string }> {
  const q = await quem(); if ('erro' in q) return { ok: false, error: q.erro }
  const path = `bilinguismo/${q.user.id}/${Date.now()}_${seguro(nomeArquivo)}`
  const { data, error } = await createAdminClient().storage.from(BUCKET_CONTRATOS).createSignedUploadUrl(path)
  if (error || !data) return { ok: false, error: error?.message ?? 'Não foi possível preparar o envio.' }
  return { ok: true, path, token: data.token }
}

async function guardar(userId: string, cardId: string, escolaId: string | null, path: string, nome: string, categoria: string) {
  const admin = createAdminClient()
  const arq = path.split('/').pop()!
  const destino = `bilinguismo/${cardId}/${arq}`
  const mv = await admin.storage.from(BUCKET_CONTRATOS).move(path, destino)
  if (mv.error) return mv.error.message
  const info = await admin.storage.from(BUCKET_CONTRATOS).list(`bilinguismo/${cardId}`, { search: arq })
  const ext = (arq.split('.').pop() ?? '').toLowerCase()
  const { error } = await admin.from('contratos_arquivos').insert({
    escola_id: escolaId, bilingue_id: cardId, linha: 'bilinguismo', nome, path: destino,
    tamanho: info.data?.[0]?.metadata?.size ?? null, tipo: MIME[ext] ?? 'application/octet-stream', categoria, created_by: userId,
  })
  if (error) { await admin.storage.from(BUCKET_CONTRATOS).remove([destino]); return /bilingue_id|null value/.test(error.message) ? SQL_FALTA : error.message }
  return null
}

/** Anexo manual (sem leitura): usado no botão do cartão, com ou sem escola vinculada. */
export async function anexarBilingue(cardId: string, path: string, nome: string, categoria: string): Promise<{ ok: boolean; error?: string }> {
  const q = await quem(); if ('erro' in q) return { ok: false, error: q.erro }
  if (!path.startsWith(`bilinguismo/${q.user.id}/`) || path.includes('..')) return { ok: false, error: 'Arquivo inválido.' }
  const admin = createAdminClient()
  const { data: card } = await admin.from('contratos_bilingue_escolas').select('id, escola_id').eq('id', cardId).maybeSingle()
  if (!card) return { ok: false, error: 'Cartão não encontrado.' }
  const e = await guardar(q.user.id, card.id, card.escola_id, path, nome, categoria)
  if (e) return { ok: false, error: e }
  revalidatePath('/contratos/bilinguismo', 'layout'); return { ok: true }
}

export async function removerArquivoBilingue(arquivoId: string): Promise<{ ok: boolean; error?: string }> {
  const q = await quem(); if ('erro' in q) return { ok: false, error: q.erro }
  const admin = createAdminClient()
  const { data: a } = await admin.from('contratos_arquivos').select('id, path, linha').eq('id', arquivoId).maybeSingle()
  if (!a || a.linha !== 'bilinguismo') return { ok: false, error: 'Arquivo não encontrado.' }
  const { error } = await admin.from('contratos_arquivos').delete().eq('id', arquivoId)
  if (error) return { ok: false, error: error.message }
  await admin.storage.from(BUCKET_CONTRATOS).remove([a.path])
  revalidatePath('/contratos/bilinguismo', 'layout'); return { ok: true }
}

/** 2) Lê o contrato com IA, acha (ou cria) o cartão da escola — com ou sem cadastro Paideia — e anexa o arquivo. */
export async function processarContratoBilingue(path: string, nome: string): Promise<{ ok: boolean; error?: string; cardId?: string; escola?: string; criada?: boolean; tipo?: string; resumo?: string }> {
  const q = await quem(); if ('erro' in q) return { ok: false, error: q.erro }
  if (!path.startsWith(`bilinguismo/${q.user.id}/`) || path.includes('..')) return { ok: false, error: 'Arquivo inválido.' }
  const admin = createAdminClient()
  const dl = await admin.storage.from(BUCKET_CONTRATOS).download(path)
  if (dl.error || !dl.data) return { ok: false, error: dl.error?.message ?? 'Não consegui abrir o arquivo enviado.' }
  const buf = Buffer.from(await dl.data.arrayBuffer())
  const lido = await lerDocumentoComIA(buf, path.split('.').pop() ?? '', PROMPT())
  if (!lido.ok) return { ok: false, error: lido.error }
  const d = lido.dados as Record<string, any>
  const escolaNome = String(d.escola ?? d.razao_social ?? '').trim()
  if (!escolaNome) return { ok: false, error: 'Não consegui identificar o nome da escola no documento. Anexe pelo cartão da escola.' }

  const extras: Extras = {}
  for (const k of CHAVES) if (d[k] != null && d[k] !== '') extras[k] = d[k]
  const { data: cards, error: eC } = await admin.from('contratos_bilingue_escolas').select('id, nome, escola_id, extras, ordem')
  if (eC) return { ok: false, error: eC.message }
  const cnpj = soDigitos(d.cnpj), n = norm(escolaNome)
  const achado = (cards ?? []).find(c => (cnpj.length === 14 && soDigitos((c.extras as Extras)?.cnpj) === cnpj) || norm(c.nome) === n)
    ?? (cards ?? []).find(c => { const x = norm(c.nome); return x.length > 4 && (x.includes(n) || n.includes(x)) })
  let cardId: string, escolaId: string | null, criada = false
  if (achado) {
    cardId = achado.id; escolaId = achado.escola_id
    const mescla = { ...extras, ...Object.fromEntries(Object.entries((achado.extras as Extras) ?? {}).filter(([, v]) => v != null && v !== '')) }
    await admin.from('contratos_bilingue_escolas').update({ extras: mescla }).eq('id', cardId)
  } else {
    const ordem = Math.max(0, ...(cards ?? []).map(c => c.ordem ?? 0)) + 1
    const { data: novo, error } = await admin.from('contratos_bilingue_escolas').insert({ nome: escolaNome, extras, ordem }).select('id').single()
    if (error || !novo) return { ok: false, error: error?.message ?? 'Não foi possível criar o cartão.' }
    cardId = novo.id; escolaId = null; criada = true
  }
  const tipo = d.tipo_documento === 'aditivo' ? 'aditivo' : 'contrato'
  const e = await guardar(q.user.id, cardId, escolaId, path, nome, tipo)
  if (e) return { ok: false, error: e }
  revalidatePath('/contratos/bilinguismo', 'layout')
  return { ok: true, cardId, escola: achado?.nome ?? escolaNome, criada, tipo, resumo: typeof d.objeto === 'string' ? d.objeto : undefined }
}
