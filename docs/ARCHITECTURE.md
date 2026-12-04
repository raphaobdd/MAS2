# Arquitetura

Aplicação única em Next.js App Router. O layout de servidor seleciona mensagens via cookie `mas-locale`; o shell de cliente controla navegação, tema e comando. Dados ilustrativos ficam em `src/lib/demo.ts`. Gráficos Recharts são componentes de cliente. `GET /api/health` é um Route Handler.

Componentes visuais seguem tokens CSS para temas claro e escuro. Nenhum banco, fila, scanner ou provedor de IA é carregado.
