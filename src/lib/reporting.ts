export type ReportSnapshot = {
  schemaVersion: 1;
  generatedAt: string;
  language: "pt-BR" | "en";
  type: "Executive" | "Technical";
  organization: { id: string; name: string };
  assessment: { id: string; name: string; createdAt: string };
  asset: { id: string; name: string; identifier: string; criticality: string };
  run: {
    id: string;
    objective: string;
    mode: string;
    scope: string | null;
    startedAt: string | null;
    finishedAt: string | null;
    status: string;
    mockProvider: boolean;
  } | null;
  tools: { id: string; version: string; status: string }[];
  unavailableTools: string[];
  findings: {
    id: string;
    title: string;
    description: string;
    category: string;
    location: string;
    severity: string;
    severityRationale: string;
    confidence: string;
    classification: string;
    reviewState: string;
    status: string;
    impact: string;
    recommendation: string;
    reference?: string | null;
    limitation?: string | null;
    evidenceIds: string[];
  }[];
  evidence: {
    id: string;
    toolId: string | null;
    toolVersion: string | null;
    createdAt: string;
    content: string;
    contentHash: string | null;
    limitations: string[];
  }[];
  limitations: string[];
};
export function summary(snapshot: ReportSnapshot) {
  const counts = Object.fromEntries(
    ["Critical", "High", "Medium", "Low", "Informational"].map((severity) => [
      severity,
      snapshot.findings.filter((finding) => finding.severity === severity)
        .length,
    ]),
  );
  const confirmed = snapshot.findings.filter(
    (finding) => finding.reviewState === "Confirmed",
  ).length;
  const byStatus = Object.fromEntries(
    ["Open", "In Progress", "Resolved", "Risk Accepted"].map((status) => [
      status,
      snapshot.findings.filter((finding) => finding.status === status).length,
    ]),
  );
  return {
    total: snapshot.findings.length,
    bySeverity: counts,
    confirmed,
    byStatus,
    open: byStatus.Open,
    unresolved: byStatus.Open + byStatus["In Progress"],
  };
}
export function reportLabel(value: string, language: "pt-BR" | "en") {
  if (language === "en") return value;
  const labels: Record<string, string> = {
    Critical: "Crítica",
    High: "Alta",
    Medium: "Média",
    Low: "Baixa",
    Informational: "Informativa",
    Open: "Aberto",
    "In Progress": "Em andamento",
    Resolved: "Resolvido",
    "Risk Accepted": "Risco aceito",
    Confirmed: "Confirmado",
    "Pending Review": "Revisão pendente",
    "False Positive": "Falso positivo",
    Observation: "Observação",
    Hypothesis: "Hipótese",
    "Not demonstrated": "Não demonstrado",
  };
  return labels[value] ?? value;
}
export function reportText(snapshot: ReportSnapshot) {
  const pt = snapshot.language === "pt-BR";
  const metrics = summary(snapshot);
  const lines = [
    `# MAS2 | ${snapshot.type === "Executive" ? (pt ? "Relatório Executivo" : "Executive Report") : pt ? "Relatório Técnico" : "Technical Report"}`,
    `${pt ? "Organização" : "Organization"}: ${snapshot.organization.name}`,
    `${pt ? "Avaliação" : "Assessment"}: ${snapshot.assessment.name}`,
    `${pt ? "Ativo" : "Asset"}: ${snapshot.asset.name}`,
    `${pt ? "Escopo" : "Scope"}: ${snapshot.run?.scope ?? snapshot.asset.identifier}`,
    `${pt ? "Objetivo" : "Objective"}: ${snapshot.run?.objective ?? snapshot.assessment.name}`,
    `${pt ? "Período" : "Period"}: ${snapshot.run?.startedAt ?? snapshot.assessment.createdAt} — ${snapshot.run?.finishedAt ?? snapshot.generatedAt}`,
    `${pt ? "Achados" : "Findings"}: ${metrics.total} | ${reportLabel("Critical", snapshot.language)} ${metrics.bySeverity.Critical} | ${reportLabel("High", snapshot.language)} ${metrics.bySeverity.High} | ${reportLabel("Medium", snapshot.language)} ${metrics.bySeverity.Medium} | ${reportLabel("Low", snapshot.language)} ${metrics.bySeverity.Low} | ${reportLabel("Informational", snapshot.language)} ${metrics.bySeverity.Informational}`,
    snapshot.run?.mockProvider
      ? "Provider: Mock — deterministic agent output; no paid AI was used."
      : "Provider: deterministic database snapshot.",
    "",
    `## ${pt ? "Resumo e prioridades" : "Summary and priorities"}`,
    pt
      ? `${metrics.confirmed} confirmado(s) por revisão humana. Estados: ${metrics.byStatus.Open} aberto(s), ${metrics.byStatus["In Progress"]} em andamento, ${metrics.byStatus.Resolved} resolvido(s), ${metrics.byStatus["Risk Accepted"]} com risco aceito. Não resolvidos = abertos + em andamento (${metrics.unresolved}). A priorização considera severidade e criticidade do ativo.`
      : `${metrics.confirmed} confirmed by human review. States: ${metrics.byStatus.Open} open, ${metrics.byStatus["In Progress"]} in progress, ${metrics.byStatus.Resolved} resolved, ${metrics.byStatus["Risk Accepted"]} risk accepted. Unresolved = open + in progress (${metrics.unresolved}). Prioritization considers severity and asset criticality.`,
    "",
    `## ${pt ? "Contexto de risco" : "Risk context"}`,
    pt
      ? "Observações registradas no escopo autorizado não equivalem a exploração demonstrada; a revisão humana define as prioridades."
      : "Observations in the authorized scope do not equal demonstrated exploitation; human review determines priorities.",
    "",
  ];
  if (snapshot.type === "Technical")
    lines.push(
      `## ${pt ? "Metodologia e ferramentas" : "Methodology and tools"}`,
      pt
        ? "Análise limitada de registros de evidência e operações autorizadas. Nenhum scan ativo ou exploração."
        : "Limited analysis of recorded evidence and authorized operations. No active scanning or exploitation.",
      ...snapshot.tools.map(
        (tool) => `- ${tool.id} v${tool.version}: ${tool.status}`,
      ),
      ...snapshot.unavailableTools.map((tool) => `- ${tool}: unavailable`),
      "",
    );
  lines.push(`## ${pt ? "Resultados" : "Results"}`);
  if (!snapshot.findings.length)
    lines.push(
      pt
        ? "Nenhum achado registrado nesta avaliação."
        : "No findings recorded for this assessment.",
    );
  for (const finding of snapshot.findings) {
    lines.push(
      `### ${finding.title}`,
      `${pt ? "Severidade" : "Severity"}: ${reportLabel(finding.severity, snapshot.language)} | ${pt ? "Confiança" : "Confidence"}: ${finding.confidence} | ${pt ? "Classificação" : "Classification"}: ${reportLabel(finding.classification, snapshot.language)}`,
      `${pt ? "Revisão" : "Review"}: ${reportLabel(finding.reviewState, snapshot.language)} | ${pt ? "Resolução" : "Resolution"}: ${reportLabel(finding.status, snapshot.language)}`,
      finding.description,
      `${pt ? "Justificativa" : "Rationale"}: ${finding.severityRationale}`,
      `${pt ? "Impacto potencial" : "Potential impact"}: ${finding.impact || (pt ? "Não demonstrado" : "Not demonstrated")}`,
      `${pt ? "Recomendação" : "Recommendation"}: ${finding.recommendation}`,
      ...(finding.limitation
        ? [`${pt ? "Limitação" : "Limitation"}: ${finding.limitation}`]
        : []),
      ...(finding.reference
        ? [`${pt ? "Referência" : "Reference"}: ${finding.reference}`]
        : []),
      ...(snapshot.type === "Technical"
        ? [
            `${pt ? "Evidências" : "Evidence"}: ${finding.evidenceIds.join(", ") || "—"}`,
          ]
        : []),
      "",
    );
  }
  lines.push(
    `## ${pt ? "Limitações" : "Limitations"}`,
    ...snapshot.limitations.map((item) => `- ${item}`),
  );
  if (snapshot.type === "Executive")
    lines.push(
      "",
      `## ${pt ? "Plano de remediação" : "Remediation plan"}`,
      ...snapshot.findings
        .filter(
          (item) => item.status === "Open" || item.status === "In Progress",
        )
        .map((item) => `- ${item.title}: ${item.recommendation}`),
    );
  return lines.join("\n");
}
