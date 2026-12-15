# Relatório — Cadastro Geral (escolas, gestores e professores no Campus Virtual)

Base: leitura da plataforma e da Base de Conhecimento (Homeschooling). Complementa `docs/tutorial-campus-virtual-escolas.md`. Nada foi alterado na plataforma.

## 1. O caminho, nível por nível

Hierarquia: **Empresa (CRM) → marcada como Escola → pessoas (Equipe da escola e Professores) → currículos liberados.**

### 1.1 Escola
1. Gestão (CRM) → Empresas → **Nova Empresa**; digitar o CNPJ preenche razão social, fantasia e endereço pela Receita. Se a empresa já existe, **Editar** (nunca duplicar CNPJ).
2. Na ficha, bloco **Escola de homeschooling** → **Marcar como escola** → Inscrição estadual (ou ISENTO).
3. **Currículos liberados** → Liberar um a um.
4. Opcional: **Tornar afiliada** (0% de comissão, só rastreio).

**Dados necessários:** CNPJ*, razão social*, nome na plataforma*, inscrição estadual/ISENTO*, contato principal (nome*, setor*, e-mail*, WhatsApp*), endereço (CEP, rua, número, bairro, cidade, UF), logo (JPG/PNG/WebP/GIF até 5 MB), currículos contratados, afiliada sim/não.

### 1.2 Gestor da escola (papel "Equipe da escola")
Ficha da Empresa → **Equipe e professores → Adicionar pessoa** → papel **Equipe da escola**. Cadastrar o gestor antes dos professores. Quem não tem conta recebe e-mail para criar a senha.

**Dados necessários:** nome completo*, e-mail individual* (não pode ser e-mail que já entre no painel da casa), cargo, telefone/WhatsApp.

### 1.3 Professor
Mesmo local (**Adicionar pessoa**, papel **Professor**), ou o próprio gestor, em Minha área → Professores.

**Dados necessários:** nome completo*, e-mail individual* (é o login), escola*, currículos que ele deve ver*. Útil: série/turma.

### 1.4 Em lote
Educação → **Importar por planilha** (CSV UTF-8). Sempre **Simular** antes de **Aplicar**. Ordem: escolas, professores, responsáveis, crianças.
- Escolas: `nome*; razao_social; cnpj; email`
- Professores: `nome*; email*; escola*` (escola = CNPJ ou nome; a escola precisa já existir)

Para o nosso fluxo só interessam **escolas** e **professores** (gestor entra pela ficha da Empresa; o e-mail da escola na planilha vira o acesso da escola).

## 2. O que cada nível pode fazer

| Nível | Pode | Não pode |
|---|---|---|
| **Gestor (Equipe da escola)** | Ver Professores, Livros e Matriz da própria escola; cadastrar, inativar e reativar professores; dar ou tirar currículos dos professores | Não entra no painel da casa; só vê o que foi liberado à escola; criar outro gestor não está confirmado |
| **Professor** | Abrir os livros/planos de aula dos currículos que o gestor liberou a ele; acompanhar formações | Não gerencia pessoas; não vê currículo não liberado a ele |
| **Equipe da casa (nós)** | Criar escola, liberar/revogar currículos, cadastrar qualquer pessoa, ver acessos ao material | — |

Regras de segurança do material: contas que passam de 30 páginas/min ou 400/h travam por 30 min.

## 3. Como a escola decide quem fica, quem sai e quem entra

Fluxo proposto para o formulário (um link por escola):

1. **Tela 1 — Quem está cadastrado hoje.** Lista pré-preenchida com os nomes, e-mails e papel atuais da escola (vem da plataforma). Para cada pessoa a escola marca: **Manter**, **Desligar (inativar)**, **Trocar e-mail** (informa o novo) ou **Mudar papel** (gestor ↔ professor), e ajusta os currículos.
2. **Tela 2 — Quem deve entrar.** Linhas para adicionar: nome*, e-mail*, **nível de acesso*** (Gestor ou Professor), currículos.
3. **Tela 3 — Explicação dos níveis**, exibida ao lado do campo de nível (texto da tabela do item 2), e confirmação de que cada pessoa usa e-mail próprio.
4. **Envio.** Gera um **pedido** em fila com tudo marcado. Nada é executado sozinho: a equipe revisa e aplica em lote.

Como o lote sai: cada decisão vira linha de CSV (escolas e professores) para **Simular → Aplicar**. Desligar, trocar e-mail e mudar currículo não têm importação: ficam numa **lista de tarefas manuais** gerada pelo sistema (poucas por escola).

## 4. O que ainda falta saber (bloqueia partes do formulário)

1. **Como obter quem já está cadastrado.** Hoje só a leitura da ficha da Empresa mostra a equipe (28 escolas, 301 professores). Não vimos botão de exportar. Duas saídas: exportar pelo painel se existir, ou ler escola por escola, com a sessão do Chrome logada (precisa que você faça login de novo; a sessão caiu).
2. **Editar nome ou e-mail de professor existente:** não confirmado. Plano padrão: inativar o antigo e cadastrar o novo.
3. **Gestor pode criar outros gestores?** Não confirmado.
4. **Mudar papel** (professor → gestor) sem recadastrar: não confirmado.
5. **Privacidade (LGPD):** a lista de pessoas é dado pessoal. O link da escola deve ser individual, com PIN (igual à ficha Eskolare) e prazo, e mostrar só a própria escola.

## 5. Proposta de implementação no app (módulo Cadastro Geral, dentro de Contratos)

- Tabelas: `cadastro_geral_solicitacoes` (escola_id, token, PIN, status, enviado_em), `cadastro_geral_pessoas` (solicitação, nome, e-mail, papel_atual, papel_novo, ação, currículos, origem: existente/nova).
- Reaproveitar o padrão da ficha Eskolare: criar link com token + PIN, página pública `/formulario-cadastro-geral/[token]`, lista interna com status.
- Importação inicial das pessoas atuais (após o item 4.1) para pré-preencher a Tela 1.
- Saída para a equipe: botão **Exportar CSV de lote** (escolas e professores) e checklist das ações manuais; registro na governança (só visível ao Renato).

## 6. Próximos passos
1. Você refaz o login no Chrome; eu leio a equipe de cada escola (em série, só leitura) e confirmo os itens 4.2 a 4.4.
2. Você aprova o fluxo da seção 3.
3. Implemento o módulo.
