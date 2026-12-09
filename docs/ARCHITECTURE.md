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

## Execução técnica MAS2-004

`src/lib/security/registry.ts` declara quatro capacidades e seus contratos. HTTP metadata usa apenas HEAD; security headers analisa a resposta armazenada sem nova requisição; TLS inspection faz uma conexão com validação da cadeia e hostname. O adaptador ZAP aceita somente o contrato de captura sanitizada e permanece indisponível sem runtime isolado. Agentes não executam ferramentas nem escolhem destinos. O plano técnico é composto pelo executor a partir das capacidades solicitadas e aprovado por OWNER ou ADMIN.

`execution_authorizations` vincula organização, execução, ativo, identificador, URL exata, capacidades, aprovador, versão e hash do plano, validade e limite. A reserva de cada `tool_run` bloqueia autorização, execução e job na mesma transação, verifica o lease e consome a cota antes da operação. A ferramenta usa apenas a URL aprovada. Uma tentativa técnica iniciada não é repetida automaticamente quando seu resultado é incerto. Resultados são persistidos somente após nova verificação transacional de autorização, estado e época do lease. A época também protege commits dos agentes e do relatório contra workers antigos.

`network.ts` valida protocolo, host, porta e escopo; bloqueia metadata e redes internas para destinos públicos, exige habilitação explícita do servidor, resolve DNS antes da conexão e fixa o endereço. O endereço conectado é conferido. Redirecionamentos são registrados e nunca seguidos. O laboratório aceita somente a origem `https://localhost:<porta>` indicada em `SECURITY_LAB_ORIGIN` e usa `SECURITY_LAB_CA_FILE` para validar o certificado temporário. Não há exceção geral para loopback.

`evidence_records` guarda ferramenta, versão, alvo, horário, conteúdo limitado, proveniência, hash e limitações. O conteúdo inclui somente metadados permitidos e headers selecionados; cookies não são coletados. O cabeçalho Location tem query removida. A análise de headers registra estados observados, ausentes, potencialmente inadequados ou não aplicáveis como observações ou hipóteses em Findings, com revisão humana pendente. Não há inferência automática de vulnerabilidade explorável. O schema e a migration `0007` adicionam as entidades e chaves compostas por organização e execução.

## Gestão de risco e relatórios MAS2-005

`0008` amplia `findings` com categoria, localização, regra, impacto, justificativa de severidade, responsável, execução, datas de observação e contagem de ocorrências. Migra classificações e estados antigos sem apagar registros. `finding_history` registra mudanças humanas e observações recorrentes. O fingerprint técnico usa organização, ativo, escopo, regra e contexto; o executor serializa a gravação por fingerprint em uma transação e mantém uma única linha para observações equivalentes. Evidências de novas execuções são adicionadas ao achado. Vínculos de organização são protegidos por chaves compostas e verificação nas APIs.

`finding-policy.ts` centraliza transições, identidade de achados, integridade de evidências e proteção de células CSV. As APIs de Findings exigem sessão e associação ativa, limitam filtros e paginação, exigem motivo em resoluções e aceite de risco, e gravam histórico e auditoria. O endpoint legado de alteração direta retorna 410 para impedir desvio das transições. `evidence_records.contentHash` é recalculado na consulta; divergência é exibida, sem alegar autenticidade criptográfica da fonte.

`report_versions` guarda snapshots imutáveis de avaliação, ativo, execução, ferramentas, evidências e achados, com hash canônico. Cada export confere o hash e lê a versão selecionada, sem recalcular os fatos atuais. `reporting.ts` monta um resumo determinístico; `report-pdf.ts` gera PDFs com PDFKit diretamente no servidor. O Report Agent recebe fatos estruturados sobre achados e valida os IDs citados. O dashboard agrega os achados persistidos. As saídas descrevem limites de observação e separam risco aceito de correção verificada.

## Operação local MAS2-006

`scripts/mas-local.mjs` gerencia o perfil local em loopback. Estado, logs e heartbeats ficam em `.local/runtime` ignorado pelo Git. No Windows, os workers usam `node --import tsx`, de modo que o processo registrado produz o próprio heartbeat. O gerenciador exige PID coincidente, heartbeat recente e posterior ao start; antes de declarar readiness ou encerrar um processo, confere linha de comando e hora de criação para evitar reutilização de PID. O log registra início, PID pronto e erros de spawn sem expor variáveis de ambiente. Ele registra se iniciou o PostgreSQL para não parar uma instância preexistente. `mas:setup` verifica o PostgreSQL portátil e aplica migrations apenas no perfil local conhecido. `mas:start` verifica migrations antes de iniciar Next.js, o worker do motor e o worker de relatórios. O laboratório usa `mas-lab-server.mjs`, certificado temporário no diretório do sistema e reinicia somente o worker do motor gerenciado para carregar a CA e origem exatas.

`/api/health/live` retorna apenas liveness; `/api/health/ready` testa o banco sem expor detalhes. `/api/health` exige sessão e organização ativa, conta tarefas da organização e mostra heartbeats recentes dos workers. Heartbeats com mais de 15 segundos não são considerados online. Settings apresenta esses dados. Relatórios novos distinguem quatro estados de resolução e calculam não resolvidos como Open + In Progress; a lógica lê snapshots imutáveis sem modificar versões antigas.
