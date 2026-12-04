# MAS 2.0

Fundação visual de uma plataforma empresarial de segurança. Esta entrega usa somente dados demonstrativos; não executa varreduras, não conecta provedores e não produz resultados reais de segurança.

## Iniciar

```powershell
cd D:\MAS-V2
corepack pnpm install
corepack pnpm dev
```

Abra http://localhost:3000. `GET /api/health` retorna o estado da aplicação.

## Verificações

```powershell
corepack pnpm lint
corepack pnpm exec tsc --noEmit
corepack pnpm build
```

Stack: Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, Phosphor Icons, Geist, Recharts, next-intl, next-themes e Biome. O diretório `src/lib/demo.ts` concentra os dados fictícios.

A imagem de referência aprovada não estava presente no anexo recebido. A interface foi construída a partir da descrição textual e deve passar por comparação visual quando a imagem estiver disponível.

Capturas da interface estão em `screenshots/`: dashboard em 1920, 1440, 1280 e mobile, além de Assets e AI Agents.
