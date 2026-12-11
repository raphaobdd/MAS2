import PDFDocument from "pdfkit";
import { type ReportSnapshot, reportLabel, summary } from "./reporting";

const ink = "#241913";
const copper = "#A43E24";
const muted = "#695B52";
const pale = "#F4EDE6";
const safe = (value: unknown, max = 1500) =>
  Array.from(String(value ?? "").slice(0, max))
    .map((char) =>
      char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127 ? " " : char,
    )
    .join("");
const severityColor: Record<string, string> = {
  Critical: "#A61B31",
  High: "#C45132",
  Medium: "#96630E",
  Low: "#3B7180",
  Informational: "#695B52",
};

export async function renderReportPdf(
  snapshot: ReportSnapshot,
  reportId: string,
  version: number,
): Promise<Uint8Array> {
  const pt = snapshot.language === "pt-BR";
  const pdf = new PDFDocument({
    autoFirstPage: false,
    bufferPages: true,
    size: "A4",
    margin: 48,
    info: {
      Title: `MARS ${snapshot.type} Report`,
      Author: "MARS",
      Subject: "Confidential assessment report",
    },
  });
  const chunks: Buffer[] = [];
  pdf.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Uint8Array>((resolve, reject) => {
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
  });
  const pageWidth = 595.28;
  function addPage() {
    pdf.addPage();
    pdf.rect(0, 0, pageWidth, 7).fill(copper);
    pdf.circle(56, 31, 8).strokeColor(copper).lineWidth(1).stroke();
    pdf
      .moveTo(50, 35)
      .lineTo(53, 27)
      .lineTo(56, 32)
      .lineTo(59, 27)
      .lineTo(62, 35)
      .strokeColor(copper)
      .lineWidth(1.2)
      .stroke();
    pdf
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor(copper)
      .text("MARS", 72, 25, { width: 70 });
    pdf.y = 48;
    pdf.fillColor(ink).font("Helvetica").fontSize(10);
  }
  function heading(value: string) {
    if (pdf.y > 735) addPage();
    pdf.x = 48;
    pdf
      .moveDown(0.8)
      .font("Helvetica-Bold")
      .fontSize(17)
      .fillColor(ink)
      .text(value, 48, pdf.y, { width: 495 });
    pdf.moveDown(0.4);
  }
  function line(label: string, value: unknown) {
    if (pdf.y > 745) addPage();
    pdf.x = 48;
    pdf
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor(muted)
      .text(label.toUpperCase(), 48, pdf.y, { width: 495 });
    pdf
      .font("Helvetica")
      .fontSize(11)
      .fillColor(ink)
      .text(safe(value, 800), 48, pdf.y, { width: 495 });
    pdf.moveDown(0.35);
  }
  function paragraph(value: unknown) {
    if (pdf.y > 720) addPage();
    pdf.x = 48;
    pdf
      .font("Helvetica")
      .fontSize(10)
      .fillColor(ink)
      .text(safe(value), 48, pdf.y, { width: 495, lineGap: 3 });
    pdf.moveDown(0.55);
  }
  addPage();
  pdf.circle(475, 205, 86).fill("#E8B39A");
  pdf.circle(475, 205, 77).fill("#C45132");
  pdf.circle(452, 179, 16).fill("#A43E24");
  pdf.circle(503, 225, 24).fill("#A43E24");
  pdf.circle(486, 158, 9).fill("#A43E24");
  pdf
    .moveTo(360, 273)
    .lineTo(555, 155)
    .strokeColor("#B88B72")
    .lineWidth(1.2)
    .stroke();
  pdf.y = 48;
  pdf
    .moveDown(5)
    .fillColor(copper)
    .font("Helvetica-Bold")
    .fontSize(15)
    .text("MARS  /  INTELLIGENT SECURITY OPERATIONS");
  pdf
    .moveDown(1)
    .fillColor(ink)
    .fontSize(34)
    .text(
      snapshot.type === "Executive"
        ? pt
          ? "Relatório Executivo"
          : "Executive Report"
        : pt
          ? "Relatório Técnico"
          : "Technical Report",
      { width: 315 },
    );
  pdf
    .moveDown(1)
    .fillColor(muted)
    .font("Helvetica")
    .fontSize(14)
    .text(safe(snapshot.organization.name, 200));
  pdf.moveDown(0.5).fontSize(11).text(safe(snapshot.assessment.name, 200));
  pdf
    .moveDown(3)
    .strokeColor("#D7C5B8")
    .moveTo(48, pdf.y)
    .lineTo(547, pdf.y)
    .stroke();
  pdf.moveDown(1.5);
  line(
    pt ? "Data" : "Date",
    new Date(snapshot.generatedAt).toLocaleDateString(snapshot.language),
  );
  line(pt ? "Identificador" : "Identifier", `${reportId} / v${version}`);
  line(pt ? "Ativo" : "Asset", snapshot.asset.name);
  pdf
    .moveDown(2)
    .fillColor(muted)
    .fontSize(9)
    .text(
      pt
        ? "CONFIDENCIAL — destinado exclusivamente à organização identificada."
        : "CONFIDENTIAL — intended only for the identified organization.",
    );

  addPage();
  heading(pt ? "Resumo da avaliação" : "Assessment overview");
  line(
    pt ? "Objetivo" : "Objective",
    snapshot.run?.objective ?? snapshot.assessment.name,
  );
  line(
    pt ? "Escopo" : "Scope",
    snapshot.run?.scope ?? snapshot.asset.identifier,
  );
  line(
    pt ? "Período" : "Period",
    `${snapshot.run?.startedAt ?? snapshot.assessment.createdAt} – ${snapshot.run?.finishedAt ?? snapshot.generatedAt}`,
  );
  line(
    pt ? "Criticidade do ativo" : "Asset criticality",
    snapshot.asset.criticality,
  );
  if (snapshot.run?.mockProvider)
    paragraph(
      pt
        ? "Provider Mock: os textos dos agentes são determinísticos; nenhuma IA paga foi utilizada."
        : "Mock Provider: agent text is deterministic; no paid AI was used.",
    );
  heading(pt ? "Distribuição de achados" : "Finding distribution");
  const metrics = summary(snapshot);
  const cells = Object.entries(metrics.bySeverity);
  const cellWidth = 98;
  const y = pdf.y;
  cells.forEach(([severity, count], index) => {
    const x = 48 + index * 100;
    pdf.roundedRect(x, y, cellWidth, 55, 6).fill(pale);
    pdf
      .fillColor(severityColor[severity] ?? ink)
      .font("Helvetica-Bold")
      .fontSize(18)
      .text(String(count), x + 10, y + 9, { width: 80 });
    pdf
      .fillColor(muted)
      .font("Helvetica")
      .fontSize(8)
      .text(reportLabel(severity, snapshot.language), x + 10, y + 35, {
        width: 80,
      });
  });
  pdf.y = y + 75;
  pdf.x = 48;
  paragraph(
    pt
      ? `${metrics.total} achado(s); ${metrics.confirmed} confirmado(s). Estados: ${metrics.byStatus.Open} abertos, ${metrics.byStatus["In Progress"]} em andamento, ${metrics.byStatus.Resolved} resolvidos, ${metrics.byStatus["Risk Accepted"]} com risco aceito. Não resolvidos = abertos + em andamento (${metrics.unresolved}). Ausência em nova avaliação não comprova correção.`
      : `${metrics.total} findings; ${metrics.confirmed} confirmed. States: ${metrics.byStatus.Open} open, ${metrics.byStatus["In Progress"]} in progress, ${metrics.byStatus.Resolved} resolved, ${metrics.byStatus["Risk Accepted"]} risk accepted. Unresolved = open + in progress (${metrics.unresolved}). Absence in a later assessment does not prove remediation.`,
  );
  heading(pt ? "Contexto de risco" : "Risk context");
  paragraph(
    pt
      ? "As classificações descrevem observações registradas no escopo autorizado. A priorização combina severidade, criticidade do ativo e revisão humana; ausência de header isolada não demonstra exploração."
      : "Classifications describe recorded observations in the authorized scope. Prioritization combines severity, asset criticality and human review; a missing header alone does not demonstrate exploitation.",
  );
  heading(pt ? "Prioridades" : "Priorities");
  for (const item of snapshot.findings
    .filter(
      (finding) =>
        finding.status === "Open" || finding.status === "In Progress",
    )
    .slice(0, 8)) {
    if (pdf.y > 715) addPage();
    pdf.x = 48;
    pdf
      .fillColor(severityColor[item.severity] ?? ink)
      .font("Helvetica-Bold")
      .fontSize(10)
      .text(
        `${reportLabel(item.severity, snapshot.language)}  ${safe(item.title, 160)}`,
        48,
        pdf.y,
        {
          width: 495,
        },
      );
    pdf.moveDown(0.3);
  }
  if (snapshot.type === "Executive") {
    heading(pt ? "Plano de remediação" : "Remediation plan");
    for (const finding of snapshot.findings
      .filter((item) => item.status === "Open" || item.status === "In Progress")
      .slice(0, 8))
      paragraph(`${finding.title}: ${finding.recommendation}`);
  }
  if (snapshot.type === "Technical") {
    heading(pt ? "Metodologia e ferramentas" : "Methodology and tools");
    paragraph(
      pt
        ? "Foram consultados somente registros persistidos e operações técnicas previamente autorizadas. Não houve scan ativo ou exploração."
        : "Only persisted records and previously authorized technical operations were consulted. No active scan or exploitation occurred.",
    );
    for (const tool of snapshot.tools)
      paragraph(`${tool.id} v${tool.version} — ${tool.status}`);
    for (const tool of snapshot.unavailableTools)
      paragraph(`${tool} — unavailable`);
  }
  heading(pt ? "Resultados e recomendações" : "Results and recommendations");
  if (!snapshot.findings.length)
    paragraph(
      pt
        ? "Nenhum achado registrado para esta avaliação."
        : "No finding recorded for this assessment.",
    );
  for (const finding of snapshot.findings) {
    if (pdf.y > 640) addPage();
    pdf.roundedRect(48, pdf.y, 495, 23, 4).fill(pale);
    pdf
      .fillColor(severityColor[finding.severity] ?? ink)
      .font("Helvetica-Bold")
      .fontSize(11)
      .text(
        `${reportLabel(finding.severity, snapshot.language)}  ${safe(finding.title, 140)}`,
        58,
        pdf.y + 5,
        {
          width: 475,
        },
      );
    pdf.y += 32;
    pdf.x = 48;
    line(
      pt ? "Classificação e revisão" : "Classification and review",
      `${reportLabel(finding.classification, snapshot.language)} / ${reportLabel(finding.reviewState, snapshot.language)} / ${reportLabel(finding.status, snapshot.language)}`,
    );
    paragraph(finding.description);
    line(
      pt ? "Justificativa da severidade" : "Severity rationale",
      finding.severityRationale,
    );
    if (snapshot.type === "Technical") {
      line(
        pt ? "Impacto potencial" : "Potential impact",
        finding.impact || reportLabel("Not demonstrated", snapshot.language),
      );
      line(
        pt ? "Evidências" : "Evidence",
        finding.evidenceIds.join(", ") || "—",
      );
    }
    line(pt ? "Recomendação" : "Recommendation", finding.recommendation);
    if (snapshot.type === "Technical") {
      if (finding.limitation)
        line(pt ? "Limitação" : "Limitation", finding.limitation);
      if (finding.reference)
        line(pt ? "Referência" : "Reference", finding.reference);
    }
  }
  heading(pt ? "Limitações" : "Limitations");
  for (const limit of snapshot.limitations) paragraph(`• ${limit}`);
  const count = pdf.bufferedPageRange().count;
  for (let index = 0; index < count; index++) {
    pdf.switchToPage(index);
    pdf.page.margins.bottom = 0;
    pdf.strokeColor("#D7C5B8").moveTo(48, 798).lineTo(547, 798).stroke();
    pdf
      .font("Helvetica")
      .fontSize(8)
      .fillColor(muted)
      .text(
        `MARS  ·  ${pt ? "CONFIDENCIAL" : "CONFIDENTIAL"}  ·  ${reportId.slice(0, 8)} v${version}`,
        48,
        807,
        { width: 390, lineBreak: false },
      );
    pdf.text(`${index + 1} / ${count}`, 490, 807, {
      width: 55,
      align: "right",
      lineBreak: false,
    });
  }
  pdf.end();
  return done;
}
