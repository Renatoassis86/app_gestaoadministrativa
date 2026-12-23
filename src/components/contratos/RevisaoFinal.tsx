'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { salvarCampoB2B } from '@/lib/b2b-escolas-actions'
import { BLOCOS, calcular, fmtData, fmtMoeda, impedimentosParaValidar, obrigatoriosEmBranco, type Campo, type Registro } from '@/lib/b2b-escolas'
import type { Anexo } from '@/components/contratos/AnexosB2B'

const mostrar = (c: Campo, v: unknown) => {
  if (v == null || String(v).trim() === '') return ''
  if (c.tipo === 'moeda') return fmtMoeda(Number(v))
  if (c.tipo === 'data') return fmtData(String(v))
  if (c.tipo === 'simnao') return v === true ? 'sim' : v === false ? 'não' : ''
  if (c.tipo === 'pct') return `${String(v).replace('.', ',')}%`
  return String(v)
}

/** Resumo do formulário INTEIRO para conferência. Só depois de confirmar a escola vira "Validado" (pronta para o Renato gerar o pedido e os boletos). */
export function RevisaoFinal({ r, anexos, onFechar }: { r: Registro; anexos: Anexo[]; onFechar: () => void }) {
  const router = useRouter()
  const [gravando, setGravando] = useState(false)
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState(false)
  const falta = new Set(obrigatoriosEmBranco({ ...r, contrato_anexado: anexos.some(a => a.tipo === 'contrato') }).map(c => c.chave))
  const imp = impedimentosParaValidar({ ...r, contrato_anexado: anexos.some(a => a.tipo === 'contrato') })
  const c = calcular(r)
  const contratos = anexos.filter(a => a.tipo === 'contrato'), outros = anexos.filter(a => a.tipo !== 'contrato')

  async function confirmar() {
    setGravando(true); setErro('')
    const res = await salvarCampoB2B(r.id, 'status', 'Validado')
    setGravando(false)
    if (!res.ok) { setErro(res.error ?? 'Não foi possível validar'); return }
    setOk(true); router.refresh()
  }
  return (
    <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,.55)', zIndex: 60, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', overflow: 'auto', padding: '2rem 1rem' }}>
      <div style={{ background: '#fff', borderRadius: 16, maxWidth: 960, width: '100%', padding: '1.2rem 1.4rem', boxShadow: '0 20px 50px rgba(0,0,0,.35)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 900, color: '#0f172a' }}>Resumo para conferência: {r.escola}</h2>
          <button onClick={onFechar} style={{ marginLeft: 'auto', border: 'none', background: 'none', fontSize: '1.2rem', cursor: 'pointer' }} aria-label="Fechar">×</button>
        </div>
        <p style={{ fontSize: '.8rem', color: '#475569', margin: '.3rem 0 .8rem' }}>Confira o formulário inteiro. <strong style={{ color: '#b91c1c' }}>Em vermelho</strong> o que falta. Se estiver tudo certo, confirme: a escola fica <strong>Validada</strong> e o Renato gera o pedido e os boletos.</p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '.7rem', marginBottom: '.9rem' }}>
          <Caixa ok={contratos.length > 0} t={contratos.length ? `✓ Contrato anexado (${contratos.length})` : 'Contrato NÃO anexado'} />
          <Caixa ok={outros.length > 0} neutro t={outros.length ? `${outros.length} aditivo(s)/outro(s) anexado(s)` : 'Nenhum aditivo/outro anexado'} />
          <Caixa ok={r.logo_enviada === true} t={r.logo_enviada ? '✓ Logo anexada' : 'Logo NÃO anexada'} />
        </div>

        {BLOCOS.filter(b => b.id !== 'controle').map(b => (
          <div key={b.id} style={{ marginBottom: '.7rem' }}>
            <div style={{ fontSize: '.78rem', fontWeight: 900, color: '#15803d', borderBottom: '1px solid #e2e8f0', paddingBottom: 2, marginBottom: 4 }}>{b.titulo}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '.15rem .9rem' }}>
              {b.campos.filter(k => k.tipo !== 'arquivo' && k.chave !== 'logo_enviada').map(k => {
                const v = mostrar(k, r[k.chave]), falta1 = falta.has(k.chave)
                return (
                  <div key={k.chave} style={{ display: 'flex', gap: 6, fontSize: '.76rem', padding: '1px 4px', borderRadius: 4, background: falta1 ? '#fee2e2' : (r.a_conferir ?? []).includes(k.chave) && v ? '#fef9c3' : undefined }}>
                    <span style={{ color: '#64748b', minWidth: 130 }}>{k.rotulo.replace(/ \(.*/, '')}{k.obrig ? ' *' : ''}</span>
                    <strong style={{ color: v ? '#0f172a' : falta1 ? '#b91c1c' : '#94a3b8', overflowWrap: 'anywhere' }}>{v || (falta1 ? 'FALTA' : '—')}</strong>
                  </div>
                )
              })}
            </div>
          </div>
        ))}

        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '.6rem .8rem', fontSize: '.8rem', margin: '.4rem 0 .8rem' }}>
          <strong>Conta do pedido:</strong> {c.totalKits} kits · valor do pedido <strong>{c.valorPedido > 0 ? fmtMoeda(c.valorPedido) : '—'}</strong> · valor do contrato <strong>{r.valor_contrato != null ? fmtMoeda(Number(r.valor_contrato)) : '—'}</strong> · diferença <strong style={{ color: c.diferenca == null || c.diferenca !== 0 ? '#b91c1c' : '#15803d' }}>{c.diferenca == null ? 'sem valor do contrato' : fmtMoeda(c.diferenca)}</strong>
          {c.valorParcela != null && <> · {r.num_parcelas}x de <strong>{fmtMoeda(c.valorParcela)}</strong></>}
          {c.datasParcelas.length > 0 && <div style={{ color: '#475569', marginTop: 2 }}>Datas: {c.datasParcelas.map(fmtData).join(' · ')}</div>}
        </div>

        {imp.length > 0 && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: '.6rem .8rem', fontSize: '.8rem', color: '#991b1b', marginBottom: '.8rem' }}>
            <strong>Falta para salvar o cadastro:</strong>
            <ul style={{ margin: '.2rem 0 0 1rem', padding: 0 }}>{imp.map((m, i) => <li key={i}>{m}</li>)}</ul>
          </div>
        )}
        {erro && <p style={{ color: '#991b1b', fontSize: '.82rem', fontWeight: 700 }}>{erro}</p>}
        {ok ? (
          <div style={{ background: '#f0fdf4', border: '2px solid #86efac', borderRadius: 10, padding: '.7rem .9rem', color: '#14532d', fontWeight: 800 }}>
            ✓ Cadastro salvo com sucesso! Agora vamos fazer o cadastro da loja no B2B da Eskolare.
            <div style={{ fontWeight: 600, fontSize: '.8rem', marginTop: 4 }}>A escola ficou como Validada. O Renato cria o acordo, gera o pedido e os boletos.</div>
            <div><button onClick={onFechar} style={{ marginTop: 6, border: 'none', background: '#16a34a', color: '#fff', fontWeight: 800, borderRadius: 999, padding: '.4rem 1.1rem', cursor: 'pointer' }}>Fechar</button></div>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button onClick={onFechar} style={{ border: '1px solid #cbd5e1', background: '#fff', color: '#334155', fontWeight: 800, borderRadius: 999, padding: '.55rem 1.2rem', cursor: 'pointer' }}>Voltar e corrigir</button>
            <button onClick={confirmar} disabled={gravando || imp.length > 0 || r.status === 'Validado'} style={{ border: 'none', background: imp.length || r.status === 'Validado' ? '#cbd5e1' : '#16a34a', color: '#fff', fontWeight: 900, borderRadius: 999, padding: '.55rem 1.4rem', cursor: imp.length ? 'not-allowed' : 'pointer' }}>{r.status === 'Validado' ? 'Já validada' : gravando ? 'Salvando…' : '✓ Salvar cadastro e liberar para a loja B2B'}</button>
          </div>
        )}
      </div>
    </div>
  )
}
function Caixa({ ok, t, neutro }: { ok: boolean; t: string; neutro?: boolean }) {
  return <div style={{ border: `2px solid ${ok ? '#86efac' : neutro ? '#e2e8f0' : '#ef4444'}`, background: ok ? '#f0fdf4' : neutro ? '#f8fafc' : '#fef2f2', color: ok ? '#15803d' : neutro ? '#64748b' : '#b91c1c', borderRadius: 10, padding: '.45rem .7rem', fontSize: '.8rem', fontWeight: 800 }}>{t}</div>
}
