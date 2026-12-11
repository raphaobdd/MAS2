<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Entregas MAS2 autorizadas

Para cada entrega solicitada e autorizada do MAS2: implementar, validar, atualizar a documentação relevante, criar um commit descritivo e fazer push para a branch de trabalho autorizada. Antes do push, conferir o estado do Git, o diff, os testes e a ausência de segredos ou dados locais no commit. Preservar alterações remotas e não usar force push.

Esta autorização não inclui scanners, operações externas de segurança, serviços pagos ou mudanças na infraestrutura do sistema operacional. Essas ações exigem autorização específica.

Para a MAS2-006 e entregas locais seguintes, preservar o perfil PostgreSQL portátil em `.local`, validar start/stop somente sobre processos gerenciados e registrar medições e testes efetivamente executados. Não confundir o laboratório sintético com operação externa ou prontidão comercial.

Na MAS2-007, preservar a chave mestra local fora do Git e do banco; validar integrações reais de IA somente com autorização específica. Não apresentar resultados Mock como qualidade de modelos reais, nem valores de custo estimado como cobrança efetiva.

Na MAS2-008.1, ZAP passivo só pode executar com runtime oficial portátil, Java compatível e namespace WSL2 sem rota nem interface externa verificados no momento da operação. A autorização técnica continua ligada ao escopo exato e ao plano aprovado; alertas não comprovam exploração. Não executar scanners ativos, alvos externos ou Nuclei nesta entrega.

## Interfaces MARS

Novas interfaces devem seguir a identidade MARS documentada em `docs/BRAND.md`, usar tokens semânticos e componentes shadcn/ui com preset Mira, Tailwind, Geist e Phosphor Icons. O MCP shadcn é recomendado quando disponível, mas não obrigatório; a CLI e a documentação/registry oficiais são alternativas. Preservar responsividade, navegação por teclado, tema claro/escuro e PT-BR/EN. Nomes comerciais ATLAS, ARES, PHOBOS e DEIMOS não alteram IDs técnicos persistidos.
