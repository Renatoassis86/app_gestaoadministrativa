'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ExtratorContrato } from '@/components/contratos/ExtratorContrato'
import { AnexosB2B, anexosIniciais, removerAnexo, type Anexo } from '@/components/contratos/AnexosB2B'
import { RevisaoFinal } from '@/components/contratos/RevisaoFinal'
import { LogoB2B } from '@/components/contratos/LogoB2B'
import { ArquivosEscola, type ArquivoContrato } from '@/components/contratos/ArquivosEscola'
import { COR_STATUS } from '@/components/contratos/B2BLista'
import { confirmarCamposB2B, salvarCampoB2B, removerB2B } from '@/lib/b2b-escolas-actions'
import {
  BLOCOS, aConferir, calcular, erroDeFormato, fmtData, fmtMoeda, impedimentosParaValidar, alertaPrazo, percentualPreenchido, obrigatoriosEmBranco, rotuloCurto,
  type Campo, type Registro,
} from '@/lib/b2b-escolas'

export interface Evento { id: string; campo: string; valor_anterior: string | null; valor_novo: string | null; usuario_nome: string | null; created_at: string }
const rotuloDe = (chave: string) => chave === 'arquivo' ? 'Arquivo (contrato/aditivo)' : BLOCOS.flatMap(b => b.campos).find(c => c.chave === chave)?.rotulo ?? chave

const base: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '.42rem .55rem', fontSize: '.84rem', border: '1px solid #cbd5e1', borderRadius: 8, background: '#fff', color: '#0f172a', fontFamily: 'inherit', minWidth: 0 }

function exibir(c: Campo, v: unknown): string {
  if (v == null) return ''
  if (c.tipo === 'moeda') return fmtMoeda(Number(v))
  if (c.tipo === 'pct') return String(v).replace('.', ',')
  if (c.tipo === 'simnao') return v === true ? 'sim' : v === false ? 'não' : ''
  return String(v)
}

// Pré-salvamento: enquanto a pessoa digita, o rascunho é gravado sozinho ~1,2 s depois da última tecla (e ao sair do campo).
function CampoInput({ c, r, onSalvar, desabilitado }: { c: Campo; r: Registro; onSalvar: (c: Campo, v: string) => void; desabilitado?: boolean }) {
  const atual = exibir(c, r[c.chave])
  const [v, setV] = useState(atual)
  const foco = useRef(false)
  const ultimo = useRef(atual)            // último valor já enviado ao servidor
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => { if (!foco.current) { setV(atual); ultimo.current = atual } }, [atual])
  const enviar = (valor: string) => { if (timer.current) clearTimeout(timer.current); if (valor !== ultimo.current) { ultimo.current = valor; onSalvar(c, valor) } }
  const digitar = (valor: string) => { setV(valor); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => enviar(valor), 1200) }
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  if (c.tipo === 'sel' || c.tipo === 'uf' || c.tipo === 'simnao') {
    const ops = c.tipo === 'uf' ? ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'] : c.tipo === 'simnao' ? ['sim', 'não'] : [...(c.opcoes ?? [])]
    return <select disabled={desabilitado} value={v} style={base} onChange={e => { setV(e.target.value); enviar(e.target.value) }}><option value="">—</option>{ops.map(o => <option key={o}>{o}</option>)}</select>
  }
  const comum = { onFocus: () => { foco.current = true }, onBlur: () => { foco.current = false; enviar(v) } }
  if (c.tipo === 'longo') return <textarea disabled={desabilitado} value={v} rows={Math.max(2, Math.ceil(v.length / 60))} style={{ ...base, resize: 'vertical' }} onChange={e => digitar(e.target.value)} {...comum} />
  return <input disabled={desabilitado} value={v} type={c.tipo === 'data' ? 'date' : 'text'} placeholder={c.padrao ? `padrão ${c.padrao}` : undefined} style={base}
    inputMode={['int', 'moeda', 'pct', 'cep', 'tel'].includes(c.tipo) ? 'decimal' : undefined}
    onChange={e => digitar(e.target.value)} {...comum} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
}

export function B2BFicha({ r, historico, arquivos, mostrarHistorico = false }: { r: Registro; historico: Evento[]; arquivos: ArquivoContrato[]; mostrarHistorico?: boolean }) {
  const router = useRouter()
  const [pend, start] = useTransition()
  const [msg, setMsg] = useState<{ t: 'ok' | 'erro'; m: string } | null>(null)
  const [novoContrato, setNovoContrato] = useState<string | null>(null)
  const [revisando, setRevisando] = useState(false)
  const [salvoEm, setSalvoEm] = useState<string | null>(null)
  const [anexos, setAnexos] = useState<Anexo[]>(() => anexosIniciais(r, arquivos))
  const caminhoContrato = anexos.find(a => a.tipo === 'contrato')?.path ?? null
  const tirarDoContrato = async (path: string) => { const a = anexos.find(x => x.path === path); if (!a) return; const e = await removerAnexo(r, a); if (e) { setMsg({ t: 'erro', m: e }); return } setAnexos(l => l.filter(x => x.path !== path)); router.refresh() }
  const calc = calcular(r)
  const pct = percentualPreenchido(r)
  const faltam = new Set(obrigatoriosEmBranco(r).map(c => c.chave))
  const imp = impedimentosParaValidar({ ...r, contrato_anexado: r.contrato_anexado || anexos.some(a => a.tipo === 'contrato') })
  const alerta = alertaPrazo(r)
  const cor = COR_STATUS[r.status] ?? COR_STATUS['A validar']

  async function salvar(c: Campo, valor: string) {
    const res = await salvarCampoB2B(r.id, c.chave, valor)
    if (!res.ok) { setMsg({ t: 'erro', m: res.error ?? 'Erro' }); router.refresh(); return }
    setSalvoEm(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }))
    setMsg({ t: 'ok', m: res.status && res.status !== r.status && c.chave !== 'status' ? `Salvo. Status voltou para “${res.status}” porque a escola deixou de atender às regras.` : 'Rascunho salvo automaticamente' })
    if (c.chave === 'cep' && typeof res.valor === 'string' && res.valor.replace(/\D/g, '').length === 8) await buscarCep(res.valor)
    router.refresh()
  }
  async function buscarCep(cep: string) {
    try {
      const resp = await fetch(`https://viacep.com.br/ws/${cep.replace(/\D/g, '')}/json/`)
      const d = await resp.json()
      if (d.erro) { setMsg({ t: 'erro', m: 'CEP não encontrado. Confira o número.' }); return }
      const mapa: [string, string][] = [['rua', d.logradouro], ['bairro', d.bairro], ['cidade', d.localidade], ['uf', d.uf]]
      for (const [k, v] of mapa) if (v) await salvarCampoB2B(r.id, k, v)
      setMsg({ t: 'ok', m: 'Endereço preenchido pelo CEP. Confira o número e o complemento.' })
    } catch { setMsg({ t: 'erro', m: 'Não foi possível consultar o CEP agora. Preencha o endereço à mão.' }) }
  }
  const remover = () => {
    if (!confirm(`Remover "${r.escola}" da planilha de boletos (B2B)? Só este registro é apagado; a escola no CRM e os arquivos do contrato continuam. Não dá para desfazer.`)) return
    start(async () => {
      const res = await removerB2B(r.id)
      if (!res.ok) { setMsg({ t: 'erro', m: res.error ?? 'Não foi possível remover.' }); return }
      router.push('/contratos/b2b/planilha'); router.refresh()
    })
  }
  const confirmar = (chaves: string[]) => start(async () => { const res = await confirmarCamposB2B(r.id, chaves); setMsg(res.ok ? { t: 'ok', m: 'Confirmado' } : { t: 'erro', m: res.error ?? 'Erro' }); router.refresh() })

  return (
    <section style={{ display: 'grid', gap: '1rem' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.7rem', alignItems: 'center' }}>
        <Link href="/contratos/b2b" style={{ fontSize: '.8rem', color: '#15803d', fontWeight: 700 }}>← Escolas</Link>
        <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>{r.numero ? `${r.numero}. ` : ''}{r.escola}</h2>
        <span style={{ fontSize: '.72rem', fontWeight: 800, padding: '.2rem .65rem', borderRadius: 999, color: cor.fg, background: cor.bg, border: `1px solid ${cor.bd}` }}>{r.status}</span>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: '.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '.76rem', fontWeight: 700, color: msg?.t === 'erro' ? '#b91c1c' : '#047857', maxWidth: 360 }}>{pend ? 'Salvando…' : msg?.m}{salvoEm && msg?.t !== 'erro' ? ` · ${salvoEm}` : ''}</span>
          <button onClick={() => setRevisando(true)} style={{ padding: '.5rem 1.2rem', borderRadius: 9999, background: '#16a34a', color: '#fff', border: 'none', fontWeight: 900, fontSize: '.84rem', cursor: 'pointer' }}>✓ Revisar e confirmar o cadastro</button>
          <a href={`/contratos/b2b/${r.id}/pdf`} target="_blank" rel="noreferrer" style={{ padding: '.45rem 1rem', borderRadius: 9999, background: '#fff', color: '#15803d', border: '1px solid #bbf7d0', fontWeight: 700, fontSize: '.8rem', textDecoration: 'none' }}>⬇ Ficha em PDF</a>
          <button type="button" onClick={remover} disabled={pend} style={{ padding: '.45rem 1rem', borderRadius: 9999, background: '#fff', color: '#b91c1c', border: '1px solid #fecaca', fontWeight: 700, fontSize: '.8rem', cursor: 'pointer' }}>🗑 Remover da planilha</button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '.8rem' }}>
        <div>
          <AnexosB2B r={r} lista={anexos} setLista={setAnexos} onNovo={a => { setNovoContrato(a.path); router.refresh() }} />
          <ExtratorContrato id={r.id} caminho={caminhoContrato} autoPath={novoContrato} aoRemover={tirarDoContrato} />
          <div style={{ fontSize: '.7rem', color: '#64748b', marginTop: 4 }}>Ao anexar, a plataforma lê o documento e mostra um resumo do que ele traz. Só atualiza a ficha depois que você marcar e confirmar. Se o contrato for de outra escola, ela avisa.</div>
        </div>
        <div style={{ background: r.logo_enviada ? '#f0fdf4' : '#fef2f2', border: `2px solid ${r.logo_enviada ? '#86efac' : '#ef4444'}`, borderRadius: 14, padding: '.8rem 1rem' }}>
          <div style={{ fontSize: '.84rem', fontWeight: 800, color: r.logo_enviada ? '#15803d' : '#b91c1c', marginBottom: 6 }}>{r.logo_enviada ? '✓ Logo anexada' : 'Anexe a logo da escola (PNG, até 5 MB)'}</div>
          <LogoB2B id={r.id} enviada={r.logo_enviada === true} altura={34} onEnviada={() => { setMsg({ t: 'ok', m: 'Logo anexada' }); router.refresh() }} />
        </div>
      </div>

      {imp.length === 0 && <div style={{ background: '#f0fdf4', border: '2px solid #86efac', borderRadius: 12, padding: '.6rem .9rem', fontSize: '.86rem', color: '#14532d', fontWeight: 800 }}>✓ Dados desta escola OK: a loja B2B já pode ser criada na Eskolare.{r.status !== 'Validado' ? ' Clique em “Revisar e confirmar o cadastro” para salvar.' : ''}</div>}
      {alerta && <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, padding: '.6rem .9rem', fontSize: '.82rem', color: '#991b1b', fontWeight: 700 }}>⚠ {alerta}</div>}
      {r.status !== 'Validado' && imp.length > 0 && (
        <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 12, padding: '.6rem .9rem', fontSize: '.8rem', color: '#92400e' }}>
          <strong>Para validar falta:</strong> <ul style={{ margin: '.25rem 0 0 1rem', padding: 0 }}>{imp.map((m, i) => <li key={i}>{m}</li>)}</ul>
        </div>
      )}
      {(r.a_conferir ?? []).length > 0 && (
        <div style={{ background: '#fefce8', border: '1px solid #fde047', borderRadius: 12, padding: '.55rem .9rem', fontSize: '.8rem', color: '#854d0e', display: 'flex', gap: '.7rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <span><strong>{r.a_conferir!.length} campo(s) vieram da carga inicial e estão “a conferir”</strong> (em amarelo). Editar ou clicar em ✓ confirma.</span>
          <button onClick={() => confirmar(r.a_conferir!)} disabled={pend} style={{ padding: '.3rem .8rem', borderRadius: 9999, border: '1px solid #fde047', background: '#fff', color: '#854d0e', fontWeight: 700, fontSize: '.74rem', cursor: 'pointer' }}>Confirmar todos</button>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '.8rem' }}>
        <Resumo t="Preenchido" v={`${pct}%`} s="dos campos obrigatórios" />
        <Resumo t="Total de kits" v={String(calc.totalKits)} s="séries + especiais" />
        <Resumo t="Valor do pedido" v={calc.valorPedido > 0 ? fmtMoeda(calc.valorPedido) : '—'} s="kits × preços acordados" />
        <Resumo t="Diferença p/ contrato" v={calc.diferenca == null ? '—' : fmtMoeda(calc.diferenca)} s={calc.diferenca == null ? 'sem valor do contrato' : calc.diferenca === 0 ? 'confere' : 'pedido − contrato'} cor={calc.diferenca == null ? undefined : calc.diferenca !== 0 ? '#b91c1c' : '#15803d'} />
        <Resumo t="Valor de cada parcela" v={fmtMoeda(calc.valorParcela) || '—'} s={r.num_parcelas ? `${r.num_parcelas}x` : 'sem nº de parcelas'} />
      </div>
      {calc.datasParcelas.length > 0 && (
        <div style={{ fontSize: '.78rem', color: '#475569' }}><strong>Datas das parcelas:</strong> {calc.datasParcelas.map(fmtData).join(' · ')}{r.parcelas_mesmo_dia === false ? ' (a escola pediu datas diferentes: ajustar à mão)' : ''}</div>
      )}

      {BLOCOS.map(b => (
        <div key={b.id} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '1rem 1.2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '.6rem', marginBottom: '.7rem' }}>
            <h3 style={{ margin: 0, fontSize: '.9rem', fontWeight: 800, color: '#15803d' }}>{b.titulo}</h3>
            {b.campos.some(c => aConferir(r, c.chave)) && <button onClick={() => confirmar(b.campos.map(c => c.chave))} disabled={pend} style={{ border: 'none', background: 'transparent', color: '#854d0e', fontWeight: 700, fontSize: '.72rem', cursor: 'pointer' }}>✓ confirmar bloco</button>}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '.75rem' }}>
            {b.campos.filter(c => c.tipo !== 'arquivo' && c.chave !== 'logo_enviada').map(c => {
              const conf = aConferir(r, c.chave), vaz = c.obrig && faltam.has(c.chave), err = erroDeFormato(c, r[c.chave])
              return (
                <div key={c.chave} style={{ minWidth: 0, borderRadius: 10, padding: '.4rem .5rem', background: conf ? '#fef9c3' : vaz ? '#fef2f2' : 'transparent', border: `1px solid ${conf ? '#fde047' : vaz ? '#fecaca' : 'transparent'}`, gridColumn: c.tipo === 'longo' ? '1 / -1' : undefined }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, fontSize: '.7rem', fontWeight: 700, color: '#475569', marginBottom: 3 }}>
                    <span>{rotuloCurto(c) === c.rotulo ? c.rotulo : c.rotulo}{c.obrig ? ' *' : ''}</span>
                    {conf && <button title="Confirmar este valor" onClick={() => confirmar([c.chave])} disabled={pend} style={{ border: 'none', background: 'transparent', color: '#854d0e', cursor: 'pointer', fontWeight: 800 }}>✓</button>}
                  </div>
                  {c.chave === 'logo_enviada' ? (
                    <LogoB2B id={r.id} enviada={r.logo_enviada === true} altura={34} onEnviada={() => { setMsg({ t: 'ok', m: 'Logo anexada' }); router.refresh() }} />
                  ) : c.tipo === 'arquivo' ? (
                    <div style={{ fontSize: '.78rem', color: r.contrato_anexado ? '#15803d' : '#b91c1c', fontWeight: 700 }}>{r.contrato_anexado ? '✓ Contrato anexado (caixa no topo da página)' : 'Sem contrato: use o botão ANEXAR CONTRATO no topo da página'}</div>
                  ) : (
                    <CampoInput key={`${r.id}-${c.chave}`} c={c} r={r} onSalvar={salvar} desabilitado={c.chave === 'status' ? false : false} />
                  )}
                  {err && <div style={{ fontSize: '.7rem', color: '#b91c1c', marginTop: 3 }}>{err}</div>}
                  {c.ajuda && !err && <div style={{ fontSize: '.68rem', color: '#94a3b8', marginTop: 3 }}>{c.ajuda}</div>}
                </div>
              )
            })}
          </div>
        </div>
      ))}

      {mostrarHistorico && <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '1rem 1.2rem' }}>
        <h3 style={{ margin: '0 0 .6rem', fontSize: '.9rem', fontWeight: 800, color: '#0f172a' }}>Histórico de alterações</h3>
        {historico.length === 0 ? <p style={{ margin: 0, fontSize: '.8rem', color: '#64748b' }}>Nenhuma alteração registrada ainda.</p> : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '.78rem' }}>
            <thead><tr>{['Quando', 'Quem', 'Campo', 'Antes', 'Depois'].map(h => <th key={h} style={{ textAlign: 'left', padding: '.3rem .4rem', color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>)}</tr></thead>
            <tbody>{historico.map(e => (
              <tr key={e.id}>
                <td style={{ padding: '.3rem .4rem', whiteSpace: 'nowrap' }}>{new Date(e.created_at).toLocaleString('pt-BR')}</td>
                <td style={{ padding: '.3rem .4rem' }}>{e.usuario_nome ?? '—'}</td>
                <td style={{ padding: '.3rem .4rem' }}>{rotuloDe(e.campo)}</td>
                <td style={{ padding: '.3rem .4rem', color: '#64748b' }}>{e.valor_anterior ?? '—'}</td>
                <td style={{ padding: '.3rem .4rem', fontWeight: 700 }}>{e.valor_novo ?? '—'}</td>
              </tr>))}</tbody>
          </table>
        )}
      </div>}
      {revisando && <RevisaoFinal r={r} anexos={anexos} onFechar={() => setRevisando(false)} />}
    </section>
  )
}

function Resumo({ t, v, s, cor }: { t: string; v: string; s: string; cor?: string }) {
  return (
    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '.8rem 1rem', minWidth: 0 }}>
      <div style={{ fontSize: '.62rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.06em', color: '#94a3b8' }}>{t}</div>
      <div style={{ fontSize: '1.3rem', fontWeight: 800, color: cor ?? '#0f172a' }}>{v}</div>
      <div style={{ fontSize: '.72rem', color: '#64748b' }}>{s}</div>
    </div>
  )
}
