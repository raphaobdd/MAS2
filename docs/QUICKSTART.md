# Guia rápido — MVP local

Requisitos: Node.js 24, pnpm via Corepack, dependências instaladas e o PostgreSQL 17 portátil do projeto em `.local/postgresql-17` com dados em `.local/pgdata`. O gerenciador não baixa programas nem instala serviços do Windows.

```powershell
corepack pnpm install
corepack pnpm mas:setup
corepack pnpm build
corepack pnpm mas:start
corepack pnpm mas:status
```

Se `.env.local` não existir, `mas:setup` cria o arquivo com segredo aleatório e pede que você configure `DATABASE_URL`. Execute `mas:setup` novamente após preencher a URL do PostgreSQL portátil. O setup aplica migrations somente ao banco local verificado em `127.0.0.1:55432`; faça backup antes de migrar dados importantes. `mas:start` requer build pronto, verifica banco e migrations e inicia aplicação e workers em loopback. Acesse **http://localhost:3000**. `mas:stop` encerra apenas processos registrados pelo gerenciador. O PostgreSQL que já estava ativo antes do start permanece ativo.

```powershell
corepack pnpm mas:logs             # últimos registros sanitizados
corepack pnpm mas:logs engine      # app, engine, reports, postgres ou lab
corepack pnpm lab:start
corepack pnpm lab:stop
corepack pnpm mas:stop
```

No Windows, `mas:start` executa cada worker com `node --import tsx` no próprio processo registrado pelo gerenciador. Se a prontidão falhar, a mensagem inclui PID do processo, PID e idade do heartbeat; `mas:logs engine` e `mas:logs reports` mostram o comando de início e a confirmação do worker, sem imprimir variáveis de ambiente. O gerenciador verifica a linha de comando e a hora de criação antes de encerrar um PID registrado. Não encerre processos manualmente por número de PID.

Na validação local da MAS2-006.1, o início frio medido levou 41,3 segundos. `mas:status` confirmou aplicação, PostgreSQL e dois workers ativos com heartbeats recentes; `mas:logs engine` e `mas:logs reports` mostraram PID e prontidão. Uma avaliação técnica no laboratório autorizado, com Mock Provider e aprovação humana, concluiu quatro agentes e três ferramentas, produziu três evidências, seis achados e relatório. Lint passou com cinco avisos preexistentes; typecheck, nove testes unitários, `test:engine`, `test:security`, `test:findings` e `test:integration` passaram. A primeira tentativa de `test:integration` recebeu HTTP 429 no cadastro após outros testes sintéticos; uma nova execução depois da janela de rate limit passou. O build não foi repetido porque o hotfix altera apenas scripts de runtime e documentação.

O laboratório usa `https://localhost:64134` com certificado temporário fora do repositório. Cadastre como **Web Application** o endereço exato `https://localhost:64134/headers-missing`. Também há `/healthy` e `/headers-weak`. Crie uma avaliação técnica para o mesmo endereço, selecione HTTP metadata, Security headers e TLS inspection, declare sua autorização para o laboratório, solicite o plano e aprove a versão como OWNER ou ADMIN. O laboratório não aprova execuções automaticamente. Acompanhe **AI Agents**, consulte **Evidence** e **Findings**, depois gere relatórios em **Reports** e exporte PDF/JSON; Findings oferece CSV. Use `lab:stop` ao terminar. O laboratório fica restrito a loopback e mantém validação TLS.

O modo **DEMO** apresenta dados fictícios e não exige banco. O modo **LAB** usa autenticação, PostgreSQL, Mock Provider, ferramentas locais e dados persistidos. Operações em alvos externos, OpenAI real, ZAP e conectores externos permanecem desativados por padrão. LAB não equivale a produção comercial.

**Diagnóstico de IA:** Settings informa se há chave OpenAI no servidor e se a execução externa está liberada, sem revelar a chave. Um futuro teste pago requer autorização específica, dados exclusivamente sintéticos, modelo e teto financeiro definidos antes da execução. O motor limita a saída a 1.000 tokens por agente e o texto de entrada a 30.000 caracteres; não há controle monetário automático. A integração OpenAI real ainda não foi homologada. ZAP passivo opera somente com runtime isolado verificado e distingue alertas reais de resultados sintéticos.

## Backup local

Com o PostgreSQL portátil disponível, salve um dump em `.local/backups`, que está fora do Git. Use o usuário, host, porta e banco de sua `DATABASE_URL` com `pg_dump` do mesmo PostgreSQL. Evite incluir senha na linha de comando; use `PGPASSWORD` somente no processo local e limpe a variável depois. Exemplo, substituindo os valores pelos da sua instalação:

```powershell
New-Item -ItemType Directory -Force .local/backups
$env:PGPASSWORD = '<senha local>'
.local/postgresql-17/pgsql/bin/pg_dump.exe -h 127.0.0.1 -p 55432 -U mas2dev -d mas_v2 -Fc -f .local/backups/mas2.dump
Remove-Item Env:PGPASSWORD
```

Para restaurar, crie **um banco novo e vazio** com `createdb`, execute `pg_restore --no-owner --no-privileges -d <banco_novo> .local/backups/mas2.dump`, confira tabelas e dados com `psql`, e só então ajuste manualmente a URL de uma instância de teste. Nunca restaure sobre o banco em uso. Dumps, certificados, logs e `.env.local` permanecem locais.

## Homologação local de 06 e 08/12/2026

`mas:setup`, `mas:start`, `mas:status`, `mas:logs`, `lab:start`, `lab:stop` e `mas:stop` foram executados. O fluxo sintético gerenciado criou conta, organização, ativo, plano aprovado, avaliação completa com quatro agentes Mock, três ferramentas, três evidências, seis achados, revisão de achado, relatórios executivo e técnico e exports PDF/JSON/CSV. Persistência foi confirmada após reinício. As rotas HTML autenticadas de Overview, Assets, Assessments, AI Agents, Findings, Evidence, Reports, Settings e Organizations retornaram conteúdo. O navegador confirmou visualmente [Overview](../screenshots/mas2-006-overview.png), [Settings](../screenshots/mas2-006-settings.png), [Reports](../screenshots/mas2-006-reports.png) e [Settings em 390 px](../screenshots/mas2-006-settings-mobile.png). Pela interface, outra conta sintética criou um ativo e uma avaliação, aprovou e executou o plano, abriu três evidências válidas, revisou um dos seis achados e gerou versões executiva e técnica em português; os relatórios refletiram a revisão. As páginas dos PDFs [executivo](../screenshots/mas2-006-executive-page2.png) e [técnico](../screenshots/mas2-006-technical-page2.png) também foram inspecionadas.

Lint passou com cinco avisos preexistentes; typecheck, nove testes unitários, build e `test:integration`, `test:engine`, `test:security`, `test:findings` passaram. O dump local de 372.197 bytes foi restaurado em banco descartável, conferido e o banco de teste foi removido. O backup permanece em `.local/backups` e não entra no Git.

Medições pontuais de processos no Windows, com PostgreSQL já ativo antes do MAS: parado, 91,5 MB de RAM do PostgreSQL; iniciado e ocioso, 359,5 MB dos processos Node do MAS mais 265,3 MB do PostgreSQL, total 624,8 MB e CPU próxima de 0% em um intervalo de 2 segundos; durante avaliação sintética, pico amostrado de 747,4 MB e média aproximada de 18,6% de um núcleo em 9 segundos. O start gerenciado aquecido observado levou 8,6 segundos. Em 08/12, um início frio após o PostgreSQL ter parado levou cerca de 87 segundos; depois de reduzir as consultas de processo na checagem de heartbeat dos workers, outro início frio levou 42,4 segundos. O fluxo completo de avaliação, revisão e exports levou 5,76 segundos. `.local` ocupava 1.706,5 MB e `.next` 809,9 MB. Essas são amostras da máquina de desenvolvimento, não limites garantidos.

## MAS2-007: provedores e agentes

Em Settings, abra AI Providers. Como OWNER ou ADMIN, selecione OpenAI, Google Gemini, xAI/Grok ou Anthropic/Claude, informe a API Key e o identificador do modelo, defina os limites e salve. A interface mostra somente o final mascarado da chave. É possível substituir ou excluir a credencial. Mock funciona sem chave. O link de catálogo leva à documentação oficial do provedor; confirme o modelo escolhido nela.

O botão Testar conexão envia somente uma frase sintética ao provedor escolhido e pode consumir tokens. Essa ação exige clique explícito; abrir Settings não faz chamadas externas. O teste real não foi executado na homologação local da MAS2-007. O estado configurado não equivale a conexão validada. Para executar agentes reais, consulte a política por organização da MAS2-008 abaixo; o fluxo Mock permanece padrão.

Em AI Agents, configure cada agente separadamente ou deixe herdar o padrão da organização. Limites de chamadas, tentativas, tokens, timeout, temperatura e orçamento informativo aparecem na tela. A avaliação guarda as escolhas efetivas ao solicitar o plano; mudanças posteriores em Settings não alteram esse snapshot. O orçamento financeiro não garante bloqueio em moeda sem preços confiáveis.

`mas:setup` cria `.local/ai-master-key.json` somente se ele não existir. Faça backup protegido desse arquivo **junto com** o dump do PostgreSQL e restaure ambos antes de usar credenciais antigas. Se a chave for perdida, recadastre as API Keys. Não envie o arquivo ao Git, nem o copie para relatórios ou suporte. A chave contém versão para evolução futura; a versão 1 não faz rotação automática. O banco guarda apenas o segredo cifrado com AES-256-GCM. Organizações têm configurações independentes.

Para repetir o benchmark sintético: `corepack pnpm test`, `corepack pnpm test:engine`, `corepack pnpm test:security` e `corepack pnpm test:findings` com PostgreSQL e aplicação locais. Esses testes exercitam Mock, saídas inválidas, evidências e escopo; não medem LLM real. Os PDFs continuam úteis sem chave externa. Veja a captura [AI Providers](../screenshots/mas2-007-ai-providers.png).

## MAS2-008: política de IA e ferramentas

Depois de `corepack pnpm mas:setup` e `corepack pnpm build`, inicie com `corepack pnpm mas:start`. A migration `0010` preserva os dados existentes; faça backup antes de aplicar. Em Settings → AI Providers, cadastre e habilite o provedor, selecione as categorias de dados permitidas e o máximo de chamadas por avaliação, marque a confirmação de transmissão e possível cobrança e salve a política. `agent_results` cobre saídas anteriores transmitidas a Validation e Report. A política da organização começa desabilitada. Para cada avaliação que usar IA externa, confirme separadamente o envio dos dados antes de solicitar o plano. A revogação em Settings bloqueia novas chamadas. `AI_GLOBAL_EMERGENCY_DISABLE=true`, configurado pelo administrador do servidor, prevalece sobre a interface. Não há chave real nem chamada paga homologada nesta entrega.

O botão Testar conexão chama o provedor somente após clique e usa dados sintéticos. O diagnóstico é limitado a uma execução simultânea por organização, intervalo mínimo de 60 segundos e nenhuma repetição automática pelo AI SDK. O estado validado pertence à versão exata da credencial, modelo e limites testados. Tokens não informados pelo provedor aparecem como desconhecidos, não como zero.

Em Connectors → Security Tools, consulte requisitos, versão, isolamento, disponibilidade, limitações e última execução. Diagnosticar verifica o runtime local sem iniciar ZAP. A MAS2-008.1 usa ZAP 2.17.1 Cross Platform, Import/Export 0.22.0 e Temurin JRE 21.0.13.1 portáteis em `.local/runtime-tools`; o Java 8 global não é alterado. A execução requer WSL2 com `unshare --net` e somente loopback na nova namespace. O MAS importa apenas uma resposta HEAD capturada (`sendRequests=false`); sem runtime ou isolamento, a capacidade fica indisponível. Não há instalação pela interface.

Cada execução ZAP tem limite de 100 s, heap Java de 512 MiB, cancelamento por marcador e remoção dos temporários; `MAS2_ZAP_DISABLE=true` bloqueia administrativamente novas execuções. A API ZAP fica em `127.0.0.1` dentro do namespace isolado e usa chave efêmera. Não configure essa capacidade para alvos externos sem uma autorização e revisão de isolamento próprias.

Os downloads oficiais são [ZAP 2.17.1](https://www.zaproxy.org/download/), [Import/Export 0.22.0](https://www.zaproxy.org/addons/) e [Temurin JRE 21](https://adoptium.net/temurin/releases/). Nesta máquina, os arquivos de 304.366.443, 1.167.483 e 52.190.567 bytes foram verificados pelos SHA-256 `128968bed4afebc7bc4d6170d34d31927f69e2b52913b164450c8567eef7100e`, `80ce526c6366f053c5428f663cfc6abdab313616475cdcf0b296e33fdb146f57` e `18f44fab9065217f3ba61d0eef8a7b5f3c3713aa7293001b0d4ac10ede3850f0`. Extraia ZAP em `.local/runtime-tools/zap/ZAP_2.17.1`, Java em `.local/runtime-tools/java` e coloque o add-on em `zap/ZAP_2.17.1/plugin`. Esses diretórios são ignorados pelo Git. Depois, `corepack pnpm mas:status` e o botão Diagnosticar mostram o estado; `corepack pnpm mas:logs engine` ajuda a investigar falhas. Não execute `scripts/zap-isolated.sh` diretamente fora de `unshare --net`; ele recusa esse uso.

No Windows, confira cada arquivo com `Get-FileHash <arquivo> -Algorithm SHA256` antes de extrair. Para o JRE Linux, use `wsl -u root -- tar -xzf /mnt/d/MAS-V2/.local/runtime-tools/downloads/<arquivo>.tar.gz -C /mnt/d/MAS-V2/.local/runtime-tools/java --strip-components=1 --no-same-owner`; o `tar` do Windows apresentou erros em links de arquivos legais, enquanto a extração pelo WSL terminou com código zero. Confirme com `wsl -u root -- /mnt/d/MAS-V2/.local/runtime-tools/java/bin/java -version`. Isso não altera o Java global, PATH ou serviços do Windows.

Homologação em 10/12/2026: o laboratório HTTPS existente concluiu avaliação técnica Mock com quatro ferramentas, quatro evidências, seis achados, um alerta ZAP correlacionado e relatório técnico versionado. O ZAP consumiu 31,0 s na segunda execução. O teste de regressão registrou duas operações ao alvo (HEAD e TLS), sem replay. Em amostras pontuais, o núcleo gerenciado ocioso somou 240,1 MiB de working set em três processos Node e 5,5% de um núcleo; o Java ZAP atingiu cerca de 474 MiB RSS e 196% de um núcleo durante a inicialização, enquanto `vmmemWSL` chegou a 1,55 GiB. Após o encerramento, nenhum processo Java ZAP permaneceu, mas o WSL ainda ocupava aproximadamente 1,22 GiB de working set; o MAS não encerra a distribuição WSL, que pode hospedar outros processos. Essas medidas não são limites máximos. O ZAP permanece desligado quando não há avaliação.

Na medição separada com um HAR sintético, o ZAP levou 25,7 s para ficar pronto, 0,5 s para importar, 2,7 s entre prontidão e coleta final de alertas, e 28,4 s no total dentro do script. A execução real do laboratório teve duração total de 31,0 s, sem medição separada de inicialização naquela execução. O registro técnico agora inclui esses tempos por operação.

Em amostra ociosa de 10/12/2026, os três processos Node gerenciados do núcleo somaram 322,8 MiB de working set, e os processos PostgreSQL somaram 353,7 MiB. Nenhum processo ZAP foi detectado. São medidas pontuais desta máquina, sem garantia de consumo máximo.

## Interface MARS

Acesse http://localhost:3000 após `corepack pnpm mas:start`. Use o seletor de tema e idioma no cabeçalho; a navegação recolhe em telas pequenas e abre por teclado com Ctrl+B. Ctrl+K abre a busca de páginas. O nome comercial dos agentes é ATLAS, ARES, PHOBOS e DEIMOS; o fluxo Mock e os IDs técnicos permanecem iguais. A configuração visual está em [BRAND.md](BRAND.md). Para avaliar uma entrega visual, abra login, overview, avaliações, agentes, achados e relatórios nos temas claro/escuro. Não configure uma chave paga para testar o fluxo local.