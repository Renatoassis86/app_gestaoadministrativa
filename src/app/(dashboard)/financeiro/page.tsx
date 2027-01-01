import { redirect } from 'next/navigation'

// O Financeiro tem duas páginas: B2B (contratos com escolas) e B2C (lojas das escolas).
export default function FinanceiroPage() {
  redirect('/financeiro/b2b')
}
