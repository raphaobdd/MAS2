# MARS — identidade de interface

**MARS** significa *Multi-Agent Reconnaissance & Security*. Assinatura: **Intelligent Security Operations**. Slogan: **Security beyond the surface**. A interface usa linguagem de operações de segurança, com referências visuais discretas a órbitas e topografia marciana. Dados operacionais sempre vêm da organização ativa; a demonstração permanece identificada.

## Marca e tipografia

O símbolo original combina uma órbita circular e um `M` geométrico. A implementação vetorial está em `src/components/shared/logo.tsx`; o favicon usa a mesma construção em `src/app/icon.svg`. Ambos funcionam sobre fundos claros e escuros por contraste de cor. Geist Sans é a tipografia da interface. A marca usa letras compactas e títulos com espaçamento reduzido. Os relatórios usam fontes PDF padrão para portabilidade.

## Paleta e tokens

| Papel | Escuro | Claro |
| --- | --- | --- |
| Fundo | `#0C0A09` Deep Space | `#F4EDE6` Polar Ice |
| Superfície | `#1C1512` Martian Surface | `#FFFAF5` |
| Borda | `#392922` Surface Border | `#D7C5B8` |
| Texto | `#F4EDE6` | `#241913` |
| Ação principal | `#F07842` Solar Orange | `#A43E24` cobre de contraste |
| Destaque | `#C45132` Mars Red | `#BC5733` |
| Texto secundário | `#BCA99C` | `#695B52` |

Os tokens semânticos ficam em `src/app/globals.css` e alimentam Tailwind e shadcn/ui. Sucesso, alerta e perigo mantêm cores próprias; severidades preservam distinção por texto e cor. Não use cor como único indicador de estado.

## Componentes

`components.json` preserva Mira e Phosphor. A composição usa Sidebar, Card, Button, Badge, Input, Sheet, Tabs, Tooltip, Progress, Skeleton e Chart do shadcn/ui. O registry Mira respondeu 404 durante esta entrega; os arquivos foram gerados pela CLI oficial com estilo compatível e o preset Mira foi restaurado no arquivo de configuração. A camada visual MARS usa os tokens acima. Os ícones de navegação e agentes usam Phosphor.

O dashboard usa dados reais de `/api/dashboard` em modo operacional, um hero com Marte vetorial, indicadores, severidade, tendências e atividade. Sidebar e controles têm estados de foco visíveis. Em telas estreitas, a navegação recolhe e os cartões refluem; o movimento respeita `prefers-reduced-motion`. O tema claro e escuro usa `next-themes`.

## Agentes

| Marca | Papel técnico | Cor |
| --- | --- | --- |
| ATLAS | Orchestrator Agent | Solar Orange |
| ARES | Security Agent | terracota |
| PHOBOS | Validation Agent | violeta mineral |
| DEIMOS | Report Agent | azul acinzentado |

Os nomes comerciais mudam apenas a apresentação. IDs, contratos, configurações e histórico técnico continuam com os identificadores persistidos. Os símbolos vêm de ícones Phosphor distintos.

## Relatórios e exemplos

Os PDFs executivos e técnicos usam capa clara com planeta e órbita vetoriais, cobre, caixas de severidade, cabeçalho, rodapé e paginação. Fatos, evidências, limitações e versões imutáveis são preservados. Exemplos sintéticos: [executivo](../examples/mars-executive.pdf) e [técnico](../examples/mars-technical.pdf). Para gerar novas versões, conclua uma avaliação Mock no laboratório e exporte os tipos Executivo e Técnico em Reports. Nunca use dados de clientes em capturas de demonstração.

As [capturas reais do navegador](screenshots/mars/) cobrem login, visão geral em cinco larguras e as principais rotas operacionais com uma organização sintética.

## Acessibilidade e aplicação futura

Use componentes oficiais, rótulos visíveis, foco de teclado, contraste suficiente, tabelas com rolagem horizontal em telas pequenas e textos PT-BR/EN. A CLI oficial e o registry são alternativas válidas ao MCP shadcn. Não adicione animações pesadas ou métricas fictícias ao modo operacional.
