'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { BUCKET_CONTRATOS } from '@/lib/contratos'
import { prepararUploadBilingue, processarContratoBilingue } from '@/lib/contratos-bilinguismo-ia'

interface Item { nome: string; estado: 'fila' | 'lendo' | 'ok' | 'erro'; msg?: string }

// Vários contratos de uma vez: cada um é enviado, lido pela IA e vira (ou atualiza) o cartão da escola.
export function SubirContratosBilingue() {
  const router = useRouter()
  const ref = useRef<HTMLInputElement>(null)
  const [itens, setItens] = useState<Item[]>([])
  const [rodando, setRodando] = useState(false)
  const marca = (i: number, p: Partial<Item>) => setItens(l => l.map((x, k) => k === i ? { ...x, ...p } : x))

  async function enviar(ev: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(ev.target.files ?? [])
    if (!files.length) return
    setRodando(true); setItens(files.map(f => ({ nome: f.name, estado: 'fila' as const })))
    const sb = createClient()
    for (let i = 0; i < files.length; i++) {
      const f = files[i]
      marca(i, { estado: 'lendo', msg: 'Enviando…' })
      if (f.size > 20 * 1024 * 1024) { marca(i, { estado: 'erro', msg: 'Arquivo acima de 20 MB.' }); continue }
      const prep = await prepararUploadBilingue(f.name)
      if (!prep.ok || !prep.path || !prep.token) { marca(i, { estado: 'erro', msg: prep.error }); continue }
      const up = await sb.storage.from(BUCKET_CONTRATOS).uploadToSignedUrl(prep.path, prep.token, f, { contentType: f.type })
      if (up.error) { marca(i, { estado: 'erro', msg: up.error.message }); continue }
      marca(i, { msg: 'Lendo o contrato…' })
      const r = await processarContratoBilingue(prep.path, f.name)
      if (!r.ok) marca(i, { estado: 'erro', msg: r.error })
      else marca(i, { estado: 'ok', msg: `${r.criada ? 'Cartão criado' : 'Anexado ao cartão'}: ${r.escola} (${r.tipo === 'aditivo' ? 'termo aditivo' : 'contrato'})` })
    }
    setRodando(false); if (ref.current) ref.current.value = ''
    router.refresh()
  }

  return (
    <div style={{ marginBottom: '1.1rem', padding: '.9rem 1.1rem', border: '2px dashed #c4b5fd', borderRadius: 14, background: '#faf5ff' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.75rem', alignItems: 'center' }}>
        <div style={{ flex: '1 1 260px' }}>
          <strong style={{ color: '#6d28d9', fontSize: '.88rem' }}>🪄 Suba um ou vários contratos de uma vez</strong>
          <p style={{ margin: '.15rem 0 0', fontSize: '.75rem', color: '#64748b' }}>O sistema lê cada arquivo (PDF ou imagem), cria o cartão da escola se ela ainda não existir — mesmo que não seja do Paideia — e anexa o contrato.</p>
        </div>
        <input ref={ref} id="sub-bi" type="file" multiple accept=".pdf,.png,.jpg,.jpeg" hidden onChange={enviar} disabled={rodando} />
        <label htmlFor="sub-bi" style={{ padding: '.5rem 1.1rem', borderRadius: 9999, background: rodando ? '#94a3b8' : '#7c3aed', color: '#fff', fontWeight: 700, fontSize: '.8rem', cursor: rodando ? 'wait' : 'pointer' }}>
          {rodando ? 'Processando…' : '⬆ Subir contratos'}
        </label>
      </div>
      {itens.length > 0 && (
        <ul style={{ listStyle: 'none', margin: '.7rem 0 0', padding: 0, display: 'grid', gap: '.25rem', fontSize: '.76rem' }}>
          {itens.map((it, i) => (
            <li key={i} style={{ color: it.estado === 'erro' ? '#991b1b' : it.estado === 'ok' ? '#15803d' : '#475569' }}>
              {it.estado === 'ok' ? '✓' : it.estado === 'erro' ? '✕' : it.estado === 'lendo' ? '…' : '·'} <strong>{it.nome}</strong>{it.msg ? ` — ${it.msg}` : ''}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
