'use client'

import { useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { BUCKET_CONTRATOS } from '@/lib/contratos'
import { fmtData } from '@/lib/b2b-escolas'
import { iniciarAnexoB2B, concluirAnexoB2B, removerArquivoB2B } from '@/lib/b2b-escolas-actions'
import { urlArquivo } from '@/lib/contratos-docs-actions'
import type { ArquivoContrato } from '@/components/contratos/ArquivosEscola'
import type { Registro } from '@/lib/b2b-escolas'

export interface Anexo { id: string; nome: string; path: string; tipo: 'contrato' | 'aditivo' | 'outro'; data?: string }
const TIPOS = [
  { id: 'contrato', titulo: 'Contrato assinado', botao: '⬆ ANEXAR CONTRATO', dica: 'PDF do contrato. Pode anexar mais de um.' },
  { id: 'aditivo', titulo: 'Aditivos e outros documentos', botao: '⬆ ANEXAR ADITIVO / OUTRO', dica: 'Termos aditivos, cartão CNPJ, procuração ou qualquer outro documento da escola. Pode anexar quantos precisar.' },
] as const

// Anexos da escola B2B: contratos e aditivos (quantos quiser). Escola vinculada guarda em contratos_arquivos; sem vínculo, direto na pasta da ficha.
export function anexosIniciais(r: Registro, arquivos: ArquivoContrato[]): Anexo[] {
  if (r.escola_id) return arquivos.map(a => ({ id: a.id, nome: a.nome, path: a.path, tipo: (a.categoria === 'aditivo' ? 'aditivo' : a.categoria === 'outro' ? 'outro' : 'contrato') as Anexo['tipo'], data: a.created_at?.slice(0, 10) }))
  return (r.contratos_diretos ?? []).map(a => ({ id: a.id, nome: a.nome, path: a.path, tipo: (a.tipo === 'aditivo' ? 'aditivo' : a.tipo === 'outro' ? 'outro' : 'contrato') as Anexo['tipo'] }))
}

/** Remove o arquivo do armazenamento (e do cadastro de arquivos, se a escola tem vínculo). */
export async function removerAnexo(r: Registro, a: Anexo): Promise<string | null> {
  const res = await removerArquivoB2B(r.id, a.path, r.escola_id ? a.id : null)
  return res.ok ? null : (res.error ?? 'Erro ao remover')
}

export function AnexosB2B({ r, lista, setLista, onNovo, soContrato = false }: { r: Registro; lista: Anexo[]; setLista: (f: (l: Anexo[]) => Anexo[]) => void; onNovo: (a: Anexo) => void; soContrato?: boolean }) {
  const [envTipo, setEnvTipo] = useState<string | null>(null)
  const [erro, setErro] = useState('')
  const [tipoExtra, setTipoExtra] = useState<'aditivo' | 'outro'>('aditivo')
  const [descricao, setDescricao] = useState('')
  const refs = useRef<Record<string, HTMLInputElement | null>>({})

  async function enviar(tipo: Anexo['tipo'], ev: React.ChangeEvent<HTMLInputElement>, desc = '') {
    const file = ev.target.files?.[0]; if (!file) return
    if (file.size > 20 * 1024 * 1024) { setErro('Arquivo acima de 20 MB.'); return }
    setEnvTipo(tipo); setErro('')
    const sb = createClient()
    const rotuloArq = desc.trim() ? `${desc.trim()} - ${file.name}` : file.name
    const prep = await iniciarAnexoB2B(r.id, tipo, file.name)
    if (!prep.ok || !prep.token || !prep.path) { setErro(prep.error ?? 'Não foi possível enviar.'); setEnvTipo(null); return }
    const up = await sb.storage.from(BUCKET_CONTRATOS).uploadToSignedUrl(prep.path, prep.token, file, { contentType: file.type })
    if (up.error) { setErro(up.error.message); setEnvTipo(null); return }
    const fim = await concluirAnexoB2B(r.id, prep.path, rotuloArq, file.size, file.type, tipo)
    if (!fim.ok) { setErro(fim.error ?? 'Erro ao registrar o arquivo.'); setEnvTipo(null); return }
    const novo: Anexo = { id: fim.id ?? prep.path, nome: rotuloArq, path: prep.path, tipo, data: fim.data }
    setLista(l => [novo, ...l]); setEnvTipo(null); onNovo(novo)
    if (desc) setDescricao('')
    for (const el of Object.values(refs.current)) if (el) el.value = ''
  }
  async function abrir(a: Anexo) {
    const res = await urlArquivo(a.path)
    if (!res.ok) { setErro(res.error); return }
    window.open(res.url, '_blank', 'noopener')
  }
  async function tirar(a: Anexo) {
    if (!confirm(`Remover "${a.nome}"?`)) return
    const e = await removerAnexo(r, a); if (e) { setErro(e); return }
    setLista(l => l.filter(x => x.path !== a.path))
  }

  return (
    <div style={{ display: 'grid', gap: '.8rem' }}>
      {TIPOS.filter(t => !soContrato || t.id === 'contrato').map(t => {
        const itens = lista.filter(a => (t.id === 'contrato' ? a.tipo === 'contrato' : a.tipo !== 'contrato'))
        const ok = t.id === 'contrato' ? itens.length > 0 : true
        return (
          <div key={t.id} style={{ background: ok ? '#f0fdf4' : '#fef2f2', border: `2px solid ${ok ? '#86efac' : '#ef4444'}`, borderRadius: 14, padding: '.8rem 1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '.8rem', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 220px' }}>
                <div style={{ fontSize: '.88rem', fontWeight: 800, color: ok ? '#15803d' : '#b91c1c' }}>{t.id === 'contrato' ? (ok ? `✓ ${t.titulo} (${itens.length})` : `${t.titulo}: falta anexar`) : `${t.titulo}${itens.length ? ` (${itens.length})` : ''}`}</div>
                <div style={{ fontSize: '.72rem', color: '#64748b' }}>{t.dica}</div>
              </div>
              {t.id !== 'contrato' && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', flex: '1 1 260px' }}>
                  <select value={tipoExtra} onChange={e => setTipoExtra(e.target.value as 'aditivo' | 'outro')} style={{ padding: '.45rem .5rem', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: '.78rem' }}>
                    <option value="aditivo">Termo aditivo</option><option value="outro">Outro documento</option>
                  </select>
                  <input value={descricao} onChange={e => setDescricao(e.target.value)} placeholder="Descrição (ex.: Aditivo 1, Cartão CNPJ, Procuração)" style={{ flex: '1 1 180px', padding: '.45rem .6rem', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: '.78rem', minWidth: 0 }} />
                </div>
              )}
              <input ref={el => { refs.current[t.id] = el }} id={`anexo-${t.id}-${r.id}`} type="file" hidden accept=".pdf,.docx,.png,.jpg,.jpeg" onChange={ev => enviar(t.id === 'contrato' ? 'contrato' : tipoExtra, ev, t.id === 'contrato' ? '' : descricao)} />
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
