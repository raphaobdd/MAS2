# Roadmap

## MAS2-001 — Base visual e técnica

Concluída no commit `67ccbb0`: interface, Next.js, PostgreSQL/Drizzle, Better Auth, workers de relatórios e conectores e modo DEMO.

## MAS2-002 — Enterprise Core & Asset Management

Implementada nesta etapa: organizações e convites por link, OWNER/ADMIN/ANALYST/VIEWER, isolamento por organização, migração incremental de dados anteriores, gestão de ativos, dashboard com dados reais e auditoria. A homologação local usa PostgreSQL 17 portátil e dados sintéticos. Os fluxos externos de IA e conectores continuam desativados.

Pendências para implantação real: política de cadastro, serviço de email opcional, gestão de segredos e backup, observabilidade e validação das políticas de integrações externas. Nenhuma dessas pendências impede o uso funcional no ambiente local autorizado.

## MAS2-003

Não iniciada. O motor multiagente depende de desenho e autorização próprios.
