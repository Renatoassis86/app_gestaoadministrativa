// Contrato único de entrada dos dados de Vendas B2B. Raspagem (hoje) e API (depois) entregam o mesmo formato.
import type { Acordo, Parcela } from './vendas-b2b.ts'

export type PayloadSync = {
  fonte: 'raspagem' | 'api'
  acordos: Omit<Acordo, 'fonte' | 'atualizado_em'>[]
  parcelas: Parcela[]
}

const STATUS_ACORDO = ['active', 'pending', 'canceled', 'draft']
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const dataIso = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))

/** Confere o corpo recebido. Devolve o primeiro erro encontrado ou o payload tipado. */
export function validarPayload(corpo: unknown): { erro: string } | { payload: PayloadSync } {
  const c = corpo as Partial<PayloadSync> | null
  if (!c || typeof c !== 'object') return { erro: 'Corpo inválido' }
  if (c.fonte !== 'raspagem' && c.fonte !== 'api') return { erro: 'fonte deve ser "raspagem" ou "api"' }
  if (!Array.isArray(c.acordos) || c.acordos.length === 0) return { erro: 'acordos vazio' }
  if (c.acordos.length > 500) return { erro: 'acordos demais (máx. 500)' }
  if (!Array.isArray(c.parcelas) || c.parcelas.length > 5000) return { erro: 'parcelas inválidas (máx. 5000)' }
  const codigos = new Set<string>()
  for (const a of c.acordos) {
    if (!a || typeof a.codigo !== 'string' || !/^[A-Z0-9-]{4,30}$/.test(a.codigo)) return { erro: 'código de acordo inválido' }
    if (typeof a.escola !== 'string' || !a.escola.trim()) return { erro: `escola em branco no acordo ${a.codigo}` }
    if (!STATUS_ACORDO.includes(a.status_acordo)) return { erro: `status inválido no acordo ${a.codigo}` }
    if (![a.valor_contratado, a.valor_realizado, a.alunos_previstos, a.alunos_realizados, a.ciclo].every(num)) return { erro: `número inválido no acordo ${a.codigo}` }
    if (a.valor_contratado < 0 || a.valor_realizado < 0) return { erro: `valor negativo no acordo ${a.codigo}` }
    codigos.add(a.codigo)
  }
  const vistos = new Set<string>()
  for (const p of c.parcelas) {
    if (!p || !codigos.has(p.acordo_codigo)) return { erro: 'parcela de acordo desconhecido' }
    if (!Number.isInteger(p.numero) || p.numero < 1) return { erro: `número de parcela inválido em ${p.acordo_codigo}` }
    if (!dataIso(p.vencimento)) return { erro: `vencimento inválido em ${p.acordo_codigo} parcela ${p.numero}` }
    if (!num(p.valor_previsto) || !num(p.valor_pago) || p.valor_previsto < 0 || p.valor_pago < 0) return { erro: `valor inválido em ${p.acordo_codigo} parcela ${p.numero}` }
    const k = `${p.acordo_codigo}#${p.numero}`
    if (vistos.has(k)) return { erro: `parcela repetida ${k}` }
    vistos.add(k)
  }
  return { payload: c as PayloadSync }
}

/**
 * Quando a plataforma só informa o total recebido do acordo (performedSales) e não o pagamento de cada parcela,
 * distribui o recebido da parcela mais antiga para a mais nova. É uma estimativa e fica marcada como tal na tela.
 */
export function alocarRealizado(parcelas: Parcela[], totalRecebido: number): Parcela[] {
  let resto = Math.round(totalRecebido * 100)
  return [...parcelas].sort((a, b) => a.numero - b.numero).map(p => {
    if (p.cancelada) return { ...p, valor_pago: 0 }
    const devido = Math.round(p.valor_previsto * 100)
    const pago = Math.min(devido, Math.max(resto, 0)); resto -= pago
    return { ...p, valor_pago: pago / 100 }
  })
}
