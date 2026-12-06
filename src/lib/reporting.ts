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
  return {
    total: snapshot.findings.length,
    bySeverity: counts,
    confirmed,
    open: snapshot.findings.filter((finding) => finding.status === "Open")
      .length,
  };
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
    `${pt ? "Achados" : "Findings"}: ${metrics.total} | Critical ${metrics.bySeverity.Critical} | High ${metrics.bySeverity.High} | Medium ${metrics.bySeverity.Medium} | Low ${metrics.bySeverity.Low} | Informational ${metrics.bySeverity.Informational}`,
    snapshot.run?.mockProvider
      ? "Provider: Mock — deterministic agent output; no paid AI was used."
      : "Provider: deterministic database snapshot.",
    "",
    `## ${pt ? "Resumo e prioridades" : "Summary and priorities"}`,
    pt
      ? `${metrics.confirmed} achado(s) confirmado(s) por revisão humana; ${metrics.open} aberto(s). A priorização considera severidade e criticidade do ativo, sem alterar a severidade técnica.`
      : `${metrics.confirmed} finding(s) confirmed by human review; ${metrics.open} open. Prioritization considers severity and asset criticality without changing technical severity.`,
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
      `${pt ? "Severidade" : "Severity"}: ${finding.severity} | ${pt ? "Confiança" : "Confidence"}: ${finding.confidence} | ${pt ? "Classificação" : "Classification"}: ${finding.classification}`,
      `${pt ? "Revisão" : "Review"}: ${finding.reviewState} | ${pt ? "Resolução" : "Resolution"}: ${finding.status}`,
      finding.description,
      `${pt ? "Justificativa" : "Rationale"}: ${finding.severityRationale}`,
      `${pt ? "Impacto potencial" : "Potential impact"}: ${finding.impact || (pt ? "Não demonstrado" : "Not demonstrated")}`,
      `${pt ? "Recomendação" : "Recommendation"}: ${finding.recommendation}`,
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
  return lines.join("\n");
}
