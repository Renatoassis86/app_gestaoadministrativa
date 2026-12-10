'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { extrairContratoB2B, salvarCampoB2B, type DivergenciaContrato } from '@/lib/b2b-escolas-actions'

// Lê o contrato anexado e preenche a ficha. Roda sozinho quando um contrato novo é anexado (autoPath) e também sob demanda.
export function ExtratorContrato({ id, caminho, autoPath, aoRemover }: { id: string; caminho: string | null; autoPath: string | null; aoRemover: (path: string) => Promise<void> }) {
  const router = useRouter()
  const [lendo, setLendo] = useState(false)
  const [res, setRes] = useState<Awaited<ReturnType<typeof extrairContratoB2B>> | null>(null)
  const [dif, setDif] = useState<DivergenciaContrato[]>([])
  const feito = useRef<string | null>(null)
  const [lido, setLido] = useState<string | null>(null)

  async function ler(path: string) {
    setLendo(true); setRes(null); setLido(path)
    const r = await extrairContratoB2B(id, path)
    setLendo(false); setRes(r); setDif(r.diferentes ?? [])
    if (r.ok) router.refresh()
  }
  useEffect(() => { if (autoPath && feito.current !== autoPath) { feito.current = autoPath; ler(autoPath) } }, [autoPath]) // eslint-disable-line react-hooks/exhaustive-deps

  async function usar(d: DivergenciaContrato) {
    const r = await salvarCampoB2B(id, d.chave, d.contrato)
    if (r.ok) { setDif(l => l.filter(x => x.chave !== d.chave)); router.refresh() } else alert(r.error)
  }
  const alvo = caminho ?? autoPath
  return (
    <div style={{ marginTop: 8 }}>
      <button type="button" disabled={lendo || !alvo} onClick={() => alvo && ler(alvo)} style={{ padding: '.4rem .9rem', borderRadius: 999, border: 'none', background: !alvo ? '#cbd5e1' : '#7c3aed', color: '#fff', fontWeight: 800, fontSize: '.76rem', cursor: lendo ? 'wait' : alvo ? 'pointer' : 'not-allowed' }}>
        {lendo ? 'Lendo o contrato…' : '🪄 Ler o contrato e preencher a ficha'}
      </button>
      {!alvo && <span style={{ fontSize: '.7rem', color: '#64748b', marginLeft: 8 }}>anexe o PDF primeiro</span>}
      {res && !res.ok && <div style={{ marginTop: 6, fontSize: '.76rem', color: '#b91c1c', fontWeight: 700 }}>{res.error}</div>}
      {res?.ok && res.naoEhDaEscola && (
        <div style={{ marginTop: 8, background: '#fef2f2', border: '2px solid #ef4444', borderRadius: 10, padding: '.6rem .8rem', fontSize: '.82rem', color: '#991b1b' }}>
          <strong>⚠ {res.naoEhDaEscola.mensagem}</strong>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
            {lido && <button type="button" onClick={async () => { await aoRemover(lido); setRes(null) }} style={{ border: 'none', background: '#dc2626', color: '#fff', fontWeight: 800, fontSize: '.76rem', borderRadius: 999, padding: '.3rem .9rem', cursor: 'pointer' }}>Remover este arquivo</button>}
            {res.naoEhDaEscola.cnpjContrato && lido && <button type="button" onClick={async () => { const x = await salvarCampoB2B(id, 'cnpj', res.naoEhDaEscola!.cnpjContrato!); if (x.ok) ler(lido); else alert(x.error) }} style={{ border: '1px solid #7c3aed', background: '#fff', color: '#7c3aed', fontWeight: 800, fontSize: '.76rem', borderRadius: 999, padding: '.3rem .9rem', cursor: 'pointer' }}>O CNPJ da ficha está errado: usar o do contrato e ler de novo</button>}
          </div>
        </div>
      )}
      {res?.ok && !res.naoEhDaEscola && (
        <div style={{ marginTop: 6, fontSize: '.76rem', color: '#334155' }}>
          {res.nada && <div>O contrato não trouxe nenhum dado novo.</div>}
          {!!res.preenchidos?.length && <div style={{ color: '#15803d' }}><strong>{res.preenchidos.length} campo(s) preenchido(s) pelo contrato</strong> (em amarelo, para conferir): {res.preenchidos.map(p => p.campo).join(', ')}.</div>}
          {dif.length > 0 && (
            <div style={{ marginTop: 4, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '.4rem .6rem' }}>
              <strong style={{ color: '#92400e' }}>O contrato diz outra coisa em {dif.length} campo(s). Nada foi alterado; escolha:</strong>
              {dif.map(d => (
                <div key={d.chave} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 3 }}>
                  <span style={{ minWidth: 150, fontWeight: 700 }}>{d.rotulo}</span>
                  <span>ficha: <strong>{d.ficha}</strong></span><span>contrato: <strong>{d.contrato}</strong></span>
                  <button type="button" onClick={() => usar(d)} style={{ border: '1px solid #7c3aed', background: '#fff', color: '#7c3aed', fontWeight: 800, fontSize: '.7rem', borderRadius: 999, padding: '.1rem .6rem', cursor: 'pointer' }}>usar o do contrato</button>
                  <button type="button" onClick={() => setDif(l => l.filter(x => x.chave !== d.chave))} style={{ border: 'none', background: 'none', color: '#64748b', fontSize: '.7rem', cursor: 'pointer' }}>manter a ficha</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
