# Arquitetura

Next.js App Router serve a interface e Route Handlers. Sem `DATABASE_URL`, páginas usam `src/lib/demo.ts`. Com banco configurado, as páginas operacionais chamam `/api/resources/*` e `/api/jobs`; cada consulta e mutação usa a sessão Better Auth e filtra por `ownerId`.

O Drizzle ORM define o esquema em `src/db/schema.ts`; `drizzle/` contém migrações PostgreSQL. `scripts/worker.ts` reivindica tarefas de relatório com `FOR UPDATE SKIP LOCKED`, lê achados do mesmo proprietário e grava o relatório. `src/lib/report-orchestrator.ts` executa análise, validação e redação em sequência via AI SDK quando há chave; sem chave, gera um resumo determinístico.

`scripts/connector-worker.ts` é outro processo. Ele reivindica tarefas de conector, valida hostname permitido e IP público, faz GET por HTTPS e importa um inventário limitado e validado. Não possui credenciais ou lógica de varredura.

Temas e tradução continuam no shell de cliente. O dashboard inicial permanece demonstrativo; as seções operacionais mostram dados reais quando o banco está ativo.
