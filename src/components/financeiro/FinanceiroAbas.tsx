'use client'

import { useState } from 'react'

// Alterna entre as duas visões do Financeiro. Os dois painéis chegam prontos do servidor.
export function FinanceiroAbas({ b2b, lojas }: { b2b: React.ReactNode; lojas: React.ReactNode | null }) {
  const [aba, setAba] = useState<'b2b' | 'lojas'>('b2b')
  if (!lojas) return <>{b2b}</>
  const botao = (id: 'b2b' | 'lojas', rotulo: string) => (
    <button onClick={() => setAba(id)} style={{ padding: '.55rem 1.2rem', borderRadius: 10, border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700, fontSize: '.84rem', background: aba === id ? '#0f1b33' : 'transparent', color: aba === id ? '#fff' : '#475569' }}>{rotulo}</button>
  )
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'inline-flex', gap: 4, padding: 4, background: '#eef2f7', borderRadius: 12, width: 'fit-content' }}>
        {botao('b2b', 'Contratos B2B')}{botao('lojas', 'Lojas das escolas')}
      </div>
      <div style={{ display: aba === 'b2b' ? 'block' : 'none' }}>{b2b}</div>
      <div style={{ display: aba === 'lojas' ? 'block' : 'none' }}>{lojas}</div>
    </div>
  )
}
