import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { exigirComercial } from '@/lib/eskolare-servidor'
import { montarSaidas, type Pessoa } from '@/lib/cpp'

export const dynamic = 'force-dynamic'

// CSV de professores novos no formato da importação da plataforma educacional (nome;email;escola).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await exigirComercial()
  if (!u) return new NextResponse('Sem permissão', { status: 403 })
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse('Inválido', { status: 400 })
  const admin = createAdminClient()
  const { data: c } = await admin.from('cpp_cadastros').select('escola_id').eq('id', id).maybeSingle()
  if (!c) return new NextResponse('Não encontrado', { status: 404 })
  const [{ data: e }, { data: ps }] = await Promise.all([
    admin.from('escolas').select('nome, cnpj').eq('id', c.escola_id).maybeSingle(),
    admin.from('cpp_pessoas').select('*').eq('cadastro_id', id),
  ])
  const { professoresCsv } = montarSaidas({ nome: e?.nome ?? '', cnpj: e?.cnpj ?? null }, (ps ?? []) as Pessoa[])
  return new NextResponse('﻿' + professoresCsv, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="professores-novos.csv"', 'Cache-Control': 'no-store' },
  })
}
