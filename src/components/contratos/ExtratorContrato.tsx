'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { aplicarContratoB2B, extrairContratoB2B, salvarCampoB2B, type PropostaContrato } from '@/lib/b2b-escolas-actions'

// Lê o contrato/aditivo anexado e mostra um RESUMO do que ele traz. Nada é gravado até a pessoa marcar os campos e confirmar.
export function ExtratorContrato({ id, caminho, autoPath, aoRemover }: { id: string; caminho: string | null; autoPath: string | null; aoRemover: (path: string) => Promise<void> }) {
  const router = useRouter()
  const [lendo, setLendo] = useState(false)
  const [res, setRes] = useState<Awaited<ReturnType<typeof extrairContratoB2B>> | null>(null)
  const [lido, setLido] = useState<string | null>(null)
  const [marcados, setMarcados] = useState<Record<string, boolean>>({})
  const [gravando, setGravando] = useState(false)
  const [feitoMsg, setFeitoMsg] = useState('')
  const feito = useRef<string | null>(null)

  async function ler(path: string) {
    setLendo(true); setRes(null); setLido(path); setFeitoMsg('')
    const r = await extrairContratoB2B(id, path)
    setLendo(false); setRes(r)
    // campos em branco já vêm marcados; os que divergem da ficha vêm desmarcados (a pessoa decide)
    setMarcados(Object.fromEntries([...(r.novos ?? []).map(n => [n.chave, true]), ...(r.diferentes ?? []).map(n => [n.chave, false])]))
  }
  useEffect(() => { if (autoPath && feito.current !== autoPath) { feito.current = autoPath; ler(autoPath) } }, [autoPath]) // eslint-disable-line react-hooks/exhaustive-deps

  const todos: PropostaContrato[] = [...(res?.novos ?? []), ...(res?.diferentes ?? [])]
  const qtd = todos.filter(t => marcados[t.chave]).length
  async function confirmar() {
    setGravando(true)
    const r = await aplicarContratoB2B(id, todos.filter(t => marcados[t.chave]).map(t => ({ chave: t.chave, valor: t.contrato })))
    setGravando(false)
    if (!r.ok) { setFeitoMsg(r.error ?? 'Erro ao gravar'); return }
    setFeitoMsg(`✓ ${r.aplicados} campo(s) atualizado(s) na ficha.`); setRes(null); router.refresh()
  }
  const alvo = caminho ?? autoPath
  const linha = (t: PropostaContrato, divergente: boolean) => (
    <tr key={t.chave} style={{ background: divergente ? '#fffbeb' : '#f0fdf4' }}>
      <td style={{ padding: '.25rem .4rem' }}><input type="checkbox" checked={!!marcados[t.chave]} onChange={e => setMarcados(m => ({ ...m, [t.chave]: e.target.checked }))} /></td>
      <td style={{ padding: '.25rem .4rem', fontWeight: 700 }}>{t.rotulo}</td>
      <td style={{ padding: '.25rem .4rem', color: t.ficha ? '#0f172a' : '#94a3b8' }}>{t.ficha || '— (em branco)'}</td>
      <td style={{ padding: '.25rem .4rem', fontWeight: 800, color: '#6d28d9' }}>{t.contrato}</td>
    </tr>
  )
  return (
    <div style={{ marginTop: 8 }}>
      <button type="button" disabled={lendo || !alvo} onClick={() => alvo && ler(alvo)} style={{ padding: '.4rem .9rem', borderRadius: 999, border: 'none', background: !alvo ? '#cbd5e1' : '#7c3aed', color: '#fff', fontWeight: 800, fontSize: '.76rem', cursor: lendo ? 'wait' : alvo ? 'pointer' : 'not-allowed' }}>
        {lendo ? 'Lendo o documento…' : '🪄 Ler o contrato e propor o preenchimento'}
      </button>
      {!alvo && <span style={{ fontSize: '.7rem', color: '#64748b', marginLeft: 8 }}>anexe o PDF primeiro</span>}
      {feitoMsg && <div style={{ marginTop: 6, fontSize: '.78rem', fontWeight: 800, color: feitoMsg.startsWith('✓') ? '#15803d' : '#b91c1c' }}>{feitoMsg}</div>}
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
        <div style={{ marginTop: 8, border: '2px solid #7c3aed', borderRadius: 12, background: '#faf5ff', padding: '.7rem .9rem', fontSize: '.78rem', color: '#334155' }}>
          <div style={{ fontWeight: 900, color: '#6d28d9', fontSize: '.86rem' }}>Resumo do que o documento traz — nada foi gravado ainda</div>
          {res.nada || !todos.length ? <div style={{ marginTop: 4 }}>O documento não trouxe nenhum dado novo ou diferente da ficha.</div> : (
            <>
              <div style={{ margin: '.2rem 0 .4rem' }}><span style={{ background: '#dcfce7', padding: '0 6px', borderRadius: 4 }}>verde</span> = campo em branco que o documento preenche (já marcado) · <span style={{ background: '#fef3c7', padding: '0 6px', borderRadius: 4 }}>amarelo</span> = o documento diz outra coisa do que a ficha tem (desmarcado: marque só se o documento for o correto).</div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '.76rem' }}>
                  <thead><tr>{['', 'Campo', 'Na ficha hoje', 'No documento'].map(h => <th key={h} style={{ textAlign: 'left', padding: '.25rem .4rem', color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>)}</tr></thead>
                  <tbody>{(res.novos ?? []).map(t => linha(t, false))}{(res.diferentes ?? []).map(t => linha(t, true))}</tbody>
                </table>
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                <button type="button" disabled={gravando || !qtd} onClick={confirmar} style={{ border: 'none', background: qtd ? '#16a34a' : '#cbd5e1', color: '#fff', fontWeight: 900, fontSize: '.82rem', borderRadius: 999, padding: '.45rem 1.2rem', cursor: qtd ? 'pointer' : 'not-allowed' }}>{gravando ? 'Gravando…' : `Confirmar e atualizar a ficha (${qtd} campo${qtd === 1 ? '' : 's'})`}</button>
                <button type="button" onClick={() => setRes(null)} style={{ border: '1px solid #cbd5e1', background: '#fff', color: '#475569', fontWeight: 700, fontSize: '.78rem', borderRadius: 999, padding: '.4rem 1rem', cursor: 'pointer' }}>Descartar</button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
