# Roadmap

## MAS2-001 — Base visual e técnica

Concluída no commit `67ccbb0`: interface, Next.js, PostgreSQL/Drizzle, Better Auth, workers de relatórios e conectores e modo DEMO.

## MAS2-002 — Enterprise Core & Asset Management

Implementada nesta etapa: organizações e convites por link, OWNER/ADMIN/ANALYST/VIEWER, isolamento por organização, migração incremental de dados anteriores, gestão de ativos, dashboard com dados reais e auditoria. A homologação local usa PostgreSQL 17 portátil e dados sintéticos. Os fluxos externos de IA e conectores continuam desativados.

Pendências para implantação real: política de cadastro, serviço de email opcional, gestão de segredos e backup, observabilidade e validação das políticas de integrações externas. Nenhuma dessas pendências impede o uso funcional no ambiente local autorizado.

## MAS2-003 — Multi-Agent Engine

Implementada localmente: quatro agentes com schemas Zod e provedor Mock, integração OpenAI desativada por padrão, plano versionado com aprovação humana, fila PostgreSQL com lease e recuperação, eventos persistidos e SSE, telas Assessments, AI Agents e AI Providers. O teste integrado usa apenas evidências sintéticas e não interage com ativos.

Validação da entrega: lint, typecheck, 8 testes unitários, testes de integração da MAS2-002 e do motor, e build de produção aprovados no PostgreSQL de desenvolvimento.

Pendente para operação externa: autorização e teste controlado do provedor OpenAI, orçamento e política de dados de clientes. Nenhuma chamada real ao provedor foi feita nesta etapa.

## MAS2-004 — Security Execution & Tool Integration

Implementada para laboratório local: registro central de ferramentas, autorização técnica vinculada à organização, ativo, URL exata, plano, capacidades, prazo e limite de operações; execução HEAD, análise determinística de headers e inspeção TLS validada; evidências com proveniência e hash, observações em Findings e relatório pelo motor de quatro agentes. O worker usa fencing por época de lease, congela a configuração dos agentes e não repete tentativas técnicas incertas. Revogação e cancelamento impedem novas operações.

Na conclusão da MAS2-004, o adaptador ZAP estava indisponível por falta de runtime isolado; a MAS2-008.1 concluiu a homologação passiva local. Chamadas a alvos públicos permanecem desativadas por padrão. A validação usa somente laboratório HTTPS local e dados sintéticos. Nenhuma varredura ativa ou chamada paga foi executada.

Pendente para operação fora do laboratório: autorização específica para alvos, revisão da política de rede pública e ambiente ZAP isolado. Essas condições não são necessárias para o fluxo local autorizado.

## MAS2-005 — Findings, Risk Management & Professional Reports

Implementada localmente: Findings Center com busca, filtros, paginação, CSV e detalhes; ciclo de revisão, resolução, responsável, justificativas e histórico; consolidação de observações técnicas recorrentes entre execuções; Evidence Explorer com proveniência e verificação de integridade; dashboard de risco com dados persistidos; versões imutáveis de relatórios executivos e técnicos em JSON/PDF. O Report Agent usa fatos estruturados, e as telas novas têm textos em português e inglês.

A homologação usa organizações, achados e fixture HTTPS sintéticos no PostgreSQL de desenvolvimento. O teste `test:findings` cobre recorrência, resolução e reaparecimento, permissões, isolamento, integridade, versões e exports. Exemplos PDF e capturas de interface estão no repositório. O hash de evidência detecta mudanças de conteúdo no banco; a resolução declarada não comprova correção técnica. Chamadas externas de IA e operações em alvos públicos continuam condicionadas à autorização específica já definida na etapa anterior.

## MAS2-006 — MVP Release & Operational Readiness

O MVP local inclui comandos de setup/start/stop/status/logs, laboratório HTTPS integrado, healthchecks separados e diagnóstico autenticado, orientação contextual no dashboard, métricas explícitas de resolução e guia de backup/recuperação. O foco é o uso com Mock Provider, PostgreSQL portátil e ferramentas locais autorizadas. A homologação e as medidas de recursos desta etapa estão registradas no [guia rápido](QUICKSTART.md).

OpenAI real, ZAP, operação externa e prontidão comercial são condições distintas e ainda não homologadas. O laboratório não concede autorizações automaticamente.

## MAS2-007 — AI Configuration & Agent Intelligence

Implementada localmente: central de provedores com credenciais cifradas e isoladas por organização, seleção de modelo, teste explícito, configuração independente dos quatro agentes e snapshot da configuração no plano. A base de conhecimento versionada traz textos PT-BR/EN para seis headers e TLS; Findings e PDFs usam recomendações, referências e limitações específicas. A tela de avaliações exibe fluxo e resultados estruturados.

Homologação feita com Mock e credenciais sintéticas, sem chamada a provedor real. OpenAI, Gemini, xAI e Anthropic estão integrados no código, mas conexão, custo e qualidade de modelo real permanecem sem homologação. O bloqueio global de execução externa continua ativo. Limites financeiros são informativos quando não há preço confiável. A próxima etapa não foi iniciada.

## MAS2-008 — Security Tool Integration & AI Configuration Refinement

Implementação local: política de IA externa por organização e consentimento separado por avaliação, revogação e bloqueio emergencial; diagnóstico de conexão com limite de concorrência/frequência e vínculo à versão testada; plano Mock técnico contextualizado; saídas estruturadas e temperatura no AI SDK; distinção entre tokens desconhecidos e zero; catálogo e diagnóstico de ferramentas na interface; contratos HAR e normalização de alertas ZAP com dados sintéticos.

Na conclusão da MAS2-008, ZAP ainda não estava operacional: havia apenas Java 8 e faltavam instalação ZAP e isolamento. A MAS2-008.1 supriu essas condições para o laboratório local. Nenhuma chamada paga de IA foi feita.

## MAS2-008.1 — ZAP Runtime & Homologation

Homologada no laboratório HTTPS local: ZAP 2.17.1 e Temurin JRE 21 portáteis, add-on Import/Export 0.22.0, namespace de rede WSL2 sem saída, execução sob demanda e importação HAR sem replay. O fluxo técnico Mock registrou quatro ferramentas, quatro evidências, alerta passivo real, correlação de achado e relatório técnico. O runtime falha fechado se software ou isolamento não estiverem disponíveis. Alvos externos, scanners ativos, IA paga e Nuclei permanecem fora do escopo.

## MAS2-008.2 — MARS Rebranding

Identidade MARS, logotipo e favicon vetoriais, tokens claro/escuro, componentes shadcn, navegação Sidebar, dashboard operacional e nomes ATLAS/ARES/PHOBOS/DEIMOS implementados na apresentação. PDFs recebem a marca; dados, IDs persistidos, comandos `mas:*` e controles de segurança permanecem estáveis. A etapa não inicia MAS2-009. Limitações e critérios visuais constam em [BRAND.md](BRAND.md).