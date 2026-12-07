## Vencimento de plano com importação segura

### 1. Dados e permissões
- Criar `student_plans`, com uma linha por aluno, origem manual/importação e vínculo à linha importada.
- Criar lotes e linhas de importação, acessíveis somente ao admin; treinador e aluno não terão acesso a essas tabelas.
- Permitir ao aluno ler apenas o próprio plano e vencimento, sem editar. Treinador poderá consultar e atualizar somente seus alunos; admin terá acesso total.
- Não bloquear o acesso quando o plano estiver vencido e não alterar registro, pontuação, sequência ou dias neutros.

### 2. Cruzamento e situação
- Criar `src/lib/plan-match.ts` com normalização de telefone e nome, comparação conservadora, classificação ALTA/MÉDIA/REVISAR/SEM MATCH, seleção da renovação mais recente e `planStatus` no fuso de São Paulo.
- Aceitar CSV UTF-8 separado por `;`, validar colunas e datas, e informar erros por linha.
- Telefone sozinho ou apenas o primeiro nome nunca aplicará automaticamente uma associação.

### 3. Importação no admin
- Adicionar “Importar vencimentos” em Admin → Alunos, com upload e prévia em quatro abas.
- Alta confiança: seleção em lote antes de aplicar. Média/revisar: confirmação individual, troca do aluno por busca ou opção de ignorar. Sem match: exportação CSV.
- Persistir o lote e a prévia, mas só gravar `student_plans` após confirmação explícita.
- Ao aplicar, preservar um vencimento mais recente já existente, registrar origem/responsável e permitir reimportar sem duplicar.
- Após validar a tela, importar a planilha enviada e aplicar somente as linhas classificadas como ALTA, conforme autorização do usuário; deixar todas as demais pendentes para revisão.

### 4. Exibição e edição
- Admin: totais gerais e por treinador na Visão Geral; vencimento, selo e filtro na lista; dados e edição manual na ficha.
- Treinador: contador, filtro e avisos no painel; vencimento e atualização na ficha dos próprios alunos.
- Aluno: aviso somente para plano vencido ou com até 7 dias restantes; plano e vencimento no perfil, sem dados internos da importação.

### 5. Verificação
- Testes de telefone, nomes, classificação, renovações, situação do plano, proteção contra sobrescrita e regras de acesso.
- Executar toda a suíte Vitest, conferir o build e validar o fluxo principal com uma planilha de teste, sem importar os dados reais enviados.

## Detalhes técnicos
- Nova migração com grants, RLS e policies separadas por operação.
- Novas server functions administrativas com verificação de admin antes de carregar o cliente privilegiado; atualizações do treinador passam por `assertCanManageStudent`.
- Reutilizar `planStatus` em todas as telas e incluir metadados próprios na nova rota de importação.
