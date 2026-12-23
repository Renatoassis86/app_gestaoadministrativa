'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { exigirEquipe } from '@/lib/eskolare-servidor'
import { BUCKET_CONTRATOS } from '@/lib/contratos'

// Documentos (contratos, aditivos e outros) de cada escola. Uma única porta de entrada para TODAS as telas do módulo:
// o envio é liberado pelo servidor (link assinado) e o registro grava em contratos_arquivos, então o arquivo aparece
// ao mesmo tempo no cartão da escola, no Repositório e na ficha B2B, sem anexar duas vezes.
// Não depende da permissão de gravação do usuário no armazenamento (era o erro "new row violates row-level security policy").

const seguro = (n: string) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-120)
type Res<T = object> = Promise<({ ok: true } & T) | { ok: false; error: string }>

async function quem() {
  const u = await exigirEquipe()
  if (!u) return null
  return u
}

export interface ArquivoRegistrado { id: string; nome: string; path: string; tamanho: number | null; categoria: string; created_at: string }

/** 1) Autoriza o envio direto do navegador ao armazenamento. */
export async function prepararUploadEscola(escolaId: string, nomeArquivo: string): Res<{ path: string; token: string }> {
  const u = await quem(); if (!u) return { ok: false, error: 'Sem permissão ou sessão expirada. Entre novamente.' }
  if (!escolaId) return { ok: false, error: 'Escola não informada.' }
  const path = `${escolaId}/${Date.now()}_${seguro(nomeArquivo)}`
  const { data, error } = await createAdminClient().storage.from(BUCKET_CONTRATOS).createSignedUploadUrl(path)
  if (error || !data) return { ok: false, error: error?.message ?? 'Não foi possível preparar o envio.' }
  return { ok: true, path, token: data.token }
}

/** 2) Registra o arquivo já enviado em contratos_arquivos. */
export async function registrarArquivoEscola(p: { escolaId: string; path: string; nome: string; tamanho: number; tipo: string; categoria: string; linha?: 'paideia' | 'bilinguismo' }): Res<{ arquivo: ArquivoRegistrado }> {
  const u = await quem(); if (!u) return { ok: false, error: 'Sem permissão ou sessão expirada. Entre novamente.' }
  if (!p.path.startsWith(`${p.escolaId}/`) || p.path.includes('..')) return { ok: false, error: 'Caminho inválido para esta escola.' }
  const admin = createAdminClient()
  const base: Record<string, unknown> = { escola_id: p.escolaId, nome: p.nome, path: p.path, tamanho: p.tamanho, tipo: p.tipo, categoria: p.categoria, created_by: u.user.id }
  const r = await admin.from('contratos_arquivos').insert(p.linha === 'bilinguismo' ? { ...base, linha: 'bilinguismo' } : base).select('id, nome, path, tamanho, categoria, created_at').single()
  if (r.error || !r.data) {
    await admin.storage.from(BUCKET_CONTRATOS).remove([p.path])
    return { ok: false, error: r.error?.message ?? 'Erro ao registrar o arquivo.' }
  }
  revalidatePath('/contratos', 'layout')
  return { ok: true, arquivo: r.data as ArquivoRegistrado }
}

/** Link temporário para abrir o arquivo (2 min). */
export async function urlArquivo(path: string): Res<{ url: string }> {
  const u = await quem(); if (!u) return { ok: false, error: 'Sem permissão ou sessão expirada. Entre novamente.' }
  if (path.includes('..')) return { ok: false, error: 'Caminho inválido.' }
  const { data, error } = await createAdminClient().storage.from(BUCKET_CONTRATOS).createSignedUrl(path, 120)
  if (error || !data) return { ok: false, error: error?.message ?? 'Não foi possível abrir o arquivo.' }
  return { ok: true, url: data.signedUrl }
}

/** Remove o arquivo (registro e armazenamento). */
export async function removerArquivoEscola(id: string): Res {
  const u = await quem(); if (!u) return { ok: false, error: 'Sem permissão ou sessão expirada. Entre novamente.' }
  const admin = createAdminClient()
  const { data: a } = await admin.from('contratos_arquivos').select('id, path').eq('id', id).maybeSingle()
  if (!a) return { ok: false, error: 'Arquivo não encontrado.' }
  const { error } = await admin.from('contratos_arquivos').delete().eq('id', id)
  if (error) return { ok: false, error: error.message }
  await admin.storage.from(BUCKET_CONTRATOS).remove([a.path])
  revalidatePath('/contratos', 'layout')
  return { ok: true }
}
