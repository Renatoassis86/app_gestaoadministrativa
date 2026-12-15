// Governança: só o dono da plataforma enxerga quem fez o quê. A mesma lista existe no banco (função eh_dono_governanca).
export function ehDonoGovernanca(email?: string | null): boolean {
  const e = (email ?? '').toLowerCase()
  return e === 'renatoarkos@gmail.com' || e === 'renato086@gmail.com' || e.startsWith('renato.consultoria@')
}

export const TABELAS_AUDITADAS: Record<string, string> = {
  b2b_escolas: 'Cadastro Eskolare (B2B)', contratos_reajustes: 'Reajustes · escola', reajustes_alunos: 'Reajustes · alunos', reajustes_precos: 'Reajustes · preços',
  reajustes_pagamento: 'Reajustes · pagamento', reajustes_aditivo: 'Reajustes · aditivo', contratos_reajustes_colunas: 'Reajustes · colunas',
  contratos: 'Contratos', contratos_aditivos: 'Contratos · aditivos', contratos_arquivos: 'Contratos · arquivos', contratos_bilinguismo: 'Contratos Bilinguismo', contratos_series: 'Contratos · séries',
  escolas: 'Escolas (CRM)', negociacoes: 'Negociações', registros: 'Registros comerciais', tarefas: 'Tarefas', notas_escola: 'Notas da escola', contatos_escola: 'Contatos da escola',
  previsoes_pedidos: 'Previsões de pedidos', eskolare_fichas: 'Fichas Eskolare', cpp_cadastros: 'Cadastro Plataforma Educacional', cpp_pessoas: 'Cadastro Plataforma Educacional · pessoas', formularios: 'Formulários', formularios_bilinguismo: 'Formulários Bilinguismo',
  agenda_eventos: 'Agenda', agenda_participantes: 'Agenda · participantes', documentos_oficiais: 'Documentos oficiais', solicitacoes_amostras: 'Amostras',
  transcricoes_reunioes: 'Transcrições', marketing_briefing_respostas: 'Briefing de marketing', usuario_escolas_pipeline: 'Pipeline', profiles: 'Usuários e permissões',
}

// Qual parte do sistema o botão "Governança" abre, conforme a tela em que se está.
export function tabelasDaTela(pathname: string): string[] {
  const p = pathname
  if (p.startsWith('/contratos/reajustes')) return ['contratos_reajustes', 'reajustes_alunos', 'reajustes_precos', 'reajustes_pagamento', 'reajustes_aditivo', 'contratos_reajustes_colunas']
  if (p.startsWith('/contratos/plataforma-educacional')) return ['cpp_cadastros', 'cpp_pessoas']
  if (p.startsWith('/contratos/b2b')) return ['b2b_escolas']
  if (p.startsWith('/contratos/bilinguismo')) return ['contratos_bilinguismo', 'formularios_bilinguismo']
  if (p.startsWith('/contratos')) return ['contratos', 'contratos_aditivos', 'contratos_arquivos', 'contratos_series', 'escolas']
  if (p.startsWith('/comercial')) return ['escolas', 'negociacoes', 'registros', 'tarefas', 'notas_escola', 'contatos_escola', 'previsoes_pedidos']
  if (p.startsWith('/agenda')) return ['agenda_eventos', 'agenda_participantes']
  if (p.startsWith('/formularios')) return ['formularios', 'eskolare_fichas', 'formularios_bilinguismo']
  if (p.startsWith('/amostras')) return ['solicitacoes_amostras']
  if (p.startsWith('/adminpanel')) return ['profiles']
  return []
}
