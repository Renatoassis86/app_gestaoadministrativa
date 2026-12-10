'use client'

import { useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { BUCKET_CONTRATOS } from '@/lib/contratos'
import { fmtData } from '@/lib/b2b-escolas'
import type { ArquivoContrato } from '@/components/contratos/ArquivosEscola'
import type { Registro } from '@/lib/b2b-escolas'

export interface Anexo { id: string; nome: string; path: string; tipo: 'contrato' | 'aditivo' | 'outro'; data?: string }
const TIPOS = [
  { id: 'contrato', titulo: 'Contrato assinado', botao: '⬆ ANEXAR CONTRATO', dica: 'PDF do contrato. Pode anexar mais de um.' },
  { id: 'aditivo', titulo: 'Aditivos e outros documentos', botao: '⬆ ANEXAR ADITIVO / OUTRO', dica: 'Termos aditivos ou qualquer outro documento da escola.' },
] as const

// Anexos da escola B2B: contratos e aditivos (quantos quiser). Escola vinculada guarda em contratos_arquivos; sem vínculo, direto na pasta da ficha.
export function anexosIniciais(r: Registro, arquivos: ArquivoContrato[]): Anexo[] {
  if (r.escola_id) return arquivos.map(a => ({ id: a.id, nome: a.nome, path: a.path, tipo: (a.categoria === 'aditivo' ? 'aditivo' : a.categoria === 'outro' ? 'outro' : 'contrato') as Anexo['tipo'], data: a.created_at?.slice(0, 10) }))
  return (r.contratos_diretos ?? []).map(a => ({ id: a.id, nome: a.nome, path: a.path, tipo: (a.tipo === 'aditivo' ? 'aditivo' : a.tipo === 'outro' ? 'outro' : 'contrato') as Anexo['tipo'] }))
}

/** Remove o arquivo do armazenamento (e do cadastro de arquivos, se a escola tem vínculo). */
export async function removerAnexo(r: Registro, a: Anexo): Promise<string | null> {
  const sb = createClient()
  if (r.escola_id) { const { error } = await sb.from('contratos_arquivos').delete().eq('id', a.id); if (error) return error.message }
  await sb.storage.from(BUCKET_CONTRATOS).remove([a.path])
  return null
}

export function AnexosB2B({ r, lista, setLista, onNovo }: { r: Registro; lista: Anexo[]; setLista: (f: (l: Anexo[]) => Anexo[]) => void; onNovo: (a: Anexo) => void }) {
  const [envTipo, setEnvTipo] = useState<string | null>(null)
  const [erro, setErro] = useState('')
  const refs = useRef<Record<string, HTMLInputElement | null>>({})

  async function enviar(tipo: Anexo['tipo'], ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0]; if (!file) return
    if (file.size > 20 * 1024 * 1024) { setErro('Arquivo acima de 20 MB.'); return }
    setEnvTipo(tipo); setErro('')
    const sb = createClient()
    const seguro = file.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '_')
    const path = r.escola_id ? `${r.escola_id}/${Date.now()}_${seguro}` : `b2b/${r.id}/${tipo}_${Date.now()}_${seguro}`
    const up = await sb.storage.from(BUCKET_CONTRATOS).upload(path, file, { contentType: file.type, upsert: false })
    if (up.error) { setErro(up.error.message); setEnvTipo(null); return }
    let novo: Anexo = { id: path, nome: file.name, path, tipo }
    if (r.escola_id) {
      const { data, error } = await sb.from('contratos_arquivos').insert({ escola_id: r.escola_id, nome: file.name, path, tamanho: file.size, tipo: file.type, categoria: tipo }).select('id, nome, path, created_at').single()
      if (error || !data) { await sb.storage.from(BUCKET_CONTRATOS).remove([path]); setErro(error?.message ?? 'Erro ao registrar o arquivo.'); setEnvTipo(null); return }
      novo = { id: data.id, nome: data.nome, path: data.path, tipo, data: String(data.created_at).slice(0, 10) }
    }
    setLista(l => [novo, ...l]); setEnvTipo(null); onNovo(novo)
    const el = refs.current[tipo]; if (el) el.value = ''
  }
  async function abrir(a: Anexo) {
    const { data, error } = await createClient().storage.from(BUCKET_CONTRATOS).createSignedUrl(a.path, 120)
    if (error || !data) { setErro(error?.message ?? 'Não foi possível abrir o arquivo.'); return }
    window.open(data.signedUrl, '_blank', 'noopener')
  }
  async function tirar(a: Anexo) {
    if (!confirm(`Remover "${a.nome}"?`)) return
    const e = await removerAnexo(r, a); if (e) { setErro(e); return }
    setLista(l => l.filter(x => x.path !== a.path))
  }

  return (
    <div style={{ display: 'grid', gap: '.8rem' }}>
      {TIPOS.map(t => {
        const itens = lista.filter(a => (t.id === 'contrato' ? a.tipo === 'contrato' : a.tipo !== 'contrato'))
        const ok = t.id === 'contrato' ? itens.length > 0 : true
        return (
          <div key={t.id} style={{ background: ok ? '#f0fdf4' : '#fef2f2', border: `2px solid ${ok ? '#86efac' : '#ef4444'}`, borderRadius: 14, padding: '.8rem 1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '.8rem', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 220px' }}>
                <div style={{ fontSize: '.88rem', fontWeight: 800, color: ok ? '#15803d' : '#b91c1c' }}>{t.id === 'contrato' ? (ok ? `✓ ${t.titulo} (${itens.length})` : `${t.titulo}: falta anexar`) : `${t.titulo}${itens.length ? ` (${itens.length})` : ''}`}</div>
                <div style={{ fontSize: '.72rem', color: '#64748b' }}>{t.dica}</div>
              </div>
              <input ref={el => { refs.current[t.id] = el }} id={`anexo-${t.id}-${r.id}`} type="file" hidden accept=".pdf,.docx,.png,.jpg,.jpeg" onChange={ev => enviar(t.id, ev)} />
              <label htmlFor={`anexo-${t.id}-${r.id}`} style={{ padding: '.7rem 1.4rem', borderRadius: 10, background: envTipo === t.id ? '#94a3b8' : t.id === 'contrato' ? '#dc2626' : '#0369a1', color: '#fff', fontWeight: 900, fontSize: '.88rem', letterSpacing: '.02em', cursor: envTipo === t.id ? 'wait' : 'pointer', boxShadow: '0 2px 6px rgba(0,0,0,.18)', whiteSpace: 'nowrap' }}>
                {envTipo === t.id ? 'Enviando…' : t.botao}
              </label>
            </div>
            {itens.length > 0 && (
              <div style={{ marginTop: '.55rem', display: 'grid', gap: '.25rem' }}>
                {itens.map(a => (
                  <div key={a.path} style={{ display: 'flex', justifyContent: 'space-between', gap: '.5rem', fontSize: '.78rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '.25rem .55rem' }}>
                    <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <button type="button" onClick={() => abrir(a)} style={{ border: 'none', background: 'none', color: '#15803d', fontWeight: 800, cursor: 'pointer', padding: 0 }}>{a.nome}</button>
                      <span style={{ color: '#64748b' }}> · {a.tipo === 'aditivo' ? 'aditivo' : a.tipo === 'outro' ? 'outro' : 'contrato'}{a.data ? ` · ${fmtData(a.data)}` : ''}</span>
                    </span>
                    <button type="button" onClick={() => tirar(a)} aria-label={`Remover ${a.nome}`} style={{ border: 'none', background: 'none', color: '#b91c1c', cursor: 'pointer', fontWeight: 800 }}>×</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}
      {erro && <p style={{ margin: 0, color: '#991b1b', fontSize: '.78rem' }}>{erro}</p>}
    </div>
  )
}
