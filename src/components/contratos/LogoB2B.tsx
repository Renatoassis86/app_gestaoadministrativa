'use client'

import { useRef, useState } from 'react'
import { enviarLogoB2B, urlLogoB2B } from '@/lib/b2b-escolas-actions'

// Anexo da logo (PNG até 5 MB) de uma escola B2B. Usado na ficha e na planilha.
export function LogoB2B({ id, enviada, onEnviada, altura = 26 }: { id: string; enviada: boolean; onEnviada: () => void; altura?: number }) {
  const ref = useRef<HTMLInputElement>(null)
  const [env, setEnv] = useState(false); const [erro, setErro] = useState('')
  async function enviar(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0]; if (!file) return
    setEnv(true); setErro('')
    const fd = new FormData(); fd.set('arquivo', file)
    const r = await enviarLogoB2B(id, fd)
    setEnv(false); if (ref.current) ref.current.value = ''
    if (!r.ok) { setErro(r.error ?? 'Erro ao enviar'); return }
    onEnviada()
  }
  async function abrir() {
    const r = await urlLogoB2B(id)
    if (!r.ok || !r.url) { setErro(r.error ?? 'Não abriu'); return }
    window.open(r.url, '_blank', 'noopener')
  }
  const dom = `logo-${id}`
  return (
    <div style={{ display: 'flex', gap: 4, alignItems: 'center', background: enviada ? '#f0fdf4' : '#f8fafc', border: `1px solid ${enviada ? '#86efac' : '#cbd5e1'}`, borderRadius: 4, padding: '1px 4px', height: altura, boxSizing: 'border-box' }} title={erro || (enviada ? 'Logo anexada (PNG)' : 'Anexar a logo da escola (PNG, até 5 MB)')}>
      <input ref={ref} id={dom} type="file" hidden accept="image/png" onChange={enviar} />
      {enviada && <button type="button" onClick={abrir} style={{ border: 'none', background: 'none', color: '#15803d', fontWeight: 800, fontSize: '.66rem', cursor: 'pointer', padding: 0 }}>✓ ver</button>}
      <label htmlFor={dom} style={{ marginLeft: enviada ? 'auto' : 0, color: enviada ? '#64748b' : '#0369a1', fontWeight: 800, fontSize: '.66rem', cursor: env ? 'wait' : 'pointer', whiteSpace: 'nowrap' }}>{env ? 'enviando…' : enviada ? 'trocar' : '⬆ logo PNG'}</label>
      {erro && <span style={{ color: '#b91c1c', fontSize: '.6rem' }}>!</span>}
    </div>
  )
}
