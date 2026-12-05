# Arquitetura

Next.js App Router serve interface e Route Handlers. Com `DATABASE_URL`, Better Auth autentica usuários; o servidor lê a organização ativa da sessão, consulta a associação em `memberships` e aplica permissões centralizadas em `src/lib/permissions.ts`. Sem banco, a aplicação mostra apenas o modo DEMO identificado. Falhas de banco não acionam dados demonstrativos.

O Drizzle define o esquema em `src/db/schema.ts`. `drizzle/0001` cria organizações, associações, convites e auditoria, atribui uma organização privada a cada proprietário de dados anteriores e converte os recursos existentes. `drizzle/0002` adiciona índices e chaves compostas que garantem que avaliações e achados apontem para ativos da mesma organização. As migrations são incrementais; não recriam o banco.

Ativos, avaliações, achados, relatórios, conectores e tarefas têm `organizationId`. `ownerId` permanece como autor histórico. Mutação e evento de auditoria são gravados na mesma transação. Convites guardam hash do token, email destinatário, prazo e data de aceite; o token em texto aparece apenas no link de criação.

`scripts/worker.ts` processa relatórios da mesma organização, com `FOR UPDATE SKIP LOCKED`, e usa geração determinística. A execução com provedor de IA não está habilitada no fluxo operacional. `scripts/connector-worker.ts` é separado e exige liberação explícita por variável de ambiente; a API web não agenda sincronizações. O dashboard consulta dados reais do banco e não calcula scores de segurança.

O plugin de organizações do Better Auth foi avaliado. O domínio de organização foi implementado em tabelas próprias para manter as quatro permissões específicas, a migração de dados antigos, as chaves compostas e a auditoria transacional no mesmo modelo Drizzle. Better Auth continua responsável por identidade e sessões.

## Motor de evidências MAS2-003

`src/lib/engine/definitions.ts` define quatro agentes, versões de instruções, schemas de entrada e saída, limites e política de capacidades. `providers.ts` abstrai Mock e OpenAI via Vercel AI SDK; somente o Mock executa por padrão. `store.ts` persiste decisões, mensagens estruturadas, uso e eventos. Não armazena raciocínio interno privado.

`assessment_runs` associa avaliação, organização, solicitante, objetivo e estado. Planos têm versão e hash canônico; aprovações registram a versão exata. `agent_runs`, `agent_messages`, `evidence_records`, `ai_usage` e `execution_events` mantêm resultados e metadados. Chaves compostas em `0003` e `0005` impedem vínculos cruzados entre organizações, avaliações, planos, agentes e tarefas. `0006` converte horários novos para `timestamptz`; a migração interpreta os valores existentes no fuso configurado no PostgreSQL.

`scripts/engine-worker.ts` reivindica jobs atomicamente com lease de 30 segundos, heartbeat, limite de três tentativas e recuperação por expiração. Cada etapa valida o lease e o estado antes de persistir. Cancelamento impede novas etapas e usa AbortSignal; uma chamada externa em andamento só seria considerada interrompida se o provedor confirmasse. O SSE lê eventos já persistidos, revalida acesso e recupera eventos com `Last-Event-ID`. A interface usa EventSource e consulta os detalhes atualizados.

O provedor Mock permite validar o ciclo sem consumo de tokens ou acesso à rede. A integração OpenAI exige configuração explícita no servidor e autorização separada para qualquer execução real.
