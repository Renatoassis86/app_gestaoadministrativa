'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { criarB2BGuiado } from '@/lib/b2b-escolas-actions'
import { fmtCnpj, type Registro } from '@/lib/b2b-escolas'
import { AnexosB2B, removerAnexo, type Anexo } from '@/components/contratos/AnexosB2B'
import { ExtratorContrato } from '@/components/contratos/ExtratorContrato'

const campo: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '.6rem .75rem', fontSize: '.95rem', border: '1px solid #cbd5e1', borderRadius: 10, fontFamily: 'inherit' }

// Cadastro guiado: 1) nome e CNPJ  2) anexar o contrato (a plataforma lê e propõe o preenchimento)  3) pronto, escola na lista.
export function NovaEscolaB2B({ onFechar }: { onFechar: () => void }) {
  const router = useRouter()
  const [passo, setPasso] = useState<1 | 2 | 3>(1)
  const [nome, setNome] = useState(''); const [cnpj, setCnpj] = useState('')
  const [criando, setCriando] = useState(false); const [erro, setErro] = useState('')
  const [r, setR] = useState<Registro | null>(null)
  const [anexos, setAnexos] = useState<Anexo[]>([])
  const [novo, setNovo] = useState<string | null>(null)

  async function criar() {
    setCriando(true); setErro('')
    const res = await criarB2BGuiado(nome, cnpj)
    setCriando(false)
    if (!res.ok || !res.registro) { setErro(res.error ?? 'Erro ao criar'); return }
    setR(res.registro as Registro); setPasso(2); router.refresh()
  }
  const tirar = async (path: string) => { const a = anexos.find(x => x.path === path); if (!a || !r) return; const e = await removerAnexo(r, a); if (e) { setErro(e); return } setAnexos(l => l.filter(x => x.path !== path)); router.refresh() }
  const bolinha = (n: number, t: string) => <div style={{ display: 'flex', alignItems: 'center', gap: 6, opacity: passo >= n ? 1 : .45 }}><span style={{ width: 24, height: 24, borderRadius: '50%', background: passo > n ? '#16a34a' : passo === n ? '#0f172a' : '#cbd5e1', color: '#fff', fontWeight: 900, fontSize: '.8rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{passo > n ? '✓' : n}</span><span style={{ fontSize: '.8rem', fontWeight: 800 }}>{t}</span></div>
  const concluir = () => { router.refresh(); onFechar() }

  return (
    <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,.55)', zIndex: 60, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', overflow: 'auto', padding: '2.5rem 1rem' }}>
      <div style={{ background: '#fff', borderRadius: 16, maxWidth: 780, width: '100%', padding: '1.2rem 1.4rem', boxShadow: '0 20px 50px rgba(0,0,0,.35)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '.8rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 900 }}>Cadastrar nova escola B2B</h2>
          <button onClick={passo === 1 ? onFechar : concluir} style={{ marginLeft: 'auto', border: 'none', background: 'none', fontSize: '1.3rem', cursor: 'pointer' }} aria-label="Fechar">×</button>
        </div>
        <div style={{ display: 'flex', gap: '1.2rem', flexWrap: 'wrap', marginBottom: '1rem' }}>{bolinha(1, 'Nome e CNPJ')}{bolinha(2, 'Contrato')}{bolinha(3, 'Pronto')}</div>

        {passo === 1 && (
          <div style={{ display: 'grid', gap: '.8rem' }}>
            <p style={{ margin: 0, fontSize: '.85rem', color: '#475569' }}>Só precisamos do nome e do CNPJ. Depois você anexa o contrato e a plataforma preenche o resto.</p>
            <label style={{ fontSize: '.8rem', fontWeight: 800 }}>Nome da escola<input autoFocus value={nome} onChange={e => setNome(e.target.value)} style={{ ...campo, marginTop: 4 }} placeholder="Ex.: Colégio Exemplo" /></label>
            <label style={{ fontSize: '.8rem', fontWeight: 800 }}>CNPJ<input value={cnpj} onChange={e => setCnpj(fmtCnpj(e.target.value))} inputMode="numeric" style={{ ...campo, marginTop: 4 }} placeholder="00.000.000/0000-00" onKeyDown={e => { if (e.key === 'Enter' && nome.trim() && cnpj) criar() }} /></label>
            {erro && <div style={{ color: '#991b1b', fontSize: '.84rem', fontWeight: 700, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '.4rem .6rem' }}>{erro}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button onClick={onFechar} style={{ border: '1px solid #cbd5e1', background: '#fff', borderRadius: 999, padding: '.5rem 1.1rem', fontWeight: 700, cursor: 'pointer' }}>Cancelar</button>
              <button onClick={criar} disabled={criando || !nome.trim() || cnpj.replace(/\D/g, '').length < 14} style={{ border: 'none', background: !nome.trim() || cnpj.replace(/\D/g, '').length < 14 ? '#cbd5e1' : '#16a34a', color: '#fff', borderRadius: 999, padding: '.5rem 1.3rem', fontWeight: 900, cursor: 'pointer' }}>{criando ? 'Criando…' : 'Continuar'}</button>
            </div>
          </div>
        )}

        {passo === 2 && r && (
          <div>
            <p style={{ margin: '0 0 .6rem', fontSize: '.85rem', color: '#475569' }}><strong>{r.escola}</strong> criada. Agora anexe o <strong>contrato assinado</strong>: a plataforma lê o PDF e mostra o que ele traz para você confirmar. Se o contrato for de outra escola, ela avisa.</p>
            <AnexosB2B r={r} lista={anexos} setLista={setAnexos} soContrato onNovo={a => setNovo(a.path)} />
            <ExtratorContrato id={r.id} caminho={anexos.find(a => a.tipo === 'contrato')?.path ?? null} autoPath={novo} aoRemover={tirar} />
            {erro && <div style={{ color: '#991b1b', fontSize: '.8rem', marginTop: 6 }}>{erro}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: '1rem', flexWrap: 'wrap' }}>
              <button onClick={() => setPasso(3)} style={{ border: '1px solid #cbd5e1', background: '#fff', borderRadius: 999, padding: '.5rem 1.1rem', fontWeight: 700, cursor: 'pointer' }}>{anexos.some(a => a.tipo === 'contrato') ? 'Concluir' : 'Pular (anexar depois na ficha)'}</button>
            </div>
          </div>
        )}

        {passo === 3 && r && (
          <div style={{ display: 'grid', gap: '.7rem' }}>
            <div style={{ background: '#f0fdf4', border: '2px solid #86efac', borderRadius: 12, padding: '.8rem 1rem', color: '#14532d', fontWeight: 800 }}>✓ {r.escola} está na lista de escolas.{anexos.some(a => a.tipo === 'contrato') ? '' : ' Falta anexar o contrato (faça isso na ficha).'}</div>
            <p style={{ margin: 0, fontSize: '.84rem', color: '#475569' }}>Abra a ficha para completar o que estiver em vermelho (inscrição estadual, logo etc.) e depois use <b>Revisar e confirmar o cadastro</b>.</p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button onClick={concluir} style={{ border: '1px solid #cbd5e1', background: '#fff', borderRadius: 999, padding: '.5rem 1.1rem', fontWeight: 700, cursor: 'pointer' }}>Ver na lista</button>
              <Link href={`/contratos/b2b/${r.id}`} style={{ background: '#16a34a', color: '#fff', borderRadius: 999, padding: '.55rem 1.3rem', fontWeight: 900, textDecoration: 'none' }}>Abrir a ficha →</Link>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
