# MARS

**Multi-Agent Reconnaissance & Security** · Intelligent Security Operations · *Security beyond the surface*.

A interface usa shadcn/ui, preset Mira, Phosphor Icons e temas claro/escuro. Os agentes aparecem como ATLAS, ARES, PHOBOS e DEIMOS; seus IDs técnicos e os comandos `mas:*` continuam estáveis. Consulte [a identidade visual](docs/BRAND.md), [o guia rápido](docs/QUICKSTART.md), [capturas de tela](docs/screenshots/mars/) e [exemplos de PDF](examples/).

Plataforma empresarial de operações de segurança. Com PostgreSQL configurado, usa autenticação real, organizações, permissões, ativos persistidos e dashboard operacional. Sem `DATABASE_URL`, mostra uma demonstração identificada como DEMO.

## Desenvolvimento

Requisitos: Node.js 24, pnpm via Corepack e PostgreSQL 17.

```powershell
corepack pnpm install
Copy-Item .env.example .env.local
```

Configure `DATABASE_URL`, `BETTER_AUTH_SECRET` aleatório com pelo menos 32 caracteres e `BETTER_AUTH_URL` em `.env.local`. Crie o banco indicado na URL. O Next.js carrega `.env.local`; para o Drizzle Kit, exporte a URL no terminal:

```powershell
$env:DATABASE_URL = (Get-Content .env.local | Where-Object { $_ -like 'DATABASE_URL=*' }).Substring(13)
corepack pnpm db:migrate
corepack pnpm dev
```

Abra http://localhost:3000, cadastre-se, crie uma organização e registre um ativo. `/api/health/live` informa liveness, `/api/health/ready` informa readiness; `/api/health` exige sessão e organização e apresenta estado operacional. O cadastro público cria apenas uma conta sem acesso às organizações existentes; um convite válido vinculado ao email concede acesso.

Para produção local, use `corepack pnpm build` e `corepack pnpm start`. O worker de relatórios usa a mesma `DATABASE_URL`; execute `corepack pnpm worker` em outro terminal. A geração é determinística nesta etapa, mesmo que exista `OPENAI_API_KEY`.

## Motor de agentes MAS2-003

Em **Assessments**, crie uma avaliação de evidências sintéticas ou fornecidas explicitamente, solicite o plano e aguarde aprovação de OWNER ou ADMIN. O plano não autoriza ferramentas. O worker executa Orchestrator, Security, Validation e Report em sequência; nenhuma etapa faz requisição ao ativo. **AI Agents** mostra agentes, execuções, consumo e eventos. **Settings → AI Providers** configura modelo e provedor por agente.

O provedor padrão é Mock determinístico. Para processar a fila em outro terminal, carregue a mesma URL do banco e execute:

```powershell
$env:DATABASE_URL = (Get-Content .env.local | Where-Object { $_ -like 'DATABASE_URL=*' }).Substring(13)
corepack pnpm engine:worker
```

O worker usa lease, heartbeat, até três tentativas e recuperação de tarefas abandonadas. O stream SSE em `/api/engine/runs/{id}/events` exige sessão e associação à organização e aceita `Last-Event-ID` para recuperar eventos. As migrations `0003` a `0006` adicionam as entidades do motor, restrições de organização e horários com fuso sem apagar dados da MAS2-002.

OpenAI está integrado pelo AI SDK, mas chamadas externas ficam desativadas por padrão. A MAS2-007 acrescentou cadastro cifrado de credenciais por organização; a política de execução pela interface foi adicionada na MAS2-008. Nenhuma chave é enviada ao navegador. O relatório gerado com Mock usa dados fornecidos e identifica limites de verificação.

## Permissões e dados

OWNER gerencia a organização e todos os recursos. ADMIN gerencia membros comuns, ativos, avaliações, achados, relatórios e conectores. ANALYST gerencia ativos, registra avaliações e achados e gera relatórios. VIEWER tem somente leitura. A API revalida a sessão e a associação à organização ativa em cada operação. O último OWNER não pode ser removido. Convites expiram em sete dias, são de uso único e são entregues por link; nenhum email é enviado.

As migrations `0001` e `0002` preservam registros anteriores: cada proprietário antigo recebe uma organização privada e associação OWNER. Consulte [a arquitetura](docs/ARCHITECTURE.md) antes de aplicar em um banco existente e faça um backup. O PostgreSQL portátil de desenvolvimento, seus dados e `.env.local` ficam ignorados pelo Git.

## Operações externas

Cadastrar um ativo não faz descoberta, varredura ou requisições ao alvo. A API não agenda sincronizações de conectores. O worker de conectores só pode executar com `CONNECTOR_EXECUTION_APPROVED=true`, além da configuração existente de hosts permitidos; mantenha-o desligado até validar a política e obter autorização explícita. Chamadas a provedores de IA também permanecem desligadas no fluxo operacional.

## Verificações

```powershell
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
corepack pnpm test:integration # requer servidor local e PostgreSQL de desenvolvimento
corepack pnpm test:engine # requer servidor local, .env.local e PostgreSQL de desenvolvimento
```

O teste integrado cria dados sintéticos em duas organizações e verifica isolamento, VIEWER, relacionamentos, tarefas, dashboard, arquivamento e auditoria. As capturas das interfaces estão em `screenshots/mas2-002-*.png`. Consulte [o roadmap](docs/ROADMAP.md) para o estado da etapa.

O teste `test:engine` cobre planejamento, aprovação, quatro agentes Mock, SSE, relatório, cancelamento, recuperação de lease, limites, saída inválida e isolamento entre organizações. A publicação do código não ativa chamadas externas de IA ou conectores.

## Execução técnica MAS2-004

Em **Assessments**, selecione execução técnica, um ativo Web Application ou API, a URL exata cadastrada, as capacidades e a declaração de autorização. Solicite o plano; um OWNER ou ADMIN aprova a versão e pode revogar a autorização. O worker executa somente as ferramentas aprovadas, persiste evidências estruturadas, observações revisáveis em Findings e o relatório dos agentes. **AI Agents** mostra as capacidades e eventos; **Connectors** mostra disponibilidade e versão das ferramentas. O modo de análise de evidências existente continua disponível.

Ferramentas disponíveis: `web.http_metadata` (uma requisição HEAD sem seguir redirects), `web.security_headers` (análise do HEAD armazenado), `web.tls_inspection` (uma conexão TLS validada) e, quando o runtime isolado estiver íntegro, `web.passive_analysis` (ZAP passivo sobre o HEAD armazenado). HEAD e TLS contam como duas operações; ZAP não faz nova requisição ao alvo. A execução pública requer autorização específica e `SECURITY_EXTERNAL_EXECUTION_APPROVED=true`; mantenha desativado no laboratório. Não há scans ativos, fuzzing nem chamadas pagas.

Para homologar localmente, inicie Next.js e PostgreSQL como acima. O teste cria uma fixture HTTPS temporária, certificado e chave temporários fora do repositório, define `SECURITY_LAB_ORIGIN` e `SECURITY_LAB_CA_FILE` apenas no processo do teste e encerra a fixture ao terminar:

```powershell
corepack pnpm test:security
```

O teste requer OpenSSL instalado em `C:\Program Files\Git\usr\bin\openssl.exe` ou o caminho em `MAS2_OPENSSL`. Também exercita bloqueio antes da aprovação, escopo exato, redirecionamento sem seguimento, prazo, revogação e cancelamento. Para usar o worker contínuo, carregue `DATABASE_URL` e execute `corepack pnpm engine:worker`. A migration `0007` deve ser aplicada antes da atualização do servidor. Os registros de teste permanecem no PostgreSQL de desenvolvimento até limpeza manual. Consulte [a arquitetura](docs/ARCHITECTURE.md) e [o roadmap](docs/ROADMAP.md).

Capturas da interface local: [Assessments](screenshots/mas2-004-assessments.png), [AI Agents](screenshots/mas2-004-agents.png) e [Connectors](screenshots/mas2-004-connectors.png).

## Achados e relatórios MAS2-005

**Findings** reúne observações técnicas e registros manuais com filtros, paginação, classificação, confiança, severidade, responsável e histórico de revisão. Observações técnicas equivalentes no mesmo ativo e escopo são consolidadas entre execuções; a contagem de ocorrências e as evidências são preservadas. Um achado resolvido que reaparece volta a Open. Resolução é uma declaração operacional: a interface não indica verificação técnica de correção sem nova evidência.

**Evidence** mostra proveniência, conteúdo técnico limitado e integridade SHA-256 dos registros; uma divergência é exibida. O hash detecta alterações no banco, mas não autentica a origem da evidência. **Reports** gera versões imutáveis com snapshots dos fatos disponíveis no momento, exportáveis em JSON e PDF executivo ou técnico. A geração usa dados estruturados do banco e texto determinístico; não faz chamada a provedor de IA. Os CSVs de achados têm células protegidas contra interpretação como fórmulas.

Antes de iniciar a versão atual, aplique a migration `0008` com `corepack pnpm db:migrate`. O dashboard mostra distribuição de severidade, tendência de achados e ativos com mais achados abertos. A criação e revisão de achados exige ANALYST, ADMIN ou OWNER; aceitação de risco exige ADMIN ou OWNER. Os relatórios e evidências respeitam a organização da sessão.

Valide o fluxo local com o servidor de produção iniciado, worker do motor e PostgreSQL de desenvolvimento:

```powershell
corepack pnpm test:findings
```

O teste cria organizações e dados sintéticos, usa apenas uma fixture HTTPS local e cobre recorrência, revisão, permissões, isolamento, integridade, versões e exports. Requer OpenSSL como `test:security`. Os dados sintéticos permanecem no banco de desenvolvimento até limpeza manual. Exemplos sintéticos: [PDF executivo](examples/mas2-005-executive.pdf) e [PDF técnico](examples/mas2-005-technical.pdf). Capturas: [Findings](screenshots/mas2-005-findings.png), [detalhe](screenshots/mas2-005-finding-detail.png), [Evidence](screenshots/mas2-005-evidence.png), [Reports](screenshots/mas2-005-reports.png) e [dashboard](screenshots/mas2-005-risk-analytics.png).

## MVP local MAS2-006

O [guia rápido](docs/QUICKSTART.md) descreve `mas:setup`, `mas:start`, `mas:stop`, `mas:status`, `mas:logs`, `lab:start`, `lab:stop`, o fluxo pela interface e backup local. O gerenciador usa o PostgreSQL portátil já existente, escuta somente em loopback, registra processos próprios e deixa o banco previamente ativo em funcionamento ao encerrar. O setup não instala binários e só aplica migrations no banco local verificado. O start requer `corepack pnpm build` e migrations atualizadas.

O laboratório HTTPS fornece três rotas sintéticas com headers distintos e certificado temporário fora do repositório. Settings mostra banco, workers com heartbeat recente, tarefas, provedor e ferramentas. O dashboard orienta o próximo passo quando a organização ainda não tem ativos, avaliações ou relatórios. Relatórios agora distinguem Open, In Progress, Resolved e Risk Accepted; **não resolvidos = Open + In Progress**, com risco aceito apresentado separadamente. Snapshots anteriores permanecem preservados.

No Windows, o gerenciador inicia os workers diretamente com `node --import tsx` e compara o PID registrado ao heartbeat. Para falhas de partida, consulte `corepack pnpm mas:status`, `corepack pnpm mas:logs engine` e `corepack pnpm mas:logs reports`; o [guia rápido](docs/QUICKSTART.md) descreve o diagnóstico.

OpenAI real não foi homologado nem acionado; Mock continua padrão. ZAP passivo foi homologado somente no laboratório local isolado. Operação externa e prontidão comercial exigem validação e autorização próprias.

## Configuração de IA MAS2-007

Em **Settings → AI Providers**, OWNER e ADMIN podem cadastrar chaves para OpenAI, Google Gemini, xAI/Grok e Anthropic/Claude, escolher um identificador de modelo compatível, ativar um provedor e defini-lo como padrão. Mock dispensa chave. O botão **Testar conexão** faz uma chamada externa explícita com texto sintético e pode consumir tokens; nenhuma conexão real foi testada nesta entrega. Os agentes podem herdar o padrão da organização ou ter provedor, modelo e limites próprios. O plano congela essas escolhas antes da aprovação.

As chaves são cifradas com AES-256-GCM e vinculadas à organização e ao provedor. `mas:setup` cria a chave mestra em `.local/ai-master-key.json` sem substituir uma existente. Faça backup protegido desse arquivo junto com o banco: perder a chave impede recuperar as credenciais salvas. A API mostra apenas o sufixo mascarado. A MAS2-008 acrescentou a política de execução por organização; provedores reais ainda não foram homologados. Limites monetários são informativos enquanto não houver preços confiáveis; custo efetivamente cobrado não é inferido.

Os achados técnicos novos usam conhecimento determinístico versionado, em português e inglês, para headers HTTP e observações TLS. Relatórios PDF incluem contexto, recomendações, referências e limitações. Casos sintéticos e testes Mock não medem qualidade de modelos reais. Consulte [a arquitetura](docs/ARCHITECTURE.md), [o guia rápido](docs/QUICKSTART.md), [a captura de Settings](screenshots/mas2-007-ai-providers.png) e os PDFs sintéticos [executivo](examples/mas2-007-executive.pdf) e [técnico](examples/mas2-007-technical.pdf).

## Política de IA e ferramentas MAS2-008

**Settings → AI Providers** inclui política de execução externa por organização. OWNER/ADMIN escolhe provedores, categorias de dados e limite de chamadas, confirma transmissão e possível cobrança e pode revogar a política. Uma avaliação com agente externo exige confirmação própria antes do plano. O worker confere política, categoria, limite, consentimento da avaliação e bloqueio global antes de cada chamada. No perfil local gerenciado, essas escolhas são feitas pela interface; `AI_GLOBAL_EMERGENCY_DISABLE=true` bloqueia toda IA externa no servidor. Salvar uma API Key não habilita a política. Testar conexão é uma chamada explícita com dados sintéticos, no máximo uma por organização de cada vez e com intervalo mínimo de 60 segundos; o AI SDK não repete chamadas pagas automaticamente.

**Connectors → Security Tools** mostra disponibilidade, requisitos, isolamento, versão, última execução e diagnóstico explícito. HTTP metadata, Security headers e TLS inspection continuam disponíveis apenas dentro de escopo técnico aprovado. Na MAS2-008.1, o ZAP 2.17.1 portátil, com Import/Export 0.22.0 e Temurin JRE 21.0.13.1, foi homologado no laboratório HTTPS local. Ele inicia sob demanda em namespace de rede WSL2 sem interfaces externas, importa apenas o HEAD já capturado com `sendRequests=false`, registra alertas como observações e encerra. A execução fica indisponível se runtime ou isolamento falharem. Não há active scan, spider, replay ou serviço permanente. Veja [instalação e diagnóstico](docs/QUICKSTART.md).

Capturas locais: [política de IA](screenshots/mas2-008-ai-policy.png) e [catálogo de ferramentas](screenshots/mas2-008-security-tools.png).
