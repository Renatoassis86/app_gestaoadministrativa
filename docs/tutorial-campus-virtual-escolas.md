# Campus Virtual (Cidade Viva Education) — tutorial da equipe

Plataforma: https://cidadevivaeducation.campusvirtual.app/app (módulo Homeschooling = "Paideia/Oikos/Inglês").
Fonte: leitura da própria plataforma e da Base de Conhecimento dela (Base de Conhecimento → Homeschooling, 13 artigos). Nada foi alterado durante o estudo.

## 1. Mapa da plataforma (menu lateral)

| Grupo | Para que serve | O que importa para escolas |
|---|---|---|
| Dashboard | Painel com indicadores (escolas ativas, famílias, crianças, aulas, chamados) | Só leitura |
| Gestão (CRM) | Contatos, **Empresas**, Leads, Pipelines, Automações | **Empresas = onde a escola é cadastrada** |
| Comercial / Atendimento | Conversas, propostas, metas, agenda, tarefas, protocolos | Chamados das escolas viram **Tarefas** |
| Educação | Cursos, **Currículos**, Trilhas, Alunos, Painel do Homeschooling, **Acessos ao material**, **Importar por planilha** | Currículos e cadastro em massa |
| Ecommerce / Assinaturas / Financeiro | Loja, pedidos, cobranças | Currículo pode ser vendido na loja |
| Marketing | Páginas do portal, Forms, Landing pages, **TV (vídeos e playlists)** | Vídeos |
| Configurações | Usuários internos, Departamentos, Identidade visual, Integrações, Auditoria | Permissões da equipe |

Números de hoje (Painel do Homeschooling): 28 escolas ativas, 301 professores ativos, 98 famílias, 105 crianças, 149 vagas.

## 2. Quem pode fazer o quê
- Para mexer em escolas é preciso a permissão **Escolas (Educação)**; para currículos, **Currículos (Educação)**. Elas são dadas em Configurações → Departamentos ou na ficha do usuário.
- Hoje só existem 2 usuários internos (administradores). Quem for da escola **nunca** entra no painel da casa: entra pela **Minha área** (`/area/login`).
- Quem já tem acesso ao painel da casa **não** pode ser membro de escola com o mesmo e-mail: use outro e-mail.

## 3. Criar o acesso de uma escola (passo a passo)
1. **Gestão (CRM) → Empresas → Nova Empresa.** Digite o CNPJ (14 dígitos): o sistema consulta a Receita e preenche razão social, nome fantasia, contato e endereço (só campos vazios). Complete o contato (nome, setor, e-mail, WhatsApp) e salve.
   - Se a empresa já existe, use **Editar** nela (não crie outra com o mesmo CNPJ).
2. Na ficha da Empresa, role até o bloco **Escola de homeschooling** e clique em **Marcar como escola**. Preencha a **Inscrição estadual** (ou ISENTO) e salve.
3. Em **Equipe e professores → Adicionar pessoa**: nome, e-mail e papel. Cadastre primeiro o **gestor** (papel **Equipe da escola**), depois os professores.
   - Quem ainda não tem conta recebe um e-mail para definir a senha.
4. Em **Currículos liberados**, escolha cada currículo e clique em **Liberar**. Só o que foi liberado aparece para a escola.
5. (Opcional) **Afiliada → Tornar afiliada**: gera código e link próprios com 0% de comissão, só para rastrear a origem das famílias.

Exemplo real conferido: Lírio dos Vales (CNPJ 05.372.648/0001-02) já tem 9 professores, 1 Equipe da escola (o próprio e-mail da escola), currículos Paideia Infantil 2 a 5 liberados e afiliada LIRIODOSVALES.

## 4. Cadastrar gestor e professores
**Gestor (papel "Equipe da escola")**: cuida dos professores e dos currículos da própria escola. Na Minha área ele vê Professores, Livros e Matriz.

**Professor**: trabalha só com os currículos que a escola liberar para ele.

**Quem cadastra**: a equipe da casa (ficha da Empresa) **ou** o gestor da escola (Minha área → Professores: nome + e-mail, inativar/reativar, dar ou tirar currículos).

**Em massa**: Educação → **Importar por planilha** (CSV UTF-8, ponto e vírgula ou vírgula). Primeiro **Simular**, depois aplicar. Ordem obrigatória: escolas, professores, responsáveis, crianças.
- Escolas: `nome*; razao_social; cnpj; email` (o e-mail vira o acesso da escola; com CNPJ a Empresa existente é reaproveitada)
- Professores: `nome*; email*; escola*` (escola = CNPJ ou nome; importe as escolas antes)
- Responsáveis: `nome*; email; cpf; telefone`
- Crianças: `nome*; nascimento; responsavel*; curriculo` (responsável = e-mail ou CPF)

**Editar / desativar professor**: na ficha da Empresa, **Inativar** e **Reativar** por pessoa. Professor inativo não recebe currículo novo; os que já tinha ficam guardados e voltam ao reativar. A plataforma não mostra edição de nome/e-mail de professor existente na ficha: para trocar e-mail, inative o antigo e cadastre o novo (a conferir em teste antes de ensinar à equipe).

**Primeiro acesso do professor**: chega e-mail para definir senha. Se não chegar, ou se já tinha conta: `/area/login` → **Esqueci minha senha** com o **mesmo e-mail** cadastrado. Com outro e-mail, o sistema não acha o cadastro. Quem tem mais de um papel usa **Acessar como** no alto da página.

## 5. Currículos
- **Educação → Currículos** (17 hoje: Inglês Infantil II a V, Oikos Nível 2 a 5, Paideia Fundamental 1 do 1º ao 5º ano, Paideia Infantil 2 a 5; Paideia Infantil 2 e 3 estão inativos).
- Novo currículo: botão **Novo currículo** → escolha **Projeto** (cadastre antes em **Projetos**), nome, nível, descrição → Salvar → cai na tela de **Conteúdo**.
- Cada livro nasce com 8 semanas/unidades (Inglês: 4). Cada semana tem **Novo plano de aula** (título, área, descrição, vocabulário, premissa, recursos), códigos BNCC (ex.: EF01LP01) e **+ PDF** com público (Destinado a) e Permitir download.
- Ajustes (botão editar do currículo): mostrar recursos didáticos, permitir baixar flashcards, liberar livro do professor por semana.
- Importante: ao **liberar** o currículo na escola, ele chega para a escola; o professor só vê o que a escola der a ele. O Inglês ligado a um Oikos vem junto automaticamente.

## 6. Vídeos
Vídeos ficam em **Marketing → TV** (não dentro do currículo): aba **Vídeos → Novo vídeo** (arquivo da casa, Panda, YouTube ou Vimeo; no Panda, cole o ID/link), título, Salvar. **O vídeo só aparece no site dentro de uma playlist**: aba **Playlists → Editar/Nova → Adicionar vídeo → Salvar**. Se o Panda mostrar erro, o domínio do site precisa estar na lista permitida do vídeo no painel do Panda.

## 7. Acompanhar e suporte
- **Painel do Homeschooling**: por escola, professores ativos, currículos liberados, chamados e progresso nas formações. Define quem recebe os chamados abertos (hoje ninguém: os chamados ficam sem responsável).
- **Acessos ao material**: quem abriu cada livro, quando e de qual IP; contas travadas 30 min por excesso de páginas (já ocorreram vários avisos de "acesso em excesso").
- Aviso fixo no topo: a instituição ainda não aprovou **Políticas e Termos dos sites** (Configurações → Políticas e termos → Concluir).

## 8. O que ainda precisa de teste (não afirmado)
- Edição de nome/e-mail de professor já cadastrado.
- Tela exata de **Marcar como escola** em Empresa que ainda não é escola (só vimos uma já ativa).
- Se o gestor da escola consegue cadastrar outros gestores (a documentação só cita professores).

---

# FORMULÁRIOS — dados que a escola precisa enviar

## A) Cadastro da escola (Empresa + Escola de homeschooling)
Obrigatórios para efetivar: **marcados com \***

1. CNPJ \*
2. Razão social \*
3. Nome fantasia / nome usado na plataforma \*
4. Inscrição estadual (ou ISENTO) \*
5. Contato principal: nome \*, setor \*, e-mail \*, WhatsApp \*, telefone fixo
6. Endereço: CEP, rua, número, complemento, bairro, cidade, UF
7. Logo da escola (JPG, PNG, WebP ou GIF até 5 MB)
8. Currículos contratados para liberar (marcar): Paideia Infantil 2 / 3 / 4 / 5; Paideia Fund. 1 (1º ao 5º ano); Oikos Nível 2 / 3 / 4 / 5; Inglês Infantil II / III / 4 / 5
9. Quer virar afiliada (código/link próprio, 0% de comissão)? Sim / Não

## B) Gestor da escola (papel "Equipe da escola")
1. Nome completo \*
2. E-mail \* (individual, não compartilhado; **não pode ser e-mail que já tenha acesso ao painel da casa**)
3. Cargo na escola
4. Telefone/WhatsApp
5. Confirma que usará sempre este e-mail no `/area/login` \*

## C) Professor (cadastro novo)
1. Nome completo \*
2. E-mail \* (o mesmo e-mail será usado para entrar; um e-mail por professor)
3. Escola \* (CNPJ ou nome exato)
4. Série/turma que leciona (para decidir quais currículos dar a ele)
5. Currículos que ele deve ver (marcar na lista acima)

## D) Edição ou desligamento (professor ou gestor)
1. Escola \*
2. Nome e e-mail atuais \*
3. Ação \*: trocar e-mail / inativar (desligamento) / reativar / mudar currículos
4. Novo e-mail (se for troca)
5. Currículos a dar ou retirar
6. Quem solicitou e data

## E) Planilha de importação em massa (CSV UTF-8)
Escolas: `nome;razao_social;cnpj;email` — Professores: `nome;email;escola` — Responsáveis: `nome;email;cpf;telefone` — Crianças: `nome;nascimento;responsavel;curriculo`. Rodar **Simular** antes de aplicar.
