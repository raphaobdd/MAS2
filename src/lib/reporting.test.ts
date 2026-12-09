import assert from "node:assert/strict";
import { test } from "node:test";
import { type ReportSnapshot, reportText, summary } from "./reporting";

test("report distinguishes resolution states and excludes accepted risk from unresolved", () => {
  const snapshot: ReportSnapshot = {
    schemaVersion: 1,
    generatedAt: "2026-12-06T00:00:00Z",
    language: "pt-BR",
    type: "Executive",
    organization: { id: "org", name: "Laboratório" },
    assessment: {
      id: "assessment",
      name: "Teste",
      createdAt: "2026-12-06T00:00:00Z",
    },
    asset: {
      id: "asset",
      name: "Ativo",
      identifier: "https://localhost",
      criticality: "Low",
    },
    run: null,
    tools: [],
    unavailableTools: [],
    findings: ["Open", "In Progress", "Resolved", "Risk Accepted"].map(
      (status, index) => ({
        id: String(index),
        title: `Achado ${index}`,
        description: "Sintético",
        category: "Teste",
        location: "",
        severity: "Low",
        severityRationale: "Teste",
        confidence: "Medium",
        classification: "Observation",
        reviewState: "Confirmed",
        status,
        impact: "",
        recommendation: "Revisar",
        evidenceIds: [],
      }),
    ),
    evidence: [],
    limitations: ["Dados sintéticos"],
  };
  const metrics = summary(snapshot);
  assert.equal(metrics.open, 1);
  assert.equal(metrics.unresolved, 2);
  assert.equal(metrics.byStatus["Risk Accepted"], 1);
  const text = reportText(snapshot);
  assert.match(text, /Não resolvidos = abertos \+ em andamento \(2\)/);
  assert.match(text, /Risco aceito/);
});
