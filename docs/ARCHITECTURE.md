# Arquitetura

Next.js App Router serve interface e Route Handlers. Com `DATABASE_URL`, Better Auth autentica usuários; o servidor lê a organização ativa da sessão, consulta a associação em `memberships` e aplica permissões centralizadas em `src/lib/permissions.ts`. Sem banco, a aplicação mostra apenas o modo DEMO identificado. Falhas de banco não acionam dados demonstrativos.

O Drizzle define o esquema em `src/db/schema.ts`. `drizzle/0001` cria organizações, associações, convites e auditoria, atribui uma organização privada a cada proprietário de dados anteriores e converte os recursos existentes. `drizzle/0002` adiciona índices e chaves compostas que garantem que avaliações e achados apontem para ativos da mesma organização. As migrations são incrementais; não recriam o banco.

Ativos, avaliações, achados, relatórios, conectores e tarefas têm `organizationId`. `ownerId` permanece como autor histórico. Mutação e evento de auditoria são gravados na mesma transação. Convites guardam hash do token, email destinatário, prazo e data de aceite; o token em texto aparece apenas no link de criação.

`scripts/worker.ts` processa relatórios da mesma organização, com `FOR UPDATE SKIP LOCKED`, e usa geração determinística. A execução com provedor de IA não está habilitada no fluxo operacional. `scripts/connector-worker.ts` é separado e exige liberação explícita por variável de ambiente; a API web não agenda sincronizações. O dashboard consulta dados reais do banco e não calcula scores de segurança.

O plugin de organizações do Better Auth foi avaliado. O domínio de organização foi implementado em tabelas próprias para manter as quatro permissões específicas, a migração de dados antigos, as chaves compostas e a auditoria transacional no mesmo modelo Drizzle. Better Auth continua responsável por identidade e sessões.
