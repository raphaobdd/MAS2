# Roadmap

1. **Fluxos com Route Handlers:** API autenticada para ativos, avaliações, achados, relatórios e conectores; criação, consulta e alteração de status. Concluído no código.
2. **PostgreSQL, Drizzle ORM e Better Auth:** esquema, migração, sessões e isolamento por usuário. Concluído no código; migração e fluxo de autenticação exigem validação em PostgreSQL local ou remoto.
3. **Vercel AI SDK, worker Node.js e orquestrador próprio:** fila de tarefas em PostgreSQL, worker de relatórios e três fases de IA (análise, validação e redação), com geração determinística sem chave. Concluído no código; geração com provedor exige chave e validação em execução.
4. **Connector isolado:** processo separado para importar inventário JSON por HTTPS com allowlist, resolução DNS fixa e limites de resposta. Concluído no código; integração com um provedor real depende do contrato e credenciais do provedor.

Antes de produção: organizações e papéis, política de cadastro, trilha de auditoria, observabilidade centralizada, gestão de segredos e testes de integração com PostgreSQL e provedor de IA.
