'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { exigirComercial } from '@/lib/eskolare-servidor'
import { BUCKET_CONTRATOS } from '@/lib/contratos'
import { lerDocumentoComIA } from '@/lib/b2b-contrato-ia'
import { PROMPT_NOVO, normalizarNovo, type DadosNovoContrato } from '@/lib/contratos-ia'

const seguro = (n: string) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-120)

async function quem() {
  const u = await exigirComercial(); if (!u) return { erro: 'Sem permissão (somente comercial).' as const }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { erro: 'Sessão expirada. Entre novamente.' as const }
  return { supabase, user }
}

/** 1) O arquivo vai para uma pasta provisória da própria pessoa (novo/<login>/…) enquanto o formulário é preenchido. */
export async function prepararUploadContratoNovo(nomeArquivo: string): Promise<{ ok: boolean; path?: string; token?: string; error?: string }> {
  const q = await quem(); if ('erro' in q) return { ok: false, error: q.erro }
  const path = `novo/${q.user.id}/${Date.now()}_${seguro(nomeArquivo)}`
  const { data, error } = await createAdminClient().storage.from(BUCKET_CONTRATOS).createSignedUploadUrl(path)
  if (error || !data) return { ok: false, error: error?.message ?? 'Não foi possível preparar o envio.' }
  return { ok: true, path, token: data.token }
}

/** 2) Lê o contrato com IA e devolve os dados prontos para preencher o formulário. Nada é gravado no cadastro. */
export async function lerContratoNovo(path: string): Promise<{ ok: boolean; error?: string; dados?: DadosNovoContrato }> {
  const q = await quem(); if ('erro' in q) return { ok: false, error: q.erro }
  if (!path.startsWith(`novo/${q.user.id}/`) || path.includes('..')) return { ok: false, error: 'Arquivo inválido.' }
  const dl = await createAdminClient().storage.from(BUCKET_CONTRATOS).download(path)
  if (dl.error || !dl.data) return { ok: false, error: dl.error?.message ?? 'Não consegui abrir o arquivo enviado.' }
  const buf = Buffer.from(await dl.data.arrayBuffer())
  if (buf.length > 30 * 1024 * 1024) return { ok: false, error: 'Arquivo grande demais para leitura (máx. 30 MB).' }
  const lido = await lerDocumentoComIA(buf, path.split('.').pop() ?? '', PROMPT_NOVO())
  if (!lido.ok) return { ok: false, error: lido.error }
  return { ok: true, dados: normalizarNovo(lido.dados) }
}

/** 3) Depois que o contrato é cadastrado, o arquivo vai para a pasta da escola e aparece nos anexos dela. */
export async function anexarContratoNovo(escolaId: string, path: string, nome: string): Promise<{ ok: boolean; error?: string }> {
  const q = await quem(); if ('erro' in q) return { ok: false, error: q.erro }
  if (!path.startsWith(`novo/${q.user.id}/`) || path.includes('..')) return { ok: false, error: 'Arquivo inválido.' }
  const admin = createAdminClient()
  const destino = `${escolaId}/${Date.now()}_${path.split('/').pop()}`
  const mv = await admin.storage.from(BUCKET_CONTRATOS).move(path, destino)
  if (mv.error) return { ok: false, error: mv.error.message }
  const info = await admin.storage.from(BUCKET_CONTRATOS).list(escolaId, { search: destino.split('/').pop() })
  const tamanho = info.data?.[0]?.metadata?.size ?? null
  const { error } = await q.supabase.from('contratos_arquivos').insert({ escola_id: escolaId, nome, path: destino, tamanho, tipo: ({ pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' } as Record<string, string>)[(destino.split('.').pop() ?? '').toLowerCase()] ?? 'application/octet-stream', categoria: 'contrato', created_by: q.user.id })
  if (error) return { ok: false, error: error.message }
  revalidatePath('/contratos', 'layout')
  return { ok: true }
}
