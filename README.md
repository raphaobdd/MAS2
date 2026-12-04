# MAS 2.0

Plataforma de operações de segurança. Sem banco configurado, a interface continua em modo demonstrativo. Com PostgreSQL configurado, ativos, avaliações, achados, relatórios, conectores e tarefas usam dados persistidos por usuário.

## Iniciar a demonstração

```powershell
corepack pnpm install
corepack pnpm dev
```

Abra http://localhost:3000. `GET /api/health` informa `demo` ou `operational`.

## Ativar os fluxos persistidos

1. Inicie um PostgreSQL 17. O arquivo `compose.yaml` oferece uma instância local se Docker estiver instalado: `docker compose up -d`.
2. Copie `.env.example` para `.env.local` e defina `DATABASE_URL`, `BETTER_AUTH_SECRET` (valor aleatório com pelo menos 32 caracteres) e `BETTER_AUTH_URL`.
3. Execute `corepack pnpm db:migrate` com `DATABASE_URL` exportada no terminal. O Drizzle Kit lê essa variável diretamente; o Next.js lê `.env.local` automaticamente.
4. Inicie `corepack pnpm dev`, crie uma conta na página de ativos e cadastre um ativo.
5. Em terminais separados, exporte as variáveis necessárias de `.env.local` (`DATABASE_URL` e, conforme o caso, `OPENAI_API_KEY`, `AI_MODEL` ou `CONNECTOR_ALLOWED_HOSTS`). Execute `corepack pnpm worker` para gerar relatórios e `corepack pnpm connector:worker` para importar inventário dos conectores.

Os dados são isolados por usuário. O cadastro por email e senha está aberto nesta versão; restrinja cadastro e configure gestão de organizações antes de uso multiusuário empresarial.

## Conectores

O processo de conectores não roda dentro da aplicação web. Ele lê apenas URLs HTTPS configuradas e exige hostname exato em `CONNECTOR_ALLOWED_HOSTS`. Rejeita IPs privados, fixa o IPv4 resolvido na conexão, limita resposta a 1 MB e espera JSON no formato:

```json
{"assets":[{"name":"api.example.com","type":"API","environment":"Production","criticality":"High"}]}
```

Crie o conector, ative-o e clique em **Sync**. A importação é de leitura; os ativos locais recebem status `Monitored`. Não há credenciais de provedores nesta versão.

## Relatórios e IA

Crie um relatório e clique em **Generate**. O worker usa os achados registrados. Se `OPENAI_API_KEY` estiver definida, executa análise, validação e redação via Vercel AI SDK; sem chave, gera um relatório determinístico. Texto de achados é tratado como entrada não confiável. Nenhum scanner ou ação remota é executado.

## Verificações

```powershell
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm build
```

O diretório `drizzle/` contém a migração inicial. Os dados antigos em `src/lib/demo.ts` continuam apenas para a experiência demonstrativa. A imagem de referência visual não estava disponível no anexo original; capturas estão em `screenshots/`.
